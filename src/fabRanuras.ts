// Fabricación · fase 3 — las RANURAS de cada personaje y los trabajos que ya corren. Puro: sin React,
// sin invoke, sin Date.now(). Lo usan «En marcha», «Posible» y el calendario.
//
//   · Fabricación: 1 + Mass Production + Advanced Mass Production. Es `ranurasDe`, la de Pedidos,
//     importada tal cual (no se escribe otra vez: `verificar_pedidos_plan.mjs` la prueba allí).
//   · Reacción: 1 + Mass Reactions + Advanced Mass Reactions, y CERO sin Reactions: sin ella no se
//     lanza ninguna fórmula (las 120 del catálogo la piden; comprobado el 04-12).
//   · Ocupa ranura todo trabajo sin recoger: en marcha, pausado o PARA RECOGER. Uno listo sigue en
//     su ranura hasta que lo recoges.
//   · Ciencia (copiar, inventar, investigar) no entra: `orders_wip` solo trae fabricación y reacción.
//
// ⚠️ Un personaje cuyas skills no se han podido leer NO tiene «0 ranuras»: no se sabe. Sale con
//   `leido: false` y no suma en los totales. Un cero ahí diría «no puede» de alguien que quizá sí.

import { ranurasDe } from "./pedidosCalendario.ts";
import { REACTIONS_SKILL } from "./fabCuenta.ts";
import type { BpIndustry } from "./fabCuenta.ts";

export const MASS_REACTIONS = 45748;
export const ADV_MASS_REACTIONS = 45749;

export type Clase = "fabricacion" | "reaccion";

/** Un personaje tal como llega a la sección. `levels` null = no se pudieron leer sus skills. */
export type PersonajeRanuras = { character_id: number; name: string; levels: Record<number, number> | null };

/** Un trabajo de industria SIN ENTREGAR (o entregado hace poco), ya en unidades. Lo arma
 *  `trabajosDeWip` a partir de lo que devuelve `orders_wip`. */
export type TrabajoVivo = {
  jobId: number;
  charId: number;
  clase: Clase;
  /** Lo que produce. */
  tid: number;
  runs: number;
  /** runs × lo que sale por run. */
  unidades: number;
  /** Cuándo acaba (ms). null = ESI no lo dijo. */
  fin: number | null;
  /** El de ESI: active · paused · ready · delivered (y cualquier otro que llegue, tal cual). */
  estado: string;
};

/** Una fila de `orders_wip`, como la devuelve Rust. */
export type WipJobFila = {
  job_id: number;
  character_id: number;
  activity_id: number;
  product_type_id: number | null;
  blueprint_type_id: number;
  runs: number;
  status: string | null;
  end_date: string | null;
};

/** De `orders_wip` a trabajos: la clase por la actividad (1 fabricar; 9 y 11 reaccionar), las
 *  unidades con lo que sale por run del catálogo. Una fila sin producto o de otra actividad no
 *  entra (no es un trabajo de esta sección), y se cuenta en `fuera` para poder decirlo. */
export function trabajosDeWip(filas: WipJobFila[], ind: BpIndustry): { trabajos: TrabajoVivo[]; fuera: number } {
  const trabajos: TrabajoVivo[] = [];
  let fuera = 0;
  for (const j of filas) {
    const clase: Clase | null = j.activity_id === 1 ? "fabricacion" : j.activity_id === 9 || j.activity_id === 11 ? "reaccion" : null;
    if (clase == null || j.product_type_id == null) {
      fuera++;
      continue;
    }
    const b = ind[String(j.blueprint_type_id)];
    const act = clase === "fabricacion" ? b?.m : b?.r;
    const porRun = (act?.out ?? []).find((x) => x[0] === j.product_type_id)?.[1] ?? act?.out?.[0]?.[1] ?? 1;
    const fin = j.end_date ? Date.parse(j.end_date) : NaN;
    trabajos.push({
      jobId: j.job_id,
      charId: j.character_id,
      clase,
      tid: j.product_type_id,
      runs: j.runs,
      unidades: j.runs * porRun,
      fin: isFinite(fin) ? fin : null,
      estado: j.status ?? "",
    });
  }
  return { trabajos, fuera };
}

/** ¿Ocupa ranura? Todo lo que no se ha recogido. Un entregado ya no. */
export const ocupaRanura = (t: TrabajoVivo) => t.estado === "active" || t.estado === "paused" || t.estado === "ready";

/** Para recoger: listo según ESI, o en marcha con el fin ya pasado (ESI tarda en cambiarlo). */
export const paraRecoger = (t: TrabajoVivo, ahora: number) =>
  t.estado === "ready" || (t.estado === "active" && t.fin != null && t.fin <= ahora);

export function ranurasReaccion(c: { levels: Record<number, number> }): number {
  if ((c.levels[REACTIONS_SKILL] ?? 0) < 1) return 0;
  return 1 + (c.levels[MASS_REACTIONS] ?? 0) + (c.levels[ADV_MASS_REACTIONS] ?? 0);
}

export type Cupo = { total: number; ocupadas: number; libres: number };
export type RanurasPj = {
  charId: number;
  nombre: string;
  /** false = sus skills no se leyeron: `fabricacion` y `reaccion` son null (no se sabe). */
  leido: boolean;
  reacciona: boolean;
  fabricacion: Cupo | null;
  reaccion: Cupo | null;
};
export type Ranuras = {
  porPersonaje: RanurasPj[];
  /** Solo de los personajes leídos. */
  totales: Record<Clase, Cupo>;
  /** Los que no se pudieron leer (van a la franja ámbar). */
  sinLeer: number[];
};

export function calcularRanuras(personajes: PersonajeRanuras[], trabajos: TrabajoVivo[]): Ranuras {
  const totales: Record<Clase, Cupo> = {
    fabricacion: { total: 0, ocupadas: 0, libres: 0 },
    reaccion: { total: 0, ocupadas: 0, libres: 0 },
  };
  const porPersonaje: RanurasPj[] = [];
  const sinLeer: number[] = [];
  for (const c of personajes) {
    if (c.levels == null) {
      sinLeer.push(c.character_id);
      porPersonaje.push({ charId: c.character_id, nombre: c.name, leido: false, reacciona: false, fabricacion: null, reaccion: null });
      continue;
    }
    const levels = c.levels;
    const cupo = (clase: Clase): Cupo => {
      const total = clase === "fabricacion" ? ranurasDe({ ...c, levels }) : ranurasReaccion({ levels });
      const ocupadas = trabajos.filter((t) => t.charId === c.character_id && t.clase === clase && ocupaRanura(t)).length;
      return { total, ocupadas, libres: Math.max(0, total - ocupadas) };
    };
    const f = cupo("fabricacion");
    const r = cupo("reaccion");
    for (const [k, v] of [["fabricacion", f], ["reaccion", r]] as const) {
      totales[k].total += v.total;
      totales[k].ocupadas += v.ocupadas;
      totales[k].libres += v.libres;
    }
    porPersonaje.push({ charId: c.character_id, nombre: c.name, leido: true, reacciona: r.total > 0, fabricacion: f, reaccion: r });
  }
  return { porPersonaje, totales, sinLeer };
}

/** Cuándo queda libre cada ranura de un personaje y una clase («libre desde», ms), de la que antes
 *  se libera a la que más tarde. Un trabajo que corre la ocupa hasta su fin; uno para recoger (o
 *  sin fin conocido, o con el fin pasado) la libera AHORA: se supone que lo recoges antes de lanzar.
 *  Un pausado, hasta su fin (si ya pasó, ahora): ESI no dice cuándo se reanuda. */
export function libreDesde(total: number, charId: number, clase: Clase, trabajos: TrabajoVivo[], ahora: number): number[] {
  const busy = trabajos
    .filter((t) => t.charId === charId && t.clase === clase && ocupaRanura(t))
    .map((t) => (t.estado === "ready" || t.fin == null || t.fin <= ahora ? ahora : t.fin))
    .sort((a, b) => a - b);
  // Con MÁS trabajos que ranuras (se bajó una skill con trabajos dentro), las ranuras se liberan al
  // ritmo de los ÚLTIMOS: tomar los primeros diría que hay una libre cuando aún no la hay.
  if (busy.length >= total) return busy.slice(busy.length - total);
  return [...Array<number>(total - busy.length).fill(ahora), ...busy];
}
