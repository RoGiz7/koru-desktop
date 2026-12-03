// Fabricación — la CUENTA de reaccionar, fuera de la pantalla (fase 0 de Fabricación).
//
// Puro: sin React, sin invoke, sin Date.now(), sin tr(). Movido de `industry.tsx` (BomPanel)
// cortando y pegando; lo comprueba `scripts/verificar_fabricacion.mjs` contra el código de
// `aeb3fb3` y contra los casos del juego (Carbon Polymers ×100 en una Tatara de seguridad nula).
//
// ⚠️ DOS COSAS QUE NO SON COMO EN FABRICAR, y no se han juntado a propósito:
//   · La cantidad de reacción es `ceil` SIN el mínimo de 1 por run que sí tiene `matQty`. Con
//     base 1 y más de ~38 runs saldría menos de una unidad por run. Sin contrastar con el juego.
//   · Sin `bp_tree` cargado (grupo nulo), los bonos de reacción aplican TODOS los rigs de reacción,
//     de cualquier familia; fabricar, con la categoría nula, no aplica ninguno. Comportamiento de
//     hoy, probado como tal.

import {
  secBand,
  taxFor,
  CCS_SURCHARGE,
  REACTIONS_SKILL,
  type BpAct,
  type BpIndustry,
  type BpTree,
  type Facility,
  type IndustryRigs,
  type TaxAct,
} from "./fabCuenta.ts";

/** Bonos de reacción de una ficha para el producto de un grupo. */
export type BonosReaccion = {
  mat: number;
  time: number;
  strTime: number;
  rigs: { id: number; name: string; mat: number; time: number }[];
  strKnown: boolean;
};

/** F-REACCIONES — bonos de reacción de la ficha para EL PRODUCTO que sale de la fórmula.
 *
 *  Reaccionar tiene MUCHAS menos palancas que fabricar, y esto no es una simplificación nuestra:
 *  el SDE dice que **ninguna estructura y ningún rig dan bono de COSTE de reacción**. La única
 *  bonificación de estructura que existe es el −25 % de TIEMPO de la Tatara; el Athanor no da
 *  nada. Por eso aquí solo salen material y tiempo.
 *
 *  Ojo con dos trampas verificadas contra el juego (fixture Carbon Polymers ×100 en su Tatara):
 *   · Los bonos de reacción viven en `react`, NO en mat/time/cost (que son los de fabricación).
 *   · Su multiplicador de seguridad es null ×1.1 (fabricación es ×2.1). Usar el otro DUPLICA
 *     el bono: −24 × 1,1 = −26,4 % es lo que enseña el juego; con 2,1 saldría −50,4 %.
 *  A qué familia (Composite / Hybrid / Biochemical) aplica cada rig lo decide el mismo `aff` de
 *  Hoboleaks que ya usamos en fabricación, por el GRUPO del producto — comprobado: las salidas
 *  de las 120 reacciones caen todas en alguno de los 6 grupos mapeados, sin huérfanas.
 *
 *  `sec` = seguridad del sistema de la ficha (null = sistema sin cargar → banda alta, ×1). */
export function makeReactBonosFor(
  st: Facility | null,
  ir: IndustryRigs | null,
  sec: number | null,
  es: boolean,
): ((grp: number | null) => BonosReaccion) | null {
  if (!st || !st.has_reactor || !ir) return null;
  const sd = st.type_id != null ? ir.structures[String(st.type_id)] : null;
  const band = sec != null ? secBand(sec) : "hi";
  return (grp: number | null) => {
    let mat = 1;
    let time = 1;
    const aplican: { id: number; name: string; mat: number; time: number }[] = [];
    for (const id of st.rigs) {
      const r = ir.rigs[String(id)];
      if (!r?.react) continue; // no es rig de reacción: no pinta nada aquí
      if (grp != null && r.aff && !r.aff.g.includes(grp)) continue; // otra familia
      const secF = r.sec[band] ?? 1;
      const m = (r.react.mat ?? 0) * secF;
      const t = (r.react.time ?? 0) * secF;
      mat *= 1 + m / 100;
      time *= 1 + t / 100;
      aplican.push({ id, name: es ? r.n.es : r.n.en, mat: m, time: t });
    }
    // Estructura: SOLO tiempo, y solo la Tatara. `null` = sin bono → factor 1, no cero.
    const strTime = sd?.react?.time ?? 1;
    return { mat, time: time * strTime, strTime, rigs: aplican, strKnown: sd != null };
  };
}

/** Familia de la reacción (Composite / Hybrid / Biochemical) DEDUCIDA del dato, no de una lista
 *  escrita a mano: se busca qué rig de reacción declara cubrir el grupo del producto, y su
 *  `scopes` dice la familia. Así, si Fenris añade un grupo nuevo, lo hereda al regenerar. */
export function familiaReaccion(
  ract: BpAct | undefined,
  ir: IndustryRigs | null,
  tree: BpTree | null,
  bpId: number,
): "comp" | "hyb" | "bio" | null {
  if (!ract || !ir) return null;
  const grp = tree?.bp[String(bpId)]?.[1] ?? null;
  if (grp == null) return null;
  for (const r of Object.values(ir.rigs)) {
    if (!r.react || !r.aff || !r.aff.g.includes(grp)) continue;
    // El L-Set lleva las tres familias: no sirve para decidir, se salta.
    if (r.scopes.length !== 1) continue;
    if (r.scopes[0] === "ReactionComp") return "comp";
    if (r.scopes[0] === "ReactionHyb") return "hyb";
    if (r.scopes[0] === "ReactionBio") return "bio";
  }
  return null;
}

/** Producto → fórmula que lo hace. Sin ambigüedad desde que el extractor descarta los planos sin
 *  publicar (el «Test Reaction Blueprint» producía el mismo Tungsten Carbide con datos falsos).
 *  (El de `pedidos.tsx` mira solo la primera salida; este, todas. Hoy ninguna reacción tiene dos,
 *  así que dan lo mismo, pero no son la misma cuenta y no se han juntado.) */
export function formulaPorProducto(ind: BpIndustry | null): Map<number, string> {
  const m = new Map<number, string>();
  for (const [k, v] of Object.entries(ind ?? {})) {
    if (v.np) continue; // sin publicar: no existe en el juego, no puede ser una rama del árbol
    for (const o of v.r?.out ?? []) m.set(o[0], k);
  }
  return m;
}

/** Una fila del árbol de materiales de reaccionar. */
export type FilaReaccion = {
  key: string;
  tid: number;
  base: number;
  need: number;
  have: number;
  miss: number;
  price: number | undefined;
  depth: number;
  /** Fórmula que lo produce, si es a su vez una reacción (35 de las 119 encadenan). */
  sub: string | null;
  /** Cuántas veces habría que correr esa sub-reacción para cubrir lo que falta. */
  subRuns: number;
};

/** Materiales de la reacción, que son el 90 % de lo que uno viene a mirar aquí.
 *
 *  Cantidad = base × runs × factor de los rigs, y **redondeando hacia ARRIBA**: verificado
 *  contra el juego (5 × 100 × 0,9736 = 486,8 → el juego pide **487**, no 486). Sin ME/TE: en
 *  reacciones no existen, así que el único descuento posible es el del rig de la refinería.
 *  El «te falta» se cruza con el stock EN la instalación si se conoce, igual que en fabricación.
 *  Lo que se baja de nivel depende de lo que FALTA (del stock), no de lo que se necesita. */
export function arbolReaccion(a: {
  ract: BpAct | undefined;
  ind: BpIndustry | null;
  tree: BpTree | null;
  reactBonos: ((grp: number | null) => BonosReaccion) | null;
  runs: number;
  stockUsed: Map<number, number> | null;
  prices: Map<number, number>;
  reactByProduct: Map<number, string>;
  openReact: Set<string>;
  bpId: number;
}): FilaReaccion[] | null {
  const { ract, ind, tree, reactBonos, runs, stockUsed, prices, reactByProduct, openReact } = a;
  if (!ract) return null;
  const out: FilaReaccion[] = [];
  // Cada nivel se juzga con la familia de SU producto: el rig de compuestas no abarata una
  // bioquímica. Mismo criterio que el walk() por nodo de F1d en fabricación.
  const walk = (formula: string, mult: number, depth: number, path: string) => {
    const r = ind?.[formula]?.r;
    if (!r || depth > 4) return; // 4 niveles sobran: la cadena más larga del juego tiene 3
    const grp = tree?.bp[formula]?.[1] ?? null;
    const f = reactBonos ? reactBonos(grp).mat : 1;
    for (const [tid, base] of r.in) {
      const need = Math.ceil(base * mult * f);
      const have = stockUsed?.get(tid) ?? 0;
      const miss = Math.max(0, need - have);
      const sub = reactByProduct.get(tid) ?? null;
      const perRun = sub ? (ind?.[sub]?.r?.out?.[0]?.[1] ?? 1) : 1;
      const key = `${path}/${tid}`;
      out.push({
        key,
        tid,
        base,
        need,
        have,
        miss,
        price: prices.get(tid),
        depth,
        sub,
        subRuns: sub && miss > 0 ? Math.ceil(miss / perRun) : 0,
      });
      // Solo se baja por lo que TÚ has desplegado: lo desplegado se reacciona, lo demás se compra.
      if (sub && openReact.has(key) && miss > 0) {
        walk(sub, Math.ceil(miss / perRun), depth + 1, key);
      }
    }
  };
  walk(String(a.bpId), runs, 0, "r");
  return out;
}

/** Lo que hay que CONSEGUIR de fuera: solo las HOJAS. Un nodo desplegado lo reaccionas tú, así
 *  que sale de la lista y entran sus materiales — contar los dos sería duplicar. Mismo criterio
 *  que la lista de la compra de fabricación. */
export function hojasReaccion(reactRows: FilaReaccion[] | null, openReact: Set<string>): FilaReaccion[] {
  return (reactRows ?? []).filter((r) => !(r.sub && openReact.has(r.key)));
}

/** La lista de la compra de reaccionar: tipos, ISK a mercado y m³ de las hojas que faltan. */
export function compraReaccion(
  reactRows: FilaReaccion[] | null,
  reactLeaves: FilaReaccion[],
  vols: Map<number, number>,
) {
  if (!reactRows) return null;
  let isk = 0;
  let m3 = 0;
  let types = 0;
  let sinPrecio = 0;
  for (const r of reactLeaves) {
    if (r.miss <= 0) continue;
    types++;
    if (r.price == null) sinPrecio++;
    else isk += r.miss * r.price;
    const v = vols.get(r.tid);
    if (v != null) m3 += r.miss * v;
  }
  return { types, isk, m3, sinPrecio };
}

/** Coste del job de reacción. Fórmula VERIFICADA AL ISK contra el juego (Carbon Polymers ×100 en
 *  una Tatara en seguridad nula): total 1.053.491 exacto.
 *
 *      bruto = VEO × índice(reaction)          ← SIN bonos: no existen para reaccionar
 *      + impuesto de centro (% DEL VEO)
 *      + recargo CCS 4 % (DEL VEO)
 *
 *  Los impuestos van sobre el VEO, no sobre el bruto (1 % del bruto habrían sido 6.502 ISK, y el
 *  juego cobró 80.667). Es la misma forma que fabricación; la rara es la invención, que mete la
 *  capa CTB del 2 %. El VEO usa las cantidades BASE × `adjusted_price`, como siempre.
 *  Sin familia conocida (`reactFam` nulo) el impuesto es el GENERAL de la ficha. */
export function costeReaccion(
  ract: BpAct | undefined,
  adj: Map<number, number>,
  runs: number,
  idx: Record<string, number> | null,
  st: Facility | null,
  reactFam: "comp" | "hyb" | "bio" | null,
) {
  if (!ract) return null;
  let veo = 0;
  let faltan = 0;
  for (const [tid, base] of ract.in) {
    const p = adj.get(tid);
    if (p == null) faltan++;
    veo += base * runs * (p ?? 0);
  }
  // La clave la pone ESI tal cual en `activity`. Hoy es `reaction`; aceptamos también el plural
  // por si cambia de nombre en algún compatibility date, antes que enseñar un 0 sin explicación.
  const index = st?.has_reactor ? (idx?.reaction ?? idx?.reactions ?? null) : null;
  if (index == null) return { veo, faltan, index: null as number | null };
  const bruto = veo * index; // sin bonificación: ninguna estructura ni rig abarata la reacción
  const taxPct = !st ? null : reactFam ? taxFor(st, `reaction_${reactFam}` as TaxAct) : st.tax;
  const tax = veo * ((taxPct ?? 0) / 100);
  const ccs = veo * CCS_SURCHARGE;
  return { veo, faltan, index, bruto, tax, ccs, taxPct, total: bruto + tax + ccs };
}

/** Factor de la skill Reactions: −4 % de tiempo por nivel. Verificado contra el fixture de la
 *  Tatara (nivel V = el «−20,0 %» del juego). Ojo, Advanced Industry NO entra aquí: eso es
 *  fabricación e invención. */
export function factorReactions(lvl: number): number {
  return 1 - 0.04 * lvl;
}

/** ⏱ Duración de un trabajo de reacción, en segundos SIN redondear (la pantalla redondea al
 *  pintar). Los tres factores están VERIFICADOS contra el fixture de la Tatara:
 *  10.800 s/run × 100 × 0,80 (Reactions V) × 0,736 (rig) × 0,75 (Tatara) = 5D 12:28:48.
 *  El nivel es el del MEJOR de tus personajes que además pueda lanzar el job: sin las skills
 *  requeridas el juego no le deja, así que su velocidad no es una opción real. Sin personajes
 *  (o sin ninguno apto), nivel 0. Antes esta cuenta se hacía DENTRO del JSX. */
export function duracionReaccion(
  ract: BpAct,
  runs: number,
  buildChars: { levels: Record<number, number> }[] | null,
  reactBon: { time: number },
): { s: number; lvl: number } {
  const aptos = (buildChars ?? []).filter((c) =>
    (ract.sk ?? []).every(([s, l]) => (c.levels[s] ?? 0) >= l),
  );
  const lvl = Math.max(0, ...aptos.map((c) => c.levels[REACTIONS_SKILL] ?? 0));
  const s = ract.t * runs * factorReactions(lvl) * reactBon.time;
  return { s, lvl };
}
