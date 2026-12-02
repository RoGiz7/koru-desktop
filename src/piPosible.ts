// Planetología · Posible: «con lo que ya me sobra y con lo que tengo guardado, ¿qué podría fabricar
// un escalón más arriba?». Módulo PURO (sin React, sin i18n, sin red): lo prueba
// scripts/verificar_pi_posible.mjs. La pantalla no cuenta nada: pinta lo que sale de aquí.
// Las reglas son las del brief de la fase 2 (documentacion/brief-planetologia-2-posible.md, que no
// sube): A1-A8 y B1-B7.
//
// ⚠️ Los dos bloques NO se mezclan nunca: lo que sobra CADA HORA (sostenido, de `netoHora` de
//   piFlujo) y lo que hay GUARDADO (una vez, cantidad finita). Sumarlos sería sumar un caudal con un
//   depósito.
// ⚠️ Cada candidato se calcula SOLO, con TODO lo que hay (A4, B4). Dos productos que gastan la misma
//   Agua no se reparten el Agua: es «esto o lo otro». Por eso no hay ningún total de producción de
//   estos bloques; repartir daría cifras que no corresponden a ninguna decisión real.
// ⚠️ Del P1 en adelante. El P0 no viaja y lo que le pase ya está en Producción: no cuenta ni como
//   excedente ni como guardado.
import type { Planet, PiSchematic } from "./types";
// Con `.ts`: lo importa también Node, sin bundler, en scripts/verificar_pi_posible.mjs.
import { tiersPi, type PiColoniaEntrada, type PiProducto } from "./piFlujo.ts";

/** pi_p0_planets.json, lo que hace falta de él (P0 → tipos de planeta que lo dan). */
type TablaP0 = { p0: Record<string, { planets: string[] }> } | null;

/** Un personaje cuyos hangares no se pudieron leer, o no enteros. */
export type FalloHangar = {
  personaje: number;
  /** «permiso»: le falta el permiso de assets · «error»: no se pudo leer · «incompleta»: una
   *  página de ESI se perdió (lo leído sí cuenta). */
  motivo: "permiso" | "error" | "incompleta";
  detalle?: string;
};

export type EntradaPosible = {
  /** `calcularPiFlujo(...).productos`. */
  productos: readonly PiProducto[];
  /** Las colonias de la vista, con su detalle: el tipo de planeta (pista A7) y lo guardado en sus
   *  pines (B1). */
  colonias: readonly PiColoniaEntrada[];
  esquemas: Readonly<Record<string, PiSchematic>>;
  p0table: TablaP0;
  precios: ReadonlyMap<number, number>;
  /** Los personajes de la vista: un hangar de otro personaje NO cuenta. */
  personajesVista: readonly number[];
  hangares: {
    /** personaje → (tipo → unidades), lo que se pudo leer. */
    porPersonaje: ReadonlyMap<number, ReadonlyMap<number, number>>;
    fallos: readonly FalloHangar[];
    /** Aún no ha llegado la lectura: el bloque B sale solo con planetas y lo dice. */
    cargando: boolean;
  };
  /** Para ordenar a igualdad (A6). Lo da la pantalla, en su idioma. */
  nombre: (tipo: number) => string;
};

// ---------- A. Con lo que te sobra cada hora ----------

export type EstadoInsumo = "sobra" | "gastasTodo" | "noProduces";

export type InsumoA = {
  tipo: number;
  /** Lo que pide UNA fábrica del esquema por hora. */
  pideHora: number;
  estado: EstadoInsumo;
  /** netoHora del insumo (0 si no sobra). */
  sobraHora: number;
};

export type CompletoA = {
  esquemaId: number;
  producto: number;
  tier: number;
  salidaCiclo: number;
  cicloSeg: number;
  insumos: InsumoA[];
  /** mín(sobra / pide por hora), a UN decimal y hacia abajo: nunca promete media fábrica de más. */
  fabricas: number;
  /** fabricas × salida por hora: con las fábricas ya redondeadas, para que las cifras de la
   *  pantalla se multipliquen entre sí («3,6 fábricas · 18/h» con 5/h cada una). */
  productoHora: number;
  /** El insumo del mínimo. */
  manda: number;
  /** productoHora × 24 × precio; null si no hay precio del producto. Nunca 0 por falta de precio. */
  valorDia: number | null;
  /** Lo que valen al día los insumos que gastaría; null si falta el precio de alguno. */
  valorInsumosDia: number | null;
};

/** La pista de un insumo que falta (A7). Sin prometer que quepa: no sabemos CPU ni energía. */
export type PistaA =
  | {
      clase: "p0";
      /** El P0 del que sale (si es P1). */
      p0: number;
      /** Tipos de planeta que lo dan (cadena de ESI, `planet_type`). */
      tiposPlaneta: string[];
      /** Las colonias de la vista que ya están en un planeta de esos tipos. */
      colonias: Planet[];
    }
  | { clase: "fabrica"; /** P2+: con qué se fabrica. */ insumos: number[] }
  | { clase: "gastas"; /** «lo gastas todo»: en qué. */ en: number[] };

/** La pista de un P1 que no produces: de qué P0 sale, en qué tipos de planeta, y tus colonias de
 *  la vista en esos tipos. La usan Posible (A7) y el Planificador por lotes (L7): una sola. */
export function pistaP0(
  p0: number,
  p0table: TablaP0,
  colonias: readonly PiColoniaEntrada[],
): Extract<PistaA, { clase: "p0" }> {
  const tiposPlaneta = [...(p0table?.p0[String(p0)]?.planets ?? [])];
  return {
    clase: "p0",
    p0,
    tiposPlaneta,
    colonias: colonias.map((c) => c.planet).filter((pl) => tiposPlaneta.includes(pl.planet_type)),
  };
}

export type GrupoFaltaUno = {
  /** El insumo que falta y que abriría los productos del grupo. */
  insumo: number;
  motivo: "gastasTodo" | "noProduces";
  pista: PistaA;
  productos: {
    esquemaId: number;
    producto: number;
    tier: number;
    /** Los insumos de ese producto que YA te sobran. */
    yaSobran: number[];
  }[];
};

// ---------- B. Con lo que tienes guardado ----------

export type InsumoB = {
  tipo: number;
  /** Lo que pide UN ciclo del esquema. */
  pideCiclo: number;
  enPlanetas: number;
  enHangares: number;
};

export type CandidatoB = {
  esquemaId: number;
  producto: number;
  tier: number;
  salidaCiclo: number;
  cicloSeg: number;
  insumos: InsumoB[];
  /** mín(floor(guardado / lo que pide un ciclo)). */
  ciclos: number;
  unidades: number;
  /** El insumo que se acaba antes. */
  manda: number;
  /** ciclos × cicloSeg / 3600: lo que es eso para UNA fábrica. */
  horasUnaFabrica: number;
  valor: number | null;
  valorInsumos: number | null;
  /** B6: alguna fábrica de la vista gasta alguno de sus insumos (`demandaHora > 0`). Esos son. */
  usaGuardadoQueAlimenta: number[];
};

export type ResultadoPosible = {
  completos: CompletoA[];
  faltaUno: GrupoFaltaUno[];
  /** A8: candidatos a los que les faltan dos insumos o más (solo el número). */
  faltaDosOMas: number;
  /** Los P1+ que salen de la red, de más a menos por hora. */
  sobran: { tipo: number; sobraHora: number }[];
  guardado: {
    candidatos: CandidatoB[];
    /** Todo lo guardado P1+, partido (B1). */
    porTipo: { tipo: number; enPlanetas: number; enHangares: number }[];
    /** Valor de todo lo guardado P1+ (solo lo que tiene precio). */
    valor: number;
    todoConPrecio: boolean;
    /** B7: personajes de la vista cuyos hangares no se leyeron (o no enteros). Nunca cuentan como 0
     *  sin decirlo. */
    fallos: FalloHangar[];
    /** La lectura de hangares no ha llegado: B sale solo con planetas. */
    hangaresCargando: boolean;
  };
};

/** Un decimal, hacia abajo, sin que el error de coma flotante quite una décima (3,6 / 1 = 3,59…). */
function decimaAbajo(x: number): number {
  return Math.floor(x * 10 + 1e-9) / 10;
}

export function calcularPosible(e: EntradaPosible): ResultadoPosible {
  const tiers = tiersPi(e.esquemas);
  const tierDe = (t: number) => tiers.get(t) ?? 0;
  const prod = new Map(e.productos.map((p) => [p.tipo, p]));
  const fabricaDe = new Map<number, PiSchematic>();
  for (const s of Object.values(e.esquemas)) fabricaDe.set(s.out[0], s);
  const precio = (t: number) => e.precios.get(t) ?? null;
  const esquemas = Object.entries(e.esquemas)
    .map(([id, s]) => ({ id: Number(id), s }))
    .sort((a, b) => a.id - b.id);

  // ---- A ----
  const sobraDe = (t: number) => {
    const p = prod.get(t);
    return tierDe(t) >= 1 && p && p.netoHora > 0 ? p.netoHora : 0;
  };
  const estadoDe = (t: number): EstadoInsumo => {
    if (sobraDe(t) > 0) return "sobra";
    const p = prod.get(t);
    return p && p.producidoHora > 0 ? "gastasTodo" : "noProduces";
  };

  const completos: CompletoA[] = [];
  const grupos = new Map<number, GrupoFaltaUno>();
  let faltaDosOMas = 0;
  for (const { id, s } of esquemas) {
    if (!(s.t > 0)) continue;
    const insumos: InsumoA[] = s.in.map(([t, q]) => ({
      tipo: t,
      pideHora: (q * 3600) / s.t,
      estado: estadoDe(t),
      sobraHora: sobraDe(t),
    }));
    // A1: al menos un insumo P1+ que sale de la red.
    if (!insumos.some((i) => i.estado === "sobra")) continue;
    const faltan = insumos.filter((i) => i.estado !== "sobra");
    const producto = s.out[0];
    if (faltan.length === 0) {
      let manda = insumos[0];
      for (const i of insumos) if (i.sobraHora / i.pideHora < manda.sobraHora / manda.pideHora) manda = i;
      const fabricas = decimaAbajo(manda.sobraHora / manda.pideHora);
      const productoHora = (fabricas * s.out[1] * 3600) / s.t;
      const pp = precio(producto);
      let valorInsumosDia: number | null = 0;
      for (const i of insumos) {
        const pi = precio(i.tipo);
        valorInsumosDia = pi == null || valorInsumosDia == null ? null : valorInsumosDia + fabricas * i.pideHora * 24 * pi;
      }
      completos.push({
        esquemaId: id,
        producto,
        tier: tierDe(producto),
        salidaCiclo: s.out[1],
        cicloSeg: s.t,
        insumos,
        fabricas,
        productoHora,
        manda: manda.tipo,
        valorDia: pp == null ? null : productoHora * 24 * pp,
        valorInsumosDia,
      });
    } else if (faltan.length === 1) {
      const f = faltan[0];
      let g = grupos.get(f.tipo);
      if (!g) {
        g = { insumo: f.tipo, motivo: f.estado as GrupoFaltaUno["motivo"], pista: pista(f.tipo, f.estado), productos: [] };
        grupos.set(f.tipo, g);
      }
      g.productos.push({
        esquemaId: id,
        producto,
        tier: tierDe(producto),
        yaSobran: insumos.filter((i) => i.estado === "sobra").map((i) => i.tipo),
      });
    } else faltaDosOMas++;
  }

  function pista(t: number, estado: EstadoInsumo): PistaA {
    if (estado === "gastasTodo") return { clase: "gastas", en: [...(prod.get(t)?.seGastaEn ?? [])] };
    const s = fabricaDe.get(t);
    if (tierDe(t) === 1 && s) return pistaP0(s.in[0][0], e.p0table, e.colonias);
    return { clase: "fabrica", insumos: s ? s.in.map(([i]) => i) : [] };
  }

  completos.sort((a, b) => b.productoHora - a.productoHora || a.esquemaId - b.esquemaId);
  for (const g of grupos.values())
    g.productos.sort((a, b) => e.nombre(a.producto).localeCompare(e.nombre(b.producto)) || a.producto - b.producto);
  // A6: el que más abre primero; a igualdad, por nombre.
  const faltaUno = [...grupos.values()].sort(
    (a, b) =>
      b.productos.length - a.productos.length ||
      e.nombre(a.insumo).localeCompare(e.nombre(b.insumo)) ||
      a.insumo - b.insumo,
  );

  const sobran = e.productos
    .filter((p) => sobraDe(p.tipo) > 0)
    .map((p) => ({ tipo: p.tipo, sobraHora: p.netoHora }))
    .sort((a, b) => b.sobraHora - a.sobraHora || a.tipo - b.tipo);

  // ---- B ----
  const enPlanetas = new Map<number, number>();
  for (const c of e.colonias)
    for (const pin of c.detalle?.pins ?? [])
      for (const x of pin.contents)
        if (tierDe(x.type_id) >= 1) enPlanetas.set(x.type_id, (enPlanetas.get(x.type_id) ?? 0) + x.amount);
  const vista = new Set(e.personajesVista);
  const enHangares = new Map<number, number>();
  for (const [pj, m] of e.hangares.porPersonaje) {
    if (!vista.has(pj)) continue; // B: el hangar de un personaje fuera de la vista no cuenta.
    for (const [t, n] of m) if (tierDe(t) >= 1) enHangares.set(t, (enHangares.get(t) ?? 0) + n);
  }
  const guardadoDe = (t: number) => (enPlanetas.get(t) ?? 0) + (enHangares.get(t) ?? 0);

  const candidatos: CandidatoB[] = [];
  for (const { id, s } of esquemas) {
    if (s.in.length === 0) continue;
    // B2: TODOS los insumos con guardado para al menos un ciclo. Por debajo de un ciclo no hace
    // nada (las migajas de la fase 1, 12.4): no es candidato.
    if (!s.in.every(([t, q]) => tierDe(t) >= 1 && guardadoDe(t) >= q)) continue;
    let manda = s.in[0];
    for (const x of s.in) if (Math.floor(guardadoDe(x[0]) / x[1]) < Math.floor(guardadoDe(manda[0]) / manda[1])) manda = x;
    const ciclos = Math.floor(guardadoDe(manda[0]) / manda[1]);
    const producto = s.out[0];
    const unidades = ciclos * s.out[1];
    const pp = precio(producto);
    let valorInsumos: number | null = 0;
    for (const [t, q] of s.in) {
      const pi = precio(t);
      valorInsumos = pi == null || valorInsumos == null ? null : valorInsumos + ciclos * q * pi;
    }
    candidatos.push({
      esquemaId: id,
      producto,
      tier: tierDe(producto),
      salidaCiclo: s.out[1],
      cicloSeg: s.t,
      insumos: s.in.map(([t, q]) => ({ tipo: t, pideCiclo: q, enPlanetas: enPlanetas.get(t) ?? 0, enHangares: enHangares.get(t) ?? 0 })),
      ciclos,
      unidades,
      manda: manda[0],
      horasUnaFabrica: (ciclos * s.t) / 3600,
      valor: pp == null ? null : unidades * pp,
      valorInsumos,
      usaGuardadoQueAlimenta: s.in.map(([t]) => t).filter((t) => (prod.get(t)?.demandaHora ?? 0) > 0),
    });
  }
  candidatos.sort((a, b) => (b.valor ?? -1) - (a.valor ?? -1) || a.esquemaId - b.esquemaId);

  const tiposGuardados = [...new Set([...enPlanetas.keys(), ...enHangares.keys()])].sort((a, b) => a - b);
  let valor = 0;
  let todoConPrecio = true;
  for (const t of tiposGuardados) {
    const p = precio(t);
    if (p == null) todoConPrecio = false;
    else valor += guardadoDe(t) * p;
  }

  return {
    completos,
    faltaUno,
    faltaDosOMas,
    sobran,
    guardado: {
      candidatos,
      porTipo: tiposGuardados.map((t) => ({ tipo: t, enPlanetas: enPlanetas.get(t) ?? 0, enHangares: enHangares.get(t) ?? 0 })),
      valor,
      todoConPrecio,
      fallos: e.hangares.fallos.filter((f) => vista.has(f.personaje)),
      hangaresCargando: e.hangares.cargando,
    },
  };
}
