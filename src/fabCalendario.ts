// Fabricación · fase 3 — «¿Para cuándo está?». Puro: sin React, sin invoke, sin Date.now().
//
// Dos piezas:
//   · el NÚCLEO (`repartir`) reparte trabajos abstractos entre ranuras. No sabe nada del catálogo:
//     cada trabajo trae su clase, sus runs, a quién espera y cuánto tardaría cada personaje. Así se
//     prueba con un caso hecho a mano (`verificar_fab_calendario.mjs`).
//   · el ADAPTADOR (`calendarioDelPlan`) saca esos trabajos del plan (`fabPlan`) y las ranuras de
//     los trabajos que ya corren.
//
// Sustituye a «como mínimo» (R10), que contaba cada trabajo en UNA sola ranura (121 días con una
// reacción de 514 runs). `pedidosCalendario.ts` es el antecedente (solo fabricación, sobre el plan
// viejo) y no se toca: de allí sale `ranurasDe`, y la regla de troceo y de la ranura que ANTES
// termina es la misma.
//
// Reglas (C1–C8 del brief de la fase 3, en documentacion/, no sube):
//   C1 entran las piezas con runs por lanzar y vía Fabricar o Reaccionar, objetivo a objetivo en el
//      orden del plan. Sin plano tuyo, entra marcada «sin plano». Lo que nadie puede lanzar no se
//      programa y su objetivo se queda SIN FECHA, diciendo por qué.
//   C2 ranuras por personaje y clase; una reacción nunca usa ranura de fabricación ni al revés.
//   C3 solo quien tiene las skills, con SU duración (no la del más rápido).
//   C4 no antes de que acaben los trabajos del plan que le dan materiales, ni los trabajos en
//      marcha que el plan cuenta para sus materiales. Lo que se compra, se mina o se trae se da por
//      puesto (y se cuenta).
//   C5 trocear en `min(runs, ceil(duración / chunkH))` partes con el más rápido; y además ninguna
//      parte de más de una run de más de 30 días (tope del juego, dado de memoria: sin contrastar).
//   C6 voraz: dentro de cada objetivo lo más profundo primero (a igual profundidad, el orden en que
//      llegan: por typeID desde el plan). Cada parte a la ranura que ANTES LA TERMINA; empates: la
//      que antes empieza · la que lleva más tiempo libre · el orden de los personajes · su índice.
//   C7 la fecha del objetivo es el fin de su casco, y nunca antes que un trabajo en marcha que el
//      plan cuente para el propio objetivo.
//   C8 devuelve las partes, la fecha (o por qué no la hay) y lo que se ha dado por puesto.
//
// ⚠️ DECISIÓN que el brief no cubre (04-12, para el visto bueno): lo que ESPERA a un trabajo que
//   nadie puede lanzar tampoco se programa («bloqueado»). Programarlo como si el material ya
//   estuviera daría una fecha que no existe en la cola de «lo siguiente».

import { quienPuede, recetaTrabajo } from "./fabPlan.ts";
import type { FabPlanInput, ObjetivoPlan, Pieza } from "./fabPlan.ts";
import { ranurasDe } from "./pedidosCalendario.ts";
import { libreDesde, ranurasReaccion } from "./fabRanuras.ts";
import type { Clase, TrabajoVivo } from "./fabRanuras.ts";

export const H_MS = 3600 * 1000;
/** C5 · Ninguna parte de más de una run puede durar más de esto (30 días). */
export const TOPE_PARTE_MS = 30 * 24 * H_MS;

// =============================================================================================
// El NÚCLEO

export type TrabajoNucleo = {
  id: string;
  clase: Clase;
  runs: number;
  profundidad: number;
  /** Ids (del mismo grupo) que tienen que acabar antes de empezar. */
  espera: string[];
  /** No antes de esto (ms): los trabajos en marcha que el plan cuenta para sus materiales. */
  noAntes: number;
  /** Lo que tardaría el personaje `pj` (índice) en `runs` runs, en ms. null = no puede (C3). */
  dur: (pj: number, runs: number) => number | null;
};

export type ParteProgramada = {
  grupo: number;
  id: string;
  parte: number;
  partes: number;
  runs: number;
  pj: number;
  ranura: number;
  inicio: number;
  fin: number;
};

export type Reparto = {
  partes: ParteProgramada[];
  /** Por grupo: id → cuándo acaba (solo los programados). */
  fin: Map<string, number>[];
  /** Por grupo: los que nadie puede lanzar. */
  sinQuien: Set<string>[];
  /** Por grupo: los que esperan a algo que no se programó (directa o indirectamente). */
  bloqueados: Set<string>[];
};

/** Las ranuras de partida: por personaje y clase, «libre desde» (ms) de cada una. Se modifica. */
export type RanurasCal = Record<Clase, number[]>[];

export function repartir(
  grupos: TrabajoNucleo[][],
  ranurasIni: RanurasCal,
  opt: { ahora: number; chunkMs: number; topeMs?: number },
): Reparto {
  const tope = opt.topeMs ?? TOPE_PARTE_MS;
  // Copia: el núcleo no toca lo que le pasan.
  const slots: RanurasCal = ranurasIni.map((r) => ({ fabricacion: [...r.fabricacion], reaccion: [...r.reaccion] }));
  const out: Reparto = { partes: [], fin: [], sinQuien: [], bloqueados: [] };

  grupos.forEach((trabajos, g) => {
    const fin = new Map<string, number>();
    const sinQuien = new Set<string>();
    const bloqueados = new Set<string>();
    // C6 · Lo más profundo primero; a igual profundidad, el orden en que llegan (sort estable).
    const orden = [...trabajos].sort((a, b) => b.profundidad - a.profundidad);
    for (const t of orden) {
      if (t.espera.some((e) => sinQuien.has(e) || bloqueados.has(e))) {
        bloqueados.add(t.id);
        continue;
      }
      const pjs = slots.map((_, i) => i).filter((i) => slots[i][t.clase].length > 0 && t.dur(i, t.runs) != null);
      if (pjs.length === 0) {
        sinQuien.add(t.id);
        continue;
      }
      // C4 · Cuándo puede empezar.
      const listo = Math.max(opt.ahora, t.noAntes, ...t.espera.map((e) => fin.get(e) ?? opt.ahora));
      // C5 · Cuántas partes: por `chunkH` con el más rápido, y el tope de 30 días por parte.
      const minDur = (r: number) => Math.min(...pjs.map((i) => t.dur(i, r)!));
      const total = minDur(t.runs);
      let partes = opt.chunkMs > 0 && total > opt.chunkMs ? Math.min(t.runs, Math.ceil(total / opt.chunkMs)) : 1;
      let maxRuns = Math.max(1, Math.floor((tope * t.runs) / total));
      while (maxRuns > 1 && minDur(maxRuns) > tope) maxRuns--;
      partes = Math.min(t.runs, Math.max(partes, Math.ceil(t.runs / maxRuns)));

      let acaba = listo;
      let resto = t.runs;
      for (let k = 0; k < partes; k++) {
        const runs = Math.ceil(resto / (partes - k));
        resto -= runs;
        let mejor: { pj: number; s: number; ini: number; fin: number; libre: number } | null = null;
        for (const pj of pjs) {
          const d = t.dur(pj, runs)!;
          // El tope de 30 días vale para CADA personaje: uno lento no puede llevarse una parte que en
          // el juego no le dejaría lanzar.
          if (runs > 1 && d > tope) continue;
          const ls = slots[pj][t.clase];
          for (let s = 0; s < ls.length; s++) {
            const ini = Math.max(ls[s], listo);
            const f = ini + d;
            const gana =
              !mejor ||
              f < mejor.fin ||
              (f === mejor.fin &&
                (ini < mejor.ini || (ini === mejor.ini && (ls[s] < mejor.libre || (ls[s] === mejor.libre && (pj < mejor.pj || (pj === mejor.pj && s < mejor.s)))))));
            if (gana) mejor = { pj, s, ini, fin: f, libre: ls[s] };
          }
        }
        // Con el más rápido dentro del tope por construcción, siempre hay alguno.
        const m = mejor!;
        slots[m.pj][t.clase][m.s] = m.fin;
        out.partes.push({ grupo: g, id: t.id, parte: k + 1, partes, runs, pj: m.pj, ranura: m.s, inicio: m.ini, fin: m.fin });
        acaba = Math.max(acaba, m.fin);
      }
      fin.set(t.id, acaba);
    }
    out.fin.push(fin);
    out.sinQuien.push(sinQuien);
    out.bloqueados.push(bloqueados);
  });
  return out;
}

// =============================================================================================
// El ADAPTADOR

export type PersonajeCal = { character_id: number; name: string; levels: Record<number, number> };

export type TrabajoCalendario = {
  orderId: number | null;
  tid: number;
  clase: Clase;
  runs: number;
  parte: number;
  partes: number;
  charId: number;
  inicio: number;
  fin: number;
  /** Fabricar sin plano tuyo: es una estimación (C1). */
  sinPlano: boolean;
};

/** C8 · Lo que el calendario da por puesto: piezas a las que les falta algo y no se fabrican. */
export type DadoPorPuesto = { comprar: number; traer: number; otrasVias: number; sinDecidir: number };

export type FechaObjetivo = {
  orderId: number | null;
  /** null = sin fecha: ver `nadie` y `bloqueadas`. */
  fin: number | null;
  /** Piezas que nadie puede lanzar (por eso no hay fecha). */
  nadie: number[];
  /** Piezas que esperan a una de esas y no se han programado. */
  bloqueadas: number[];
  trabajos: number;
  puesto: DadoPorPuesto;
};

export type Calendario = {
  trabajos: TrabajoCalendario[];
  fechas: FechaObjetivo[];
};

export type CalCtx = Pick<FabPlanInput, "ind" | "tree" | "bpByProduct" | "reactByProduct" | "owned" | "timeFor" | "reactBonosFor">;

const despliega = (p: Pieza) => p.via === "fabricar" || p.via === "reaccionar";
const finEnMarcha = (p: Pieza) => Math.max(0, ...p.partesEnMarcha.filter((x) => !x.entregado).map((x) => x.fin));

export function calendarioDelPlan(
  objetivos: ObjetivoPlan[],
  ctx: CalCtx,
  personajes: PersonajeCal[],
  vivos: TrabajoVivo[],
  opt: { ahora: number; chunkH: number },
): Calendario {
  const { ahora } = opt;
  // C2 · Las ranuras de partida, con lo que ya corre.
  const ranuras: RanurasCal = personajes.map((c) => ({
    fabricacion: libreDesde(ranurasDe(c), c.character_id, "fabricacion", vivos, ahora),
    reaccion: libreDesde(ranurasReaccion(c), c.character_id, "reaccion", vivos, ahora),
  }));

  const grupos: TrabajoNucleo[][] = objetivos.map((o) => {
    const enPlan = new Map(o.piezas.map((p) => [p.tid, p]));
    // C1 · Lo que entra. Las piezas ya llegan del plan por profundidad y typeID.
    return o.piezas
      .filter((p) => p.runs > 0 && despliega(p))
      .map((p): TrabajoNucleo => {
        const como = p.via === "fabricar" ? "fabricar" : "reaccionar";
        const espera: string[] = [];
        let noAntes = 0;
        for (const m of p.materiales) {
          const pm = enPlan.get(m.tid);
          if (!pm) continue;
          if (pm.runs > 0 && despliega(pm)) espera.push(String(pm.tid));
          noAntes = Math.max(noAntes, finEnMarcha(pm));
        }
        return {
          id: String(p.tid),
          clase: como === "fabricar" ? "fabricacion" : "reaccion",
          runs: p.runs,
          profundidad: p.profundidad,
          espera,
          noAntes,
          // C3 · La duración de ESE personaje, con la cuenta de R9 (la de `quienPuede`).
          dur: (pj, runs) => {
            const r = recetaTrabajo(p.tid, como, runs, ctx);
            const q = r ? quienPuede(r, [personajes[pj]]) : [];
            return q.length ? q[0].seg * 1000 : null;
          },
        };
      });
  });

  const rep = repartir(grupos, ranuras, { ahora, chunkMs: opt.chunkH > 0 ? opt.chunkH * H_MS : 0 });

  const trabajos: TrabajoCalendario[] = rep.partes.map((x) => {
    const o = objetivos[x.grupo];
    const p = o.piezas.find((y) => String(y.tid) === x.id)!;
    return {
      orderId: o.order.id ?? null,
      tid: p.tid,
      clase: p.via === "fabricar" ? "fabricacion" : "reaccion",
      runs: x.runs,
      parte: x.parte,
      partes: x.partes,
      charId: personajes[x.pj].character_id,
      inicio: x.inicio,
      fin: x.fin,
      sinPlano: p.estimado,
    };
  });

  const fechas: FechaObjetivo[] = objetivos.map((o, g) => {
    const nadie = [...rep.sinQuien[g]].map(Number);
    const bloqueadas = [...rep.bloqueados[g]].map(Number);
    const casco = o.piezas.find((p) => p.tid === o.order.product_type_id);
    const finCasco = casco ? rep.fin[g].get(String(casco.tid)) ?? ahora : ahora;
    // C7 · Nunca antes que un trabajo en marcha que el plan cuente para el propio objetivo.
    const fin = Math.max(finCasco, ...o.piezas.map(finEnMarcha));
    const puesto: DadoPorPuesto = { comprar: 0, traer: 0, otrasVias: 0, sinDecidir: 0 };
    for (const p of o.piezas) {
      if (p.fuera + p.nave > 0) puesto.traer++;
      if (p.falta <= 0 || despliega(p)) continue;
      if (p.via === "comprar") puesto.comprar++;
      else if (p.via === "sin") puesto.sinDecidir++;
      else puesto.otrasVias++;
    }
    return {
      orderId: o.order.id ?? null,
      fin: nadie.length || bloqueadas.length ? null : fin,
      nadie,
      bloqueadas,
      trabajos: rep.partes.filter((x) => x.grupo === g).length,
      puesto,
    };
  });

  trabajos.sort((a, b) => a.inicio - b.inicio || a.fin - b.fin);
  return { trabajos, fechas };
}
