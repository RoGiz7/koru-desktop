// Planetología · Planificador: «quiero conseguir T; ¿cómo?». Módulo PURO (sin React, sin i18n, sin
// red): lo prueba scripts/verificar_pi_planificador.mjs. La pantalla no cuenta nada.
// Reglas del brief de la fase 3A (documentacion/brief-planetologia-3a-planificador.md, no sube).
//
// Dos modos que no se mezclan:
// - POR LOTES (L1-L11): con lo GUARDADO, ¿cuánto de T puedo fabricar ya? Una vez, cantidad finita.
// - SOSTENIDO (S1-S7): ¿cómo tendría que ser mi producción para sacar R por hora?
//
// ⚠️ No se llama `piPlan`: `plan.ts` ya es la cadena de escalaciones.
// ⚠️ Lo guardado NO se cuenta aquí: sale de Posible (`ResultadoPosible.guardado`, B1), el mismo
//   para las dos pestañas. Y la pista de un P1 que no produces es `pistaP0`, la de Posible.
import type { PiSchematic } from "./types";
// Con `.ts`: lo importa también Node, sin bundler, en scripts/verificar_pi_planificador.mjs.
import { tiersPi, type PiColoniaEntrada, type PiGrupoFabricas, type PiProducto } from "./piFlujo.ts";
import { pistaP0, type FalloHangar, type PistaA } from "./piPosible.ts";

type Esquemas = Readonly<Record<string, PiSchematic>>;
type TablaP0 = { p0: Record<string, { planets: string[] }> } | null;

// ---------- Las clases de fábrica ----------

export type ClaseFabrica = "basica" | "avanzada" | "alta";

/** La clase de fábrica de cada producto fabricable, sacada de los `pins` de su esquema (los tipos
 *  de edificio que lo pueden fabricar). Hoy son tres juegos distintos: básica (los 15 P1),
 *  avanzada (los P2 y los P3) y alta tecnología (los 8 P4).
 *  ⚠️ Si un día los juegos son otros (un P3 en alta tecnología, un cuarto juego), LANZA: la cuenta
 *  de fábricas por clase sería mentira, y es mejor que se vea en la prueba que en pantalla. */
export function clasesFabrica(esquemas: Esquemas): Map<number, ClaseFabrica> {
  const tiers = tiersPi(esquemas);
  const juegos = new Map<string, Set<number>>();
  for (const s of Object.values(esquemas)) {
    const clave = [...s.pins].sort((a, b) => a - b).join(",");
    if (!juegos.has(clave)) juegos.set(clave, new Set());
    juegos.get(clave)!.add(tiers.get(s.out[0]) ?? 0);
  }
  const claseDeJuego = new Map<string, ClaseFabrica>();
  for (const [clave, ts] of juegos) {
    const t = [...ts].sort().join(",");
    const c: ClaseFabrica | null = t === "1" ? "basica" : t === "2,3" ? "avanzada" : t === "4" ? "alta" : null;
    if (!c) throw new Error(`pi_schematics: un juego de fábricas con niveles inesperados (${t})`);
    claseDeJuego.set(clave, c);
  }
  if (juegos.size !== 3 || new Set(claseDeJuego.values()).size !== 3)
    throw new Error(`pi_schematics: se esperaban 3 clases de fábrica y hay ${juegos.size}`);
  const out = new Map<number, ClaseFabrica>();
  for (const s of Object.values(esquemas))
    out.set(s.out[0], claseDeJuego.get([...s.pins].sort((a, b) => a - b).join(","))!);
  return out;
}

// ---------- L. Por lotes ----------

export type GuardadoPlanificador = {
  /** `ResultadoPosible.guardado.porTipo`: P1+, planetas de la vista + hangares de sus personajes. */
  porTipo: readonly { tipo: number; enPlanetas: number; enHangares: number }[];
  fallos: readonly FalloHangar[];
  hangaresCargando: boolean;
};

export type EntradaLotes = {
  objetivo: number;
  /** null = «lo máximo» (L3). */
  cantidad: number | null;
  esquemas: Esquemas;
  guardado: GuardadoPlanificador;
  /** De calcularPiFlujo: para «con lo que te sobra, N días» (L7). */
  productos: readonly PiProducto[];
  colonias: readonly PiColoniaEntrada[];
  p0table: TablaP0;
  precios: ReadonlyMap<number, number>;
  /** Las escribe él (decidido por RoGiz7): Koru no sabe lo que cabe en un planeta. null = vacía. */
  fabricas: { avanzada: number | null; alta: number | null };
};

/** Un P1 al que le falta algo (L2, L7). */
export type FaltaP1 = {
  tipo: number;
  falta: number;
  /** Lo produces y te sobra: «con lo que te sobra, N días». null si no te sobra. */
  diasConSobra: number | null;
  /** Si no te sobra: de qué P0 sale, dónde, tus colonias (la de Posible). */
  pista: Extract<PistaA, { clase: "p0" }> | null;
};

/** Un P1 que le falta al ciclo siguiente del objetivo sobre el máximo (L5, bloque «Para fabricar
 *  más»). `pideCiclo` es lo que AÑADE ese ciclo (lo que pide máximo + un ciclo, menos lo que pide
 *  el máximo; decidido el 02-12), así que `falta <= pideCiclo` siempre. */
export type SiguienteP1 = FaltaP1 & { pideCiclo: number };

/** Una fila de la cadena (L6). */
export type FilaLotes = {
  tipo: number;
  tier: number;
  /** null en el P1: en este modo no se fabrica (L2). */
  clase: ClaseFabrica | null;
  pide: number;
  /** Lo que hay guardado, partido. */
  enPlanetas: number;
  enHangares: number;
  /** Lo que sale de lo guardado: min(pide, guardado). */
  deGuardado: number;
  ciclos: number;
  /** ciclos × salida: puede pasar de lo que falta (el último ciclo sale entero). */
  fabricar: number;
  /** Lo guardado que queda después, más lo que sobra del último ciclo. */
  queda: number;
  /** Solo P1: lo que falta después de lo guardado. */
  falta: number;
  /** ciclos × duración del ciclo, en horas de fábrica. */
  horasFabrica: number;
};

export type ResultadoLotes = {
  objetivo: number;
  tierObjetivo: number;
  /** L3: la mayor cantidad sin que falte ningún P1, partida. */
  maximo: { total: number; yaTienes: number; porFabricar: number };
  /** La cantidad de la tabla: la escrita, o el máximo. */
  cantidad: number;
  /** La escrita (null = «lo máximo»). */
  pedida: number | null;
  /** Por nivel, de arriba abajo; a igual nivel, por typeID. Los P1 al final. */
  filas: FilaLotes[];
  /** L4/L7: los P1 que faltan para `cantidad` (vacío si llega). */
  faltan: FaltaP1[];
  /** L5: el P1 que primero falta al pedir un ciclo más del objetivo sobre el máximo (o varios). */
  manda: number[];
  /** L5, en detalle: los mismos P1 que `manda`, de más a menos `pideCiclo`, con su línea de L7.
   *  Solo se enseña. No cambia ninguna cifra de arriba. */
  siguiente: SiguienteP1[];
  /** L8: horas de fábrica por clase, para `cantidad`. */
  trabajo: { avanzada: number; alta: number };
  /** L8: «como mínimo», en horas: el mayor de ceil(horas / F) de las clases con trabajo. null si a
   *  alguna clase con trabajo le falta F (entonces solo sale el trabajo). */
  tiempoHoras: number | null;
  /** L9: lo que valdrían las unidades fabricadas del objetivo. null sin precio. */
  valorFabricado: number | null;
  /** L9: lo que vale lo guardado que gasta la cadena (sin el objetivo). null si falta un precio. */
  valorGastado: number | null;
  /** L10: lo mismo que Posible B7. */
  fallos: readonly FalloHangar[];
  hangaresCargando: boolean;
};

/** La cadena de T: T y todo lo que hay debajo, del P1 en adelante. */
function cadenaDe(t: number, fabricaDe: ReadonlyMap<number, PiSchematic>, tierDe: (t: number) => number): number[] {
  const vistos = new Set<number>();
  const pila = [t];
  while (pila.length) {
    const x = pila.pop()!;
    if (vistos.has(x) || tierDe(x) < 1) continue;
    vistos.add(x);
    if (tierDe(x) >= 2) for (const [i] of fabricaDe.get(x)!.in) pila.push(i);
  }
  // De arriba abajo; a igual nivel, por typeID. Así toda la demanda de un producto está sumada
  // antes de mirarlo (L1): sus consumidores son de nivel mayor.
  return [...vistos].sort((a, b) => tierDe(b) - tierDe(a) || a - b);
}

type Pasada = { filas: FilaLotes[]; faltaTotal: number };

/** L1/L2: la cadena para una cantidad. Exportada para la prueba de los controles. */
export function pasadaLotes(
  objetivo: number,
  cantidad: number,
  esquemas: Esquemas,
  guardado: ReadonlyMap<number, { enPlanetas: number; enHangares: number }>,
): Pasada {
  const tiers = tiersPi(esquemas);
  const tierDe = (t: number) => tiers.get(t) ?? 0;
  const fabricaDe = new Map<number, PiSchematic>();
  for (const s of Object.values(esquemas)) fabricaDe.set(s.out[0], s);
  const clases = clasesFabrica(esquemas);
  const pide = new Map<number, number>([[objetivo, cantidad]]);
  const filas: FilaLotes[] = [];
  let faltaTotal = 0;
  for (const t of cadenaDe(objetivo, fabricaDe, tierDe)) {
    const g = guardado.get(t) ?? { enPlanetas: 0, enHangares: 0 };
    const hay = g.enPlanetas + g.enHangares;
    const p = pide.get(t) ?? 0;
    const deGuardado = Math.min(p, hay);
    const resto = p - deGuardado;
    const tier = tierDe(t);
    if (tier === 1) {
      // L2: el P1 es el fondo. Lo que falte es «te falta»; no se fabrica.
      faltaTotal += resto;
      filas.push({ tipo: t, tier, clase: null, pide: p, ...g, deGuardado, ciclos: 0, fabricar: 0, queda: hay - deGuardado, falta: resto, horasFabrica: 0 });
      continue;
    }
    const s = fabricaDe.get(t)!;
    const ciclos = Math.ceil(resto / s.out[1]);
    const fabricar = ciclos * s.out[1];
    for (const [i, q] of s.in) pide.set(i, (pide.get(i) ?? 0) + ciclos * q);
    filas.push({
      tipo: t,
      tier,
      clase: clases.get(t) ?? null,
      pide: p,
      ...g,
      deGuardado,
      ciclos,
      fabricar,
      queda: hay - deGuardado + (fabricar - resto),
      falta: 0,
      horasFabrica: (ciclos * s.t) / 3600,
    });
  }
  return { filas, faltaTotal };
}

/** La pasada de L1/L2 que usa `calcularLotes`. Es un parámetro SOLO para la prueba: los controles
 *  meten una pasada equivocada (sin sumar la demanda compartida, o sin gastar lo guardado del
 *  intermedio) y exigen que la batería falle. La pantalla no lo pasa nunca. */
export type PasadaLotes = typeof pasadaLotes;

export function calcularLotes(e: EntradaLotes, pasadaFn: PasadaLotes = pasadaLotes): ResultadoLotes {
  const tiers = tiersPi(e.esquemas);
  const tierDe = (t: number) => tiers.get(t) ?? 0;
  const fabricaDe = new Map<number, PiSchematic>();
  for (const s of Object.values(e.esquemas)) fabricaDe.set(s.out[0], s);
  const tierObjetivo = tierDe(e.objetivo);
  if (tierObjetivo < 1) throw new Error(`Planificador: el objetivo ${e.objetivo} no es P1 o más`);
  const guardado = new Map(e.guardado.porTipo.map((g) => [g.tipo, { enPlanetas: g.enPlanetas, enHangares: g.enHangares }]));
  const pasada = (q: number) => pasadaFn(e.objetivo, q, e.esquemas, guardado);
  const llega = (q: number) => pasada(q).faltaTotal === 0;

  // L3: la falta no baja al subir la cantidad, así que se busca por bisección: primero se dobla
  // hasta que falte algo, luego se parte. Siempre acaba: todo ciclo pide P1, y el P1 es finito.
  let lo = 0;
  let hi = 1;
  while (llega(hi)) {
    lo = hi;
    hi *= 2;
    if (hi > 2 ** 40) throw new Error("Planificador: la búsqueda del máximo no acaba");
  }
  while (hi - lo > 1) {
    const m = Math.floor((lo + hi) / 2);
    if (llega(m)) lo = m;
    else hi = m;
  }
  const maxTotal = lo;
  const hayObjetivo = (guardado.get(e.objetivo)?.enPlanetas ?? 0) + (guardado.get(e.objetivo)?.enHangares ?? 0);
  const yaTienes = Math.min(maxTotal, hayObjetivo);

  // L5: un ciclo más del objetivo sobre el máximo (en un P1, que no se fabrica, una unidad más).
  const unCiclo = tierObjetivo === 1 ? 1 : fabricaDe.get(e.objetivo)!.out[1];
  const filasMas = pasada(maxTotal + unCiclo).filas;
  const manda = filasMas.filter((f) => f.falta > 0).map((f) => f.tipo);

  // L7: la línea de un P1 que falta (lo produces y te sobra → días; si no → de dónde sale).
  const prod = new Map(e.productos.map((p) => [p.tipo, p]));
  const faltaP1 = (tipo: number, falta: number): FaltaP1 => {
    const sobra = prod.get(tipo)?.netoHora ?? 0;
    return {
      tipo,
      falta,
      diasConSobra: sobra > 0 ? falta / (sobra * 24) : null,
      pista: sobra > 0 ? null : pistaP0(fabricaDe.get(tipo)!.in[0][0], e.p0table, e.colonias),
    };
  };

  // L5 en detalle: lo que AÑADE el ciclo de más a cada P1 que falta.
  const pideMax = new Map(pasada(maxTotal).filas.map((f) => [f.tipo, f.pide]));
  const siguiente: SiguienteP1[] = filasMas
    .filter((f) => f.falta > 0)
    .map((f) => ({ ...faltaP1(f.tipo, f.falta), pideCiclo: f.pide - (pideMax.get(f.tipo) ?? 0) }))
    .sort((a, b) => b.pideCiclo - a.pideCiclo || a.tipo - b.tipo);

  // L4: la tabla, para la cantidad escrita o para el máximo.
  const cantidad = e.cantidad ?? maxTotal;
  const { filas } = pasada(cantidad);
  const faltan: FaltaP1[] = filas.filter((f) => f.falta > 0).map((f) => faltaP1(f.tipo, f.falta));

  // L8: trabajo y tiempo.
  const trabajo = { avanzada: 0, alta: 0 };
  for (const f of filas) if (f.clase === "avanzada" || f.clase === "alta") trabajo[f.clase] += f.horasFabrica;
  let tiempoHoras: number | null = 0;
  for (const c of ["avanzada", "alta"] as const) {
    if (trabajo[c] <= 0) continue;
    const F = e.fabricas[c];
    if (F == null || !(F > 0)) {
      tiempoHoras = null;
      break;
    }
    tiempoHoras = Math.max(tiempoHoras, Math.ceil(trabajo[c] / F));
  }

  // L9: las dos cifras, sin restar. Sin precio, null (la pantalla dice «—»; nunca 0).
  const precio = (t: number) => e.precios.get(t) ?? null;
  const fObjetivo = filas.find((f) => f.tipo === e.objetivo)!;
  const pObj = precio(e.objetivo);
  const valorFabricado = fObjetivo.fabricar === 0 ? 0 : pObj == null ? null : fObjetivo.fabricar * pObj;
  let valorGastado: number | null = 0;
  for (const f of filas) {
    if (f.tipo === e.objetivo || f.deGuardado === 0) continue;
    const p = precio(f.tipo);
    valorGastado = p == null || valorGastado == null ? null : valorGastado + f.deGuardado * p;
  }

  return {
    objetivo: e.objetivo,
    tierObjetivo,
    maximo: { total: maxTotal, yaTienes, porFabricar: maxTotal - yaTienes },
    cantidad,
    pedida: e.cantidad,
    filas,
    faltan,
    manda,
    siguiente,
    trabajo,
    tiempoHoras,
    valorFabricado,
    valorGastado,
    fallos: e.guardado.fallos,
    hangaresCargando: e.guardado.hangaresCargando,
  };
}

// ---------- S. Sostenido ----------

export type UnidadRitmo = "hora" | "dia" | "semana";
/** Horas de cada unidad del ritmo. */
export const HORAS_UNIDAD: Record<UnidadRitmo, number> = { hora: 1, dia: 24, semana: 168 };

export type EntradaSostenido = {
  objetivo: number;
  /** El ritmo que quiere, en `unidad`. */
  ritmo: number;
  unidad: UnidadRitmo;
  esquemas: Esquemas;
  /** De calcularPiFlujo: lo que produce la red y lo que hace cada grupo de fábricas. */
  flujo: {
    colonias: readonly { grupos: readonly PiGrupoFabricas[] }[];
    productos: readonly PiProducto[];
  };
  guardado: GuardadoPlanificador;
  colonias: readonly PiColoniaEntrada[];
  p0table: TablaP0;
};

/** S4: qué te falta montar, de un producto P1+. */
export type MontarS4 = {
  /** «+N fábricas <clase>»: 0 si no falta capacidad. */
  anadir: number;
  /** «las que tienes van al N %» (antes «a las que tienes les falta insumo»): solo si van frenadas Y `tienes < pide`. */
  frenadas: boolean;
  /** Ni lo uno ni lo otro, y `tienes >= pide`. */
  cubierto: boolean;
};

export type FilaSostenido = {
  tipo: number;
  tier: number;
  /** null en el P0. */
  clase: ClaseFabrica | null;
  /** S1: lo que pide la cadena, por hora, sin redondear. */
  pideHora: number;
  /** S1: lo que da una fábrica por hora; null en el P0. */
  porFabricaHora: number | null;
  /** S1: fábricas que hacen falta para lo que pide; null en el P0 (no se dicen extractores). */
  fabricas: number | null;
  /** S2: lo que tu red produce de verdad (en un P0, lo extraído: la media) menos lo que gastan las
   *  fábricas de fuera de la cadena. Nunca negativo. */
  tienesHora: number;
  /** Lo que gastan de él las fábricas cuyo producto NO está en la cadena. */
  fueraHora: number;
  /** S3: tienes / pide, tope 1. */
  cubierto: number;
  /** S4 (P1+): capacidad instalada con ruta, y la libre (menos lo de fuera, nunca negativa). */
  capacidadHora: number;
  /** S4 (P1+): lo que sale de verdad de esas fábricas (con su rendimiento). ritmo / capacidad es
   *  el «van al N %» de la pantalla. 0 en el P0. Solo se enseña. */
  ritmoHora: number;
  libreHora: number;
  montar: MontarS4 | null;
  /** Lo que falta por hora (pide menos tienes, nunca negativo). */
  faltaHora: number;
  /** S5 (P0): tipos de planeta y tus colonias. */
  pista: Extract<PistaA, { clase: "p0" }> | null;
};

export type ResultadoSostenido = {
  objetivo: number;
  tierObjetivo: number;
  /** Por nivel, de arriba abajo hasta el P0; a igual nivel, por typeID. */
  filas: FilaSostenido[];
  /** S7, todo POR HORA (la pantalla lo pasa a la unidad elegida). */
  cifras: {
    objetivoHora: number;
    tienesHora: number;
    /** Lo que pide el objetivo menos lo que tienes de él, nunca negativo. */
    faltaHora: number;
    anadir: Record<ClaseFabrica, number>;
    /** Lo guardado del objetivo, y cuántos días de lo que pide cubre. */
    guardadoObjetivo: number;
    diasGuardadoObjetivo: number | null;
  };
  /** S6: el objetivo y cada producto de la cadena que tenga algo guardado. */
  guardados: { tipo: number; unidades: number; dias: number | null }[];
  fallos: readonly FalloHangar[];
  hangaresCargando: boolean;
};

/** Para no pedir una fábrica de más por coma flotante (160 / 40 = 4,000000001). */
const ceilFino = (x: number) => Math.ceil(x - 1e-9);

/** `contarFuera: false` es la S2 equivocada (contar como «tienes» lo que gasta otra cadena). SOLO
 *  para el control de la prueba, que exige que falle. La pantalla no lo pasa nunca. */
export type OpcionesSostenido = { contarFuera?: boolean };

export function calcularSostenido(e: EntradaSostenido, op: OpcionesSostenido = {}): ResultadoSostenido {
  const contarFuera = op.contarFuera ?? true;
  const tiers = tiersPi(e.esquemas);
  const tierDe = (t: number) => tiers.get(t) ?? 0;
  const tierObjetivo = tierDe(e.objetivo);
  if (tierObjetivo < 1) throw new Error(`Planificador: el objetivo ${e.objetivo} no es P1 o más`);
  const fabricaDe = new Map<number, PiSchematic>();
  for (const s of Object.values(e.esquemas)) fabricaDe.set(s.out[0], s);
  const clases = clasesFabrica(e.esquemas);

  // La cadena, ahora hasta el P0 (S1).
  const cadena = new Set<number>();
  const pila = [e.objetivo];
  while (pila.length) {
    const x = pila.pop()!;
    if (cadena.has(x)) continue;
    cadena.add(x);
    const s = fabricaDe.get(x);
    if (s) for (const [i] of s.in) pila.push(i);
  }
  const orden = [...cadena].sort((a, b) => tierDe(b) - tierDe(a) || a - b);

  // S1: lo que pide cada producto por hora, en continuo (sin redondear ciclos).
  const objetivoHora = e.ritmo / HORAS_UNIDAD[e.unidad];
  const pide = new Map<number, number>([[e.objetivo, objetivoHora]]);
  for (const t of orden) {
    const s = fabricaDe.get(t);
    if (!s) continue;
    const ciclosHora = (pide.get(t) ?? 0) / s.out[1];
    for (const [i, q] of s.in) pide.set(i, (pide.get(i) ?? 0) + ciclosHora * q);
  }

  // S2: lo que gastan DE VERDAD (con su rendimiento: ritmoHora) las fábricas de fuera de la
  // cadena. S4: la capacidad con ruta y lo que sale de verdad, por producto.
  const fuera = new Map<number, number>();
  const capacidad = new Map<number, number>();
  const ritmo = new Map<number, number>();
  const sumar = (m: Map<number, number>, k: number, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  for (const c of e.flujo.colonias)
    for (const g of c.grupos) {
      sumar(capacidad, g.producto, g.capacidadHora);
      sumar(ritmo, g.producto, g.ritmoHora);
      if (cadena.has(g.producto)) continue;
      const s = e.esquemas[String(g.esquemaId)];
      if (!s) continue;
      for (const [i, q] of s.in) if (cadena.has(i)) sumar(fuera, i, (g.ritmoHora / s.out[1]) * q);
    }
  const producido = new Map(e.flujo.productos.map((p) => [p.tipo, p.producidoHora]));

  const anadir: Record<ClaseFabrica, number> = { basica: 0, avanzada: 0, alta: 0 };
  const filas: FilaSostenido[] = orden.map((t) => {
    const tier = tierDe(t);
    const p = pide.get(t) ?? 0;
    const fueraHora = contarFuera ? (fuera.get(t) ?? 0) : 0;
    // S2 (y la duda 1: también el P0): lo de la red menos lo de fuera.
    const tienesHora = Math.max(0, (producido.get(t) ?? 0) - fueraHora);
    const cubierto = p > 0 ? Math.min(1, tienesHora / p) : 1;
    const faltaHora = Math.max(0, p - tienesHora);
    const s = fabricaDe.get(t);
    if (!s) {
      // S5: el P0. No se dicen extractores: lo que falta por hora y dónde se saca.
      return {
        tipo: t, tier, clase: null, pideHora: p, porFabricaHora: null, fabricas: null, tienesHora, fueraHora, cubierto,
        capacidadHora: 0, ritmoHora: 0, libreHora: 0, montar: null, faltaHora, pista: pistaP0(t, e.p0table, e.colonias),
      };
    }
    const clase = clases.get(t)!;
    const porFabricaHora = (s.out[1] * 3600) / s.t;
    const cap = capacidad.get(t) ?? 0;
    // S4 (decisión tras el paso 1): contra la capacidad LIBRE, no la instalada. Antes comparaba
    // contra la instalada, y con 4 fábricas a pleno cuya salida se llevaba otra cadena decía
    // «les falta insumo» en vez de pedir las 4 que hacían falta.
    const libreHora = Math.max(0, cap - fueraHora);
    const n = libreHora < p - 1e-9 ? ceilFino((p - libreHora) / porFabricaHora) : 0;
    const falta = tienesHora < p - 1e-9;
    const frenadas = falta && (ritmo.get(t) ?? 0) < cap - 1e-9;
    anadir[clase] += n;
    return {
      tipo: t, tier, clase, pideHora: p, porFabricaHora, fabricas: ceilFino(p / porFabricaHora), tienesHora, fueraHora, cubierto,
      capacidadHora: cap, ritmoHora: ritmo.get(t) ?? 0, libreHora, montar: { anadir: n, frenadas, cubierto: n === 0 && !frenadas && !falta }, faltaHora, pista: null,
    };
  });

  // S6: lo guardado del objetivo y de la cadena (del P1 en adelante: lo de Posible).
  const hay = new Map(e.guardado.porTipo.map((g) => [g.tipo, g.enPlanetas + g.enHangares]));
  const guardados = orden
    .filter((t) => (hay.get(t) ?? 0) > 0)
    .map((t) => {
      const p = pide.get(t) ?? 0;
      const u = hay.get(t)!;
      return { tipo: t, unidades: u, dias: p > 0 ? u / (p * 24) : null };
    });
  const fObj = filas[0];
  const gObj = hay.get(e.objetivo) ?? 0;
  return {
    objetivo: e.objetivo,
    tierObjetivo,
    filas,
    cifras: {
      objetivoHora,
      tienesHora: fObj.tienesHora,
      faltaHora: fObj.faltaHora,
      anadir,
      guardadoObjetivo: gObj,
      diasGuardadoObjetivo: objetivoHora > 0 ? gObj / (objetivoHora * 24) : null,
    },
    guardados,
    fallos: e.guardado.fallos,
    hangaresCargando: e.guardado.hangaresCargando,
  };
}
