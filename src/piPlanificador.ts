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
import { tiersPi, type PiColoniaEntrada, type PiProducto } from "./piFlujo.ts";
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
  const manda = pasada(maxTotal + unCiclo).filas.filter((f) => f.falta > 0).map((f) => f.tipo);

  // L4: la tabla, para la cantidad escrita o para el máximo.
  const cantidad = e.cantidad ?? maxTotal;
  const { filas } = pasada(cantidad);
  const prod = new Map(e.productos.map((p) => [p.tipo, p]));
  const faltan: FaltaP1[] = filas
    .filter((f) => f.falta > 0)
    .map((f) => {
      const sobra = prod.get(f.tipo)?.netoHora ?? 0;
      return {
        tipo: f.tipo,
        falta: f.falta,
        diasConSobra: sobra > 0 ? f.falta / (sobra * 24) : null,
        pista: sobra > 0 ? null : pistaP0(fabricaDe.get(f.tipo)!.in[0][0], e.p0table, e.colonias),
      };
    });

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
    trabajo,
    tiempoHoras,
    valorFabricado,
    valorGastado,
    fallos: e.guardado.fallos,
    hangaresCargando: e.guardado.hangaresCargando,
  };
}
