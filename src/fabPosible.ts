// Fabricación · fase 3 — «¿Qué puedo lanzar ahora mismo?». Puro: sin React, sin invoke, sin Date.now().
//
// Para cada pieza del plan con runs por lanzar y vía Fabricar o Reaccionar (el casco incluido):
// cuántas de sus runs se pueden lanzar YA con lo que hay físicamente AQUÍ, en qué grupo cae, quién
// puede lanzarla con una ranura libre y, si le falta un solo material, dónde está.
//
// ⚠️ CADA TRABAJO SE CUENTA SOLO, con todo el material «aquí» para él: no se descuenta lo que
//   pedirían los demás. Si dos piden lo mismo, al lanzar uno baja el otro. Se dice en pantalla.
// ⚠️ «Aquí» es el hangar de la instalación (`repartirStock`): ni nave, ni otra estación, ni en
//   marcha. Lo de la nave o de otra estación sale en «dónde está lo que falta», no cuenta como hecho.
// ⚠️ No se mira dónde está el PLANO: tiene que estar en la instalación para lanzar. Se dice.
//
// Las cantidades son las del motor (`matQty` con el ME del plano y los bonos de la ficha; reacción
// con su factor, sin mínimo por run): `verificar_fab_calendario.mjs` exige que, para las runs del
// plan, den BIT A BIT los `materiales` de la pieza. No es una regla de tres: por el redondeo y el
// mínimo de una unidad por run, la mitad de runs no pide la mitad de material.

import { matFactor, matQty } from "./fabCuenta.ts";
import type { BpIndustry, BpTree, Bonos } from "./fabCuenta.ts";
import type { BonosReaccion } from "./fabReaccion.ts";
import { quienPuede, recetaTrabajo, SIN } from "./fabPlan.ts";
import type { FabPlanInput, ObjetivoPlan, Pieza, Via } from "./fabPlan.ts";
import type { OwnedBp, WipEntry } from "./pedidosPlan.ts";
import { libreDesde, ranurasReaccion } from "./fabRanuras.ts";
import type { Clase, Ranuras, TrabajoVivo } from "./fabRanuras.ts";
import { ranurasDe } from "./pedidosCalendario.ts";

export type Grupo = "ya" | "uno" | "varios" | "nadie" | "sinPlano";

/** Un material al que no le llega lo de «aquí» para las runs ENTERAS del plan. */
export type Corto = {
  tid: number;
  /** Lo que pide el trabajo para todas sus runs. */
  pide: number;
  aqui: number;
  falta: number;
  /** La vía de ese material en el plan (null si no es una pieza del plan). */
  via: Via | null;
  enOtraEstacion: number;
  enNave: number;
  /** Unidades en trabajos sin entregar de ese tipo, y cuándo acaba el último. */
  enMarcha: number;
  enMarchaFin: number | null;
  /** Si sale de otro trabajo del plan: sus runs. */
  suTrabajo: { runs: number } | null;
  /** «De fuera» (la columna de la cola): ni sale de otro trabajo del plan ni lo cubre lo que ya
   *  está en marcha. Es lo de otra estación o de una nave, lo de comprar, lo de las otras vías y lo
   *  sin decidir: lo que hay que conseguir antes de lanzar. */
  deFuera: boolean;
};

/** Dónde está lo que falta (grupo «uno»): lo primero que aplica, en este orden. Si es «traer» y lo
 *  de la otra estación o la nave NO llega, `resto` dice de dónde sale lo demás (la siguiente pista
 *  que aplique): con solo la primera, la frase se quedaba en «con eso no llega». */
export type Donde =
  | { tipo: "traer"; enOtraEstacion: number; enNave: number; llega: boolean; resto: DondeResto | null }
  | DondeResto;
export type DondeResto =
  | { tipo: "enMarcha"; unidades: number; fin: number | null }
  | { tipo: "trabajo"; tid: number; runs: number; sePuedeYa: boolean }
  | { tipo: "comprar" }
  | { tipo: "via"; via: Via }
  | { tipo: "sin" };

export type TrabajoPosible = {
  tid: number;
  objetivo: number | null;
  como: "fabricar" | "reaccionar";
  clase: Clase;
  profundidad: number;
  runs: number;
  runsPosibles: number;
  grupo: Grupo;
  /** Ninguno de tus personajes tiene las skills (`pideSkills` del plan). */
  nadiePuede: boolean;
  cortos: Corto[];
  donde: Donde | null;
  /** Los que pueden lanzarlo Y tienen una ranura libre de esa clase, del más rápido al más lento,
   *  con lo que tardarían en las runs que se pueden lanzar (o en todas, si no se puede ninguna). */
  quienYa: { charId: number; seg: number }[];
  /** Lo que tarda con el más rápido de los que tienen las skills (tenga ranura o no), en las mismas
   *  runs que `quienYa`. null = nadie puede. */
  seg: number | null;
  /** El plano o la fórmula con que se hace (para decir si es tuyo, original o copia). */
  receta: number | null;
  /** Si nadie con las skills tiene ranura libre: quién la libera primero, y cuándo (ms). */
  primeroQueLibera: { charId: number; cuando: number } | null;
};

export type PosibleCtx = Pick<
  FabPlanInput,
  "ind" | "tree" | "bpByProduct" | "reactByProduct" | "owned" | "timeFor" | "reactBonosFor" | "bonosFor" | "stock" | "wip"
>;

export type Posible = {
  trabajos: TrabajoPosible[];
  cuenta: Record<Grupo, number>;
};

const despliega = (v: Via) => v === "fabricar" || v === "reaccionar";

/** Lo que pide cada material para `runs` runs de esa pieza, con la cuenta del motor (R5 / R6). */
export function pideMateriales(
  p: Pieza,
  runs: number,
  ctx: { ind: BpIndustry; tree: BpTree | null; bonosFor: ((c: number | null, g: number | null) => Bonos) | null; reactBonosFor: ((g: number | null) => BonosReaccion) | null },
): { tid: number; qty: number }[] {
  if (p.receta == null) return [];
  const act = p.via === "fabricar" ? ctx.ind[String(p.receta)]?.m : ctx.ind[String(p.receta)]?.r;
  if (!act) return [];
  const [cat, grp] = ctx.tree?.bp[String(p.receta)] ?? [null, null];
  let pide: (base: number) => number;
  if (p.via === "fabricar") {
    const f = matFactor(p.me, ctx.bonosFor ? ctx.bonosFor(cat, grp) : null);
    pide = (base) => matQty(base, runs, f);
  } else {
    const fr = ctx.reactBonosFor ? ctx.reactBonosFor(grp).mat : 1;
    pide = (base) => Math.ceil(base * runs * fr);
  }
  return (act.in ?? []).map(([m, base]) => ({ tid: m, qty: pide(base) }));
}

/** El tope de runs que deja tu plano: las que quedan en tus copias (sin tope con el original). */
function topeCopia(owned: Map<number, OwnedBp>, receta: number | null): number {
  const o = receta != null ? owned.get(receta) : undefined;
  return o == null || o.bpo ? Infinity : o.runs;
}

export function calcularPosible(
  objetivos: ObjetivoPlan[],
  ctx: PosibleCtx,
  personajes: { character_id: number; name: string; levels: Record<number, number> }[],
  ranuras: Ranuras,
  vivos: TrabajoVivo[],
  ahora: number,
): Posible {
  const aquiDe = (t: number) => ctx.stock.get(t)?.aqui ?? 0;
  const enMarchaDe = (t: number) => {
    const l = (ctx.wip.get(t) ?? []).filter((x: WipEntry) => !x.entregado);
    return { u: l.reduce((s, x) => s + x.units, 0), fin: l.length ? Math.max(...l.map((x) => x.fin)) : null };
  };
  const libres = (charId: number, clase: Clase) => {
    const r = ranuras.porPersonaje.find((x) => x.charId === charId);
    return (clase === "fabricacion" ? r?.fabricacion : r?.reaccion)?.libres ?? 0;
  };

  const trabajos: TrabajoPosible[] = [];
  for (const o of objetivos) {
    const enPlan = new Map(o.piezas.map((p) => [p.tid, p]));
    const deEste: TrabajoPosible[] = [];
    for (const p of o.piezas) {
      if (p.runs <= 0 || !despliega(p.via)) continue;
      const como = p.via === "fabricar" ? "fabricar" : "reaccionar";
      const clase: Clase = como === "fabricar" ? "fabricacion" : "reaccion";

      // Los materiales a los que no llega lo de aquí, para las runs ENTERAS.
      const cortos: Corto[] = [];
      for (const m of pideMateriales(p, p.runs, ctx)) {
        const aqui = aquiDe(m.tid);
        if (aqui >= m.qty) continue;
        const pm = enPlan.get(m.tid);
        const s = ctx.stock.get(m.tid);
        const em = enMarchaDe(m.tid);
        cortos.push({
          tid: m.tid,
          pide: m.qty,
          aqui,
          falta: m.qty - aqui,
          via: pm?.via ?? null,
          enOtraEstacion: s?.fuera ?? 0,
          enNave: s?.nave ?? 0,
          enMarcha: em.u,
          enMarchaFin: em.fin,
          suTrabajo: pm && pm.runs > 0 && despliega(pm.via) ? { runs: pm.runs } : null,
          deFuera: !(pm && pm.runs > 0 && despliega(pm.via)) && em.u < m.qty - aqui,
        });
      }

      // runsPosibles: el mayor número de runs (de las del plan, y con el tope de tus copias) para
      // el que llega TODO aquí. De arriba abajo: la cuenta no es lineal, se pregunta run a run.
      let runsPosibles = 0;
      if (cortos.length === 0) runsPosibles = p.runs;
      else
        for (let r = p.runs - 1; r >= 1; r--)
          if (pideMateriales(p, r, ctx).every((m) => aquiDe(m.tid) >= m.qty)) {
            runsPosibles = r;
            break;
          }
      runsPosibles = Math.min(runsPosibles, topeCopia(ctx.owned, p.receta));

      const nadiePuede = p.trabajoSeg == null;
      // Un plano que no tienes no se puede lanzar: va fuera de los grupos, se cuente lo que se cuente.
      const grupo: Grupo = p.estimado
        ? "sinPlano"
        : nadiePuede
          ? "nadie"
          : runsPosibles >= 1
            ? "ya"
            : cortos.length === 1
              ? "uno"
              : "varios";

      // Quién puede lanzarlo ya: con las skills (`quienPuede`) y con una ranura libre de su clase.
      const rec = recetaTrabajo(p.tid, como, runsPosibles >= 1 ? runsPosibles : p.runs, ctx);
      const aptos = rec ? quienPuede(rec, personajes) : [];
      const quienYa = aptos
        .filter((a) => libres(a.personaje.character_id, clase) > 0)
        .map((a) => ({ charId: a.personaje.character_id, seg: a.seg }));
      let primeroQueLibera: TrabajoPosible["primeroQueLibera"] = null;
      if (quienYa.length === 0)
        for (const a of aptos) {
          const c = a.personaje;
          const total = clase === "fabricacion" ? ranurasDe(c) : ranurasReaccion(c);
          const cuando = libreDesde(total, c.character_id, clase, vivos, ahora)[0];
          if (cuando != null && (primeroQueLibera == null || cuando < primeroQueLibera.cuando))
            primeroQueLibera = { charId: c.character_id, cuando };
        }

      deEste.push({
        tid: p.tid,
        objetivo: o.order.id ?? null,
        como,
        clase,
        profundidad: p.profundidad,
        runs: p.runs,
        runsPosibles,
        grupo,
        nadiePuede,
        cortos,
        donde: null,
        quienYa,
        seg: aptos[0]?.seg ?? null,
        receta: p.receta,
        primeroQueLibera,
      });
    }
    // Dónde está lo que falta, en el grupo «uno». Va después: «sale de otro trabajo del plan» dice
    // si ESE se puede lanzar ya, y para eso tienen que estar todos contados.
    // Lo que sigue a «traer»: en marcha, otro trabajo, comprar, sin decidir u otra vía.
    const pista = (c: Corto): DondeResto => {
      if (c.enMarcha > 0) return { tipo: "enMarcha", unidades: c.enMarcha, fin: c.enMarchaFin };
      if (c.suTrabajo)
        return { tipo: "trabajo", tid: c.tid, runs: c.suTrabajo.runs, sePuedeYa: deEste.some((x) => x.tid === c.tid && x.grupo === "ya") };
      if (c.via === "comprar") return { tipo: "comprar" };
      if (c.via == null || c.via === SIN) return { tipo: "sin" };
      return { tipo: "via", via: c.via };
    };
    for (const t of deEste) {
      if (t.grupo !== "uno") continue;
      const c = t.cortos[0];
      if (c.enOtraEstacion + c.enNave > 0) {
        const llega = c.aqui + c.enOtraEstacion + c.enNave >= c.pide;
        t.donde = { tipo: "traer", enOtraEstacion: c.enOtraEstacion, enNave: c.enNave, llega, resto: llega ? null : pista(c) };
      } else t.donde = pista(c);
    }
    trabajos.push(...deEste);
  }
  const cuenta: Record<Grupo, number> = { ya: 0, uno: 0, varios: 0, nadie: 0, sinPlano: 0 };
  for (const t of trabajos) cuenta[t.grupo]++;
  return { trabajos, cuenta };
}
