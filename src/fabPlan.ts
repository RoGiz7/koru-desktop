// Fabricación — el MOTOR del plan nuevo (fase 1). Puro: sin React, sin invoke, sin Date.now(), sin
// tr(). Responde «quiero un Nyx: ¿qué tengo, qué me falta y de dónde sale cada cosa?».
//
// Es un motor NUEVO, al lado del de hoy (`pedidosPlan.ts`, que sigue sirviendo al Plan de
// producción y no se toca). Las cuentas de cada paso son las mismas, importadas, no copiadas:
// `matFactor`/`matQty`/`skillFactor` de fabricar, `duracionReaccion` de reaccionar. Lo que cambia es
// el RECORRIDO, y por tres fallos de fondo del de hoy:
//   1. Las vías eran etiquetas: elegir «Reaccionar» no metía sus materiales en la cuenta. Aquí una
//      pieza con vía `fabricar` o `reaccionar` DESPLIEGA sus materiales; cualquier otra, no.
//   2. Debajo de una pieza sin plano tuyo no se miraba nada. Aquí queda «sin decidir», y además se
//      cuenta lo que pediría hacerla (`siLaHicieras`), sin meterlo en el plan.
//   3. El stock contaba lo montado y no distinguía la bodega. Aquí llega ya repartido
//      (`repartirStock`) y solo cuentan `aqui`, `nave` y `fuera`, en ese orden.
//
// ⚠️ LA DIFERENCIA DE FONDO CON EL DE HOY (R3): la demanda se AGREGA por tipo. Dentro de un objetivo
//   cada tipo es UNA pieza, que se procesa una sola vez, cuando ya se han procesado todos los que
//   la piden. El de hoy baja rama a rama y redondea las runs de cada rama por separado: una pieza
//   que sale de 3 en 3 y cuelga de dos padres que piden 1 cada uno salía en 2 runs, y son 1.
//
// Reglas, con el número del brief de la fase 1 (documentacion/, no sube): R1 objetivos en orden ·
// R2 vía · R3 demanda agregada · R4 con qué se cubre · R5 fabricar · R6 reaccionar · R7 lo demás
// no despliega · R8 «si la hicieras» · R9 el trabajo · R10 «como mínimo» · R11 etapa · R12 estado ·
// R13 ciclos · R14 todos juntos. R15 (lo mismo que hoy con las vías sin tocar) es la prueba:
// `scripts/verificar_fab_plan.mjs`.

import { matFactor, matQty, skillFactor } from "./fabCuenta.ts";
import type { BpAct, BpIndustry, BpTree, Bonos } from "./fabCuenta.ts";
import { duracionReaccion } from "./fabReaccion.ts";
import type { BonosReaccion } from "./fabReaccion.ts";
import { ACTIVE, sortOrders } from "./pedidosPlan.ts";
import type { OwnedBp, ProductionOrder, WipEntry } from "./pedidosPlan.ts";
import type { StockRepartido } from "./fabStock.ts";

/** La vía de una pieza. `sin` = sin decidir: se puede fabricar o reaccionar pero el plano o la
 *  fórmula no son tuyos, y nadie ha elegido. Cualquier otra cadena guardada (`traer`…) se respeta
 *  tal cual y no despliega. */
export type Via = "fabricar" | "reaccionar" | "comprar" | "minar" | "pi" | "lp" | "sin" | (string & {});
export const SIN = "sin";

export type Etapa = "casco" | "componente" | "intermedia" | "reaccion" | "materia";
export type Familia = "minerales" | "luna" | "hielo" | "gas" | "planetologia" | "otros";
export type Estado = "cubierto" | "esperando" | "falta" | "sin";

/** Familias de materia prima por grupo de MERCADO. Son los MISMOS grupos que usa
 *  `pedidosObtencion.tsx` (GRUPOS_MINAR y GRUPOS_PI), repartidos por familia: aquel fichero no se
 *  toca en esta fase y no los exporta, así que se escriben aquí y `verificar_fab_plan.mjs` exige que
 *  la unión sea idéntica a la de allí. Si uno cambia y el otro no, la prueba cae. */
export const GRUPOS_FAMILIA: Record<Exclude<Familia, "otros">, number[]> = {
  minerales: [1857], // Minerals
  luna: [501], // Raw Moon Materials
  hielo: [1033], // Ice Products
  gas: [1032, 1859, 983], // Gas Clouds Materials · Fullerenes · Booster Gas Clouds
  planetologia: [1333, 1334, 1335, 1336, 1337], // P0…P4
};

export function familiaDe(grupoMercado: number | null): Familia {
  if (grupoMercado != null)
    for (const [f, gs] of Object.entries(GRUPOS_FAMILIA)) if (gs.includes(grupoMercado)) return f as Familia;
  return "otros";
}

/** R2 · Las vías que se pueden elegir para un tipo: `fabricar` solo con plano publicado,
 *  `reaccionar` solo con fórmula; las otras cuatro, siempre. Para el selector de la tesela. */
export function viasValidas(
  tid: number,
  bpByProduct: Map<number, string>,
  reactByProduct: Map<number, string>,
): Via[] {
  const v: Via[] = [];
  if (bpByProduct.has(tid)) v.push("fabricar");
  if (reactByProduct.has(tid)) v.push("reaccionar");
  v.push("comprar", "minar", "pi", "lp");
  return v;
}

/** R2 · La vía de un tipo cuando nadie ha elegido: `fabricar` si el plano es tuyo · `reaccionar`
 *  si la fórmula es tuya · `sin` (sin decidir) si se puede hacer pero no es tuyo · `comprar` si no
 *  tiene receta. (El casco va aparte: se fabrica siempre.) La usa también el selector de la tesela,
 *  para decir qué es «Por defecto». */
export function viaPorDefecto(
  t: number,
  bpByProduct: Map<number, string>,
  reactByProduct: Map<number, string>,
  owned: Map<number, OwnedBp>,
): Via {
  const bp = bpByProduct.get(t);
  const fo = reactByProduct.get(t);
  if (bp != null && owned.has(Number(bp))) return "fabricar";
  if (fo != null && owned.has(Number(fo))) return "reaccionar";
  if (bp != null || fo != null) return SIN;
  return "comprar";
}

/** Lo que hace falta para saber cuánto dura un trabajo: la actividad, cuántas runs, el TE del plano
 *  (0 en reacciones) y el factor de tiempo de la ficha (`timeFor` al fabricar, `reactBonosFor().time`
 *  al reaccionar; 1 sin ficha). Lo arma `recetaTrabajo`. */
export type RecetaTrabajo = {
  como: "fabricar" | "reaccionar";
  act: BpAct;
  runs: number;
  te: number;
  factorTiempo: number;
};

/** La receta de trabajo de un tipo por una vía, con las MISMAS piezas que usa el motor (el plano o la
 *  fórmula publicados, su categoría y grupo de `bp_tree`, el TE de tu plano). Vale para la vía que
 *  la pieza usa y para la que no (la de `siLaHicieras`). null si esa vía no tiene receta. */
export function recetaTrabajo(
  tid: number,
  como: "fabricar" | "reaccionar",
  runs: number,
  ctx: Pick<FabPlanInput, "ind" | "tree" | "bpByProduct" | "reactByProduct" | "owned" | "timeFor" | "reactBonosFor">,
): RecetaTrabajo | null {
  const id = (como === "fabricar" ? ctx.bpByProduct : ctx.reactByProduct).get(tid);
  if (id == null) return null;
  const act = como === "fabricar" ? ctx.ind[id]?.m : ctx.ind[id]?.r;
  if (!act) return null;
  const [cat, grp] = ctx.tree?.bp[String(id)] ?? [null, null];
  if (como === "fabricar")
    return { como, act, runs, te: ctx.owned.get(Number(id))?.te ?? 0, factorTiempo: ctx.timeFor(cat, grp) };
  return { como, act, runs, te: 0, factorTiempo: ctx.reactBonosFor ? ctx.reactBonosFor(grp).time : 1 };
}

/** R9, personaje a personaje: quién puede lanzar ese trabajo (cumple TODAS las skills de la receta),
 *  del más rápido al más lento, con lo que tardaría cada uno. El primero es el que usa el motor: su
 *  duración es la de `trabajoSeg`, BIT A BIT (misma cuenta y en el mismo orden; la prueba lo exige).
 *  Vacío = nadie puede. A igual duración, en el orden en que llegan. */
export function quienPuede<C extends { levels: Record<number, number> }>(
  r: RecetaTrabajo,
  personajes: C[],
): { personaje: C; seg: number }[] {
  const req = r.act.sk ?? [];
  const out: { personaje: C; seg: number }[] = [];
  for (const c of personajes) {
    if (!req.every(([s, l]) => (c.levels[s] ?? 0) >= l)) continue;
    const seg =
      r.como === "fabricar"
        ? r.act.t * r.runs * (1 - r.te / 100) * skillFactor(c) * r.factorTiempo
        : duracionReaccion(r.act, r.runs, [c], { time: r.factorTiempo }).s;
    out.push({ personaje: c, seg });
  }
  return out.sort((a, b) => a.seg - b.seg);
}

export type FabPlanInput = {
  /** Los pedidos de hoy (`production_order`). Entran los activos, en el orden de `sortOrders`. */
  orders: ProductionOrder[];
  ind: BpIndustry;
  tree: BpTree | null;
  /** producto → plano publicado (`planoPorProducto`). */
  bpByProduct: Map<number, string>;
  /** producto → fórmula publicada (`formulaPorProducto`). */
  reactByProduct: Map<number, string>;
  /** typeID del PLANO o de la FÓRMULA → tu mejor copia (igual que hoy en Pedidos). */
  owned: Map<number, OwnedBp>;
  /** Las vías guardadas (`production_sourcing`): tipo → vía. */
  vias: Map<number, string>;
  /** El stock repartido (`repartirStock`). */
  stock: Map<number, StockRepartido>;
  /** Los trabajos en marcha por producto, con su dueño (`WipEntry` de hoy). */
  wip: Map<number, WipEntry[]>;
  /** Bonos de la ficha de FABRICAR por producto (`makeBonosFor`); null = sin ficha: solo ME. */
  bonosFor: ((cat: number | null, grp: number | null) => Bonos) | null;
  /** Factor de tiempo de la ficha de fabricar (`makeTimeFor`). */
  timeFor: (cat: number | null, grp: number | null) => number;
  /** Bonos de la ficha de REACCIONAR por grupo (`makeReactBonosFor`); null = sin reactor. */
  reactBonosFor: ((grp: number | null) => BonosReaccion) | null;
  /** Tus personajes con sus skills. */
  chars: { levels: Record<number, number> }[];
  /** Grupo de MERCADO de un tipo (para la familia de la materia prima). */
  groupOf: (tid: number) => number | null;
  /** «Ahora» en ms: los trabajos en marcha acaban cuando dice ESI. Por parámetro, no `Date.now()`. */
  ahora: number;
};

/** Un trozo de trabajo en marcha que esta pieza toma. */
export type ParteEnMarcha = { units: number; fin: number; entregado: boolean; jobId?: number };

/** Una pieza del plan: UN tipo dentro de UN objetivo. */
export type Pieza = {
  tid: number;
  via: Via;
  /** ¿La vía la eligió el piloto (guardada y válida)? Si no, es la de por defecto. */
  viaElegida: boolean;
  /** Fabricar sin plano tuyo: las cifras salen a ME 0 / TE 0. */
  estimado: boolean;
  /** ¿El plano o la fórmula con que se hace es tuyo? (null si no se fabrica ni se reacciona). */
  tuyo: boolean | null;
  /** Plano o fórmula con que se hace (null si no despliega). */
  receta: number | null;
  me: number;
  te: number;
  etapa: Etapa;
  familia: Familia;
  estado: Estado;
  /** Mayor profundidad a la que aparece en el árbol que despliegan las vías (casco = 0). */
  profundidad: number;
  necesita: number;
  aqui: number;
  nave: number;
  fuera: number;
  enMarcha: number;
  falta: number;
  runs: number;
  /** Unidades que salen de las runs (runs × salida por run). */
  unidades: number;
  /** Lo que sobra de la última run y vuelve al stock `aqui` para el objetivo siguiente. */
  sobra: number;
  /** Segundos del trabajo de esta pieza. null = nadie puede lanzarlo (ver `pideSkills`). */
  trabajoSeg: number | null;
  /** Si nadie puede lanzarlo: las skills [id, nivel] que pide el plano o la fórmula. */
  pideSkills: [number, number][] | null;
  /** «Como mínimo»: segundos desde ahora hasta que esta pieza está hecha (R10). */
  acabaSeg: number;
  /** Copia sin runs suficientes: se despliega igual y se marca. */
  shortRuns: { need: number; have: number } | null;
  /** Reaccionar sin ficha de reactor: factor 1, marcado. */
  sinReactor: boolean;
  /** R13: aparece como antecesor de sí mismo. Lo que pide el ciclo no se despliega: va a «falta». */
  ciclo: boolean;
  /** Stock de este tipo que NO cuenta, para poder decirlo. */
  noCuenta: { montado: number; ensambladas: number; recuperacion: number };
  partesEnMarcha: ParteEnMarcha[];
  /** Lo que pide a cada material (solo si despliega y le falta algo). */
  materiales: { tid: number; qty: number }[];
  /** Quién la pide, y cuánto. */
  pedidaPor: { tid: number; qty: number }[];
};

/** R8 · Lo que pediría hacer una pieza que podría desplegar y no despliega: las sin decidir y,
 *  desde la fase 2, también las que tienen plano o fórmula y otra vía (comprar, minar…), siempre
 *  que les falte algo. No cambia el plan. Un solo nivel. */
export type SiLaHicieras = {
  como: "fabricar" | "reaccionar";
  /** ¿El plano o la fórmula es tuyo? Si no, fabricar va a ME 0 («estimado»). */
  tuyo: boolean;
  /** El ME con que se cuenta: el de tu plano, o 0. En reacciones, 0 (las fórmulas no tienen ME). */
  me: number;
  runs: number;
  /** Para cuántas de esas runs te llega con lo que tienes libre (el mínimo, material a material). */
  runsConLoQueTienes: number;
  materiales: { tid: number; pide: number; libre: number; faltaria: number }[];
};

export type ObjetivoPlan = {
  order: ProductionOrder;
  /** En el orden en que se procesan: por profundidad y, dentro, por typeID. */
  piezas: Pieza[];
  /** R10: lo que tarda el casco, como mínimo (segundos desde ahora). */
  comoMinimoSeg: number;
  /** Trabajos que nadie puede lanzar (cuentan 0 en «como mínimo», y se dice). */
  sinLanzar: number;
  /** R8, por tipo, de las piezas sin decidir a las que les falta algo. */
  siLaHicieras: Map<number, SiLaHicieras>;
  /** El catálogo no sabe fabricar el producto: no hay plano publicado. */
  noRecipe: boolean;
};

/** R14: la suma por tipo de todos los objetivos. */
export type PiezaTotal = {
  tid: number;
  necesita: number;
  aqui: number;
  nave: number;
  fuera: number;
  enMarcha: number;
  falta: number;
  runs: number;
  trabajoSeg: number;
  /** Algún objetivo tiene esta pieza con runs y nadie que pueda lanzarla. */
  sinLanzar: boolean;
  objetivos: number;
};

export type FabPlanResult = {
  objetivos: ObjetivoPlan[];
  total: Map<number, PiezaTotal>;
  /** Stock FÍSICO que cuenta (aquí + nave + fuera) y que el plan entero no ha gastado, por tipo.
   *  Sin sobrantes de trabajos por lanzar ni trabajos en marcha. */
  libre: Map<number, number>;
};

const despliega = (via: Via) => via === "fabricar" || via === "reaccionar";

export function fabPlan(inp: FabPlanInput): FabPlanResult {
  const { ind, tree, bpByProduct, reactByProduct, owned } = inp;

  // ---- Los montones que se van GASTANDO objetivo a objetivo (R1). Solo los que cuentan.
  const aqui = new Map<number, number>();
  const nave = new Map<number, number>();
  const fuera = new Map<number, number>();
  for (const [t, s] of inp.stock) {
    aqui.set(t, s.aqui);
    nave.set(t, s.nave);
    fuera.set(t, s.fuera);
  }
  // Cuánto de `aqui` es SOBRANTE devuelto por R5 (de trabajos que aún no existen). Cubre al
  // objetivo siguiente como hoy (P9), pero no es stock físico: «libre» (R8) lo descuenta.
  const sobrante = new Map<number, number>();
  const sacar = (pool: Map<number, number>, t: number, q: number) => {
    const h = Math.max(0, Math.min(pool.get(t) ?? 0, q));
    if (h > 0) pool.set(t, (pool.get(t) ?? 0) - h);
    return h;
  };

  // Runs de copia que se gastan entre objetivos (P4 de hoy).
  const runsLeft = new Map<number, number>();
  for (const [bp, o] of owned) runsLeft.set(bp, o.bpo ? Infinity : o.runs);

  // Trabajos en marcha: copia mutable, lo que antes acaba primero. Uno asignado a un pedido que ya
  // no está activo (o a «ninguno», 0) no cuenta para nadie — igual que hoy.
  const activos = inp.orders.filter((o) => ACTIVE.includes(o.status));
  const activosIds = new Set(activos.filter((o) => o.id != null).map((o) => o.id as number));
  const wip = new Map<number, WipEntry[]>();
  for (const [tid, l] of inp.wip)
    wip.set(
      tid,
      l
        .filter((x) => x.owner == null || activosIds.has(x.owner))
        .sort((a, b) => a.fin - b.fin)
        .map((x) => ({ ...x })),
    );
  const tomarWip = (tid: number, qty: number, orderId: number | null, soloMios: boolean) => {
    let w = 0;
    const partes: ParteEnMarcha[] = [];
    const lista = wip.get(tid) ?? [];
    const cuales = soloMios
      ? lista.filter((x) => orderId != null && x.owner === orderId)
      : lista.filter((x) => x.owner == null);
    for (const x of cuales) {
      if (w >= qty) break;
      const t = Math.min(x.units, qty - w);
      if (t <= 0) continue;
      x.units -= t;
      w += t;
      partes.push({ units: t, fin: x.fin, entregado: !!x.entregado, jobId: x.jobId });
    }
    return { w, partes };
  };

  // R1 · Un pedido LISTO aparta su producto (menos lo que aún viene de un trabajo asignado a él);
  // uno ENTREGADO no aparta nada. Como hoy (P7), con `nave` entre aquí y fuera.
  for (const o of inp.orders) {
    if (o.status !== "ready" || o.id == null) continue;
    let enJobs = 0;
    for (const x of inp.wip.get(o.product_type_id) ?? []) if (x.owner === o.id) enJobs += x.units;
    let r = o.qty - enJobs;
    if (r > 0) r -= sacar(aqui, o.product_type_id, r);
    if (r > 0) r -= sacar(nave, o.product_type_id, r);
    if (r > 0) sacar(fuera, o.product_type_id, r);
  }

  // ---- R2 · La vía de cada tipo.
  const viaDe = (t: number, esCasco: boolean): { via: Via; elegida: boolean } => {
    const bp = bpByProduct.get(t);
    const fo = reactByProduct.get(t);
    // El casco se fabrica siempre: con tu plano o, si no, estimado a ME 0 (como hoy).
    if (esCasco && bp != null) return { via: "fabricar", elegida: false };
    const g = inp.vias.get(t);
    if (g != null && g !== "" && !(g === "fabricar" && bp == null) && !(g === "reaccionar" && fo == null))
      return { via: g, elegida: true };
    return { via: viaPorDefecto(t, bpByProduct, reactByProduct, owned), elegida: false };
  };
  /** La actividad con que se hace un tipo por esa vía, y cuántas unidades salen por run. */
  const actividad = (t: number, via: Via): { act: BpAct; receta: number; out: number } | null => {
    if (via === "fabricar") {
      const bp = bpByProduct.get(t);
      const act = bp != null ? ind[bp]?.m : undefined;
      if (!act || bp == null) return null;
      return { act, receta: Number(bp), out: act.out?.[0]?.[1] ?? 1 };
    }
    if (via === "reaccionar") {
      const fo = reactByProduct.get(t);
      const act = fo != null ? ind[fo]?.r : undefined;
      if (!act || fo == null) return null;
      const o = (act.out ?? []).find((x) => x[0] === t) ?? act.out?.[0];
      return { act, receta: Number(fo), out: o?.[1] ?? 1 };
    }
    return null;
  };
  const aptos = (req: [number, number][]) =>
    inp.chars.filter((c) => req.every(([s, l]) => (c.levels[s] ?? 0) >= l));

  const objetivos: ObjetivoPlan[] = [];

  for (const order of sortOrders(activos)) {
    const raiz = order.product_type_id;

    // ---- R3 / R13 · El árbol que despliegan las vías, sin cantidades: para saber en qué orden
    // procesar (un tipo, cuando ya se han procesado todos los que lo piden) y qué aristas cierran
    // un ciclo. Recorrido en profundidad con colores: una arista a un tipo que está EN el camino
    // (gris) es un ciclo — ese tipo aparece como antecesor de sí mismo — y no se sigue.
    const hijos = new Map<number, number[]>();
    const atras = new Set<string>();
    const color = new Map<number, 1 | 2>();
    const postorden: number[] = [];
    const visitar = (t: number) => {
      color.set(t, 1);
      const v = viaDe(t, t === raiz);
      const a = despliega(v.via) ? actividad(t, v.via) : null;
      const hs: number[] = [];
      for (const [m] of a?.act.in ?? []) {
        const c = color.get(m);
        if (c === 1) {
          atras.add(`${t}>${m}`);
          continue;
        }
        if (!hs.includes(m)) hs.push(m);
        if (c == null) visitar(m);
      }
      hijos.set(t, hs);
      color.set(t, 2);
      postorden.push(t);
    };
    visitar(raiz);
    // La MAYOR profundidad de cada tipo: sin las aristas de ciclo el grafo no tiene ciclos, y en el
    // orden inverso del postorden cada padre va antes que sus hijos.
    const prof = new Map<number, number>([[raiz, 0]]);
    for (let i = postorden.length - 1; i >= 0; i--) {
      const t = postorden[i];
      const p = prof.get(t) ?? 0;
      for (const h of hijos.get(t) ?? []) prof.set(h, Math.max(prof.get(h) ?? 0, p + 1));
    }
    const orden = [...postorden].sort((a, b) => (prof.get(a) ?? 0) - (prof.get(b) ?? 0) || a - b);
    const directos = new Set(hijos.get(raiz) ?? []);

    const piezas = new Map<number, Pieza>();
    const nueva = (t: number): Pieza => {
      const v = viaDe(t, t === raiz);
      const bp = bpByProduct.get(t);
      const fo = reactByProduct.get(t);
      const nc = inp.stock.get(t);
      return {
        tid: t,
        via: v.via,
        viaElegida: v.elegida,
        estimado: false,
        tuyo: null,
        receta: null,
        me: 0,
        te: 0,
        etapa:
          t === raiz
            ? "casco"
            : bp != null
              ? directos.has(t)
                ? "componente"
                : "intermedia"
              : fo != null
                ? "reaccion"
                : "materia",
        familia: familiaDe(inp.groupOf(t)),
        estado: "cubierto",
        profundidad: prof.get(t) ?? 0,
        necesita: 0,
        aqui: 0,
        nave: 0,
        fuera: 0,
        enMarcha: 0,
        falta: 0,
        runs: 0,
        unidades: 0,
        sobra: 0,
        trabajoSeg: 0,
        pideSkills: null,
        acabaSeg: 0,
        shortRuns: null,
        sinReactor: false,
        ciclo: false,
        noCuenta: { montado: nc?.montado ?? 0, ensambladas: nc?.ensambladas ?? 0, recuperacion: nc?.recuperacion ?? 0 },
        partesEnMarcha: [],
        materiales: [],
        pedidaPor: [],
      };
    };

    /** R4 · Con qué se cubre una demanda, en este orden: trabajos asignados a este pedido → aquí
     *  → nave → fuera → trabajos en marcha sin dueño → falta. Devuelve lo que falta. */
    const cubrir = (p: Pieza, q: number): number => {
      const a = tomarWip(p.tid, q, order.id, true);
      let resto = q - a.w;
      const hA = sacar(aqui, p.tid, resto);
      resto -= hA;
      const hN = sacar(nave, p.tid, resto);
      resto -= hN;
      const hF = sacar(fuera, p.tid, resto);
      resto -= hF;
      const b = tomarWip(p.tid, resto, order.id, false);
      resto -= b.w;
      p.necesita += q;
      p.aqui += hA;
      p.nave += hN;
      p.fuera += hF;
      p.enMarcha += a.w + b.w;
      p.partesEnMarcha.push(...a.partes, ...b.partes);
      p.falta += resto;
      return resto;
    };

    const dem = new Map<number, number>([[raiz, order.qty]]);
    const pedidaPor = new Map<number, { tid: number; qty: number }[]>();
    const procesadas: Pieza[] = [];

    for (const t of orden) {
      const q = dem.get(t) ?? 0;
      if (q <= 0) continue;
      const p = nueva(t);
      piezas.set(t, p);
      procesadas.push(p);
      p.pedidaPor = pedidaPor.get(t) ?? [];
      const falta = cubrir(p, q);
      const a = despliega(p.via) ? actividad(t, p.via) : null;
      if (a) {
        p.receta = a.receta;
        const ob = owned.get(a.receta);
        p.tuyo = ob != null;
      }
      if (!a || falta <= 0) continue;

      // R5 / R6 · Las runs, y lo que pide cada material.
      const runs = Math.ceil(falta / a.out);
      p.runs = runs;
      p.unidades = runs * a.out;
      const ob = owned.get(a.receta);
      const [cat, grp] = tree?.bp[String(a.receta)] ?? [null, null];
      let pide: (base: number) => number;
      if (p.via === "fabricar") {
        // Tu mejor ME; sin plano tuyo, ME 0 y marcado «estimado». Los bonos, los de la ficha de
        // fabricar para la categoría y el grupo de ESTA pieza (no los del casco).
        p.estimado = ob == null;
        p.me = ob?.me ?? 0;
        p.te = ob?.te ?? 0;
        const f = matFactor(p.me, inp.bonosFor ? inp.bonosFor(cat, grp) : null);
        pide = (base) => matQty(base, runs, f);
      } else {
        // Reaccionar: sin ME ni mínimo por run (como hoy, ver fabReaccion.ts), y con los bonos de
        // la ficha de REACCIONAR: los de fabricar no aplican a una reacción.
        p.sinReactor = inp.reactBonosFor == null;
        const fr = inp.reactBonosFor ? inp.reactBonosFor(grp).mat : 1;
        pide = (base) => Math.ceil(base * runs * fr);
      }
      // Copia sin runs suficientes: se despliega igual y se marca.
      const left = runsLeft.get(a.receta);
      if (left != null && left !== Infinity) {
        if (left < runs) p.shortRuns = { need: runs, have: left };
        runsLeft.set(a.receta, Math.max(0, left - runs));
      }
      for (const [m, base] of a.act.in ?? []) {
        const qm = pide(base);
        p.materiales.push({ tid: m, qty: qm });
        if (atras.has(`${t}>${m}`)) {
          // R13 · El ciclo: lo que pide no se despliega. Se cubre con lo que quede y el resto es
          // falta «por conseguir» de esa misma pieza (que ya se procesó: es un antecesor).
          let pm = piezas.get(m);
          if (!pm) {
            pm = nueva(m);
            piezas.set(m, pm);
            procesadas.push(pm);
          }
          pm.ciclo = true;
          pm.pedidaPor.push({ tid: t, qty: qm });
          cubrir(pm, qm);
          continue;
        }
        dem.set(m, (dem.get(m) ?? 0) + qm);
        if (!pedidaPor.has(m)) pedidaPor.set(m, []);
        pedidaPor.get(m)!.push({ tid: t, qty: qm });
      }
      // Lo que sobra de la última run vuelve al stock `aqui` para el objetivo siguiente (P9).
      p.sobra = p.unidades - falta;
      if (p.sobra > 0) {
        aqui.set(t, (aqui.get(t) ?? 0) + p.sobra);
        sobrante.set(t, (sobrante.get(t) ?? 0) + p.sobra);
      }

      // R9 · El trabajo, con el personaje APTO más rápido. Sin nadie apto: sin duración, y qué pide.
      const req = a.act.sk ?? [];
      const ap = aptos(req);
      if (ap.length === 0) {
        p.trabajoSeg = null;
        p.pideSkills = req;
      } else if (p.via === "fabricar") {
        const sf = Math.min(...ap.map(skillFactor));
        p.trabajoSeg = a.act.t * runs * (1 - p.te / 100) * sf * inp.timeFor(cat, grp);
      } else {
        const rb = inp.reactBonosFor ? inp.reactBonosFor(grp) : { time: 1 };
        p.trabajoSeg = duracionReaccion(a.act, runs, ap, rb).s;
      }
    }

    // ---- R10 · «Como mínimo», de abajo arriba: una pieza acaba cuando acaban sus materiales que
    // se fabrican, se reaccionan o están en marcha, más su propio trabajo; lo que está en marcha,
    // cuando dice ESI. Un suelo: ranuras libres para todo y lo comprado ya en el hangar. Lo que
    // nadie puede lanzar cuenta 0 (y se dice en `sinLanzar`).
    const enSeg = (fin: number, entregado: boolean) => (entregado ? 0 : Math.max(0, (fin - inp.ahora) / 1000));
    for (let i = procesadas.length - 1; i >= 0; i--) {
      const p = procesadas[i];
      const finWip = Math.max(0, ...p.partesEnMarcha.map((x) => enSeg(x.fin, x.entregado)));
      if (p.runs > 0) {
        let mats = 0;
        for (const m of p.materiales) {
          if (atras.has(`${p.tid}>${m.tid}`)) continue; // el ciclo no se espera: no se despliega
          mats = Math.max(mats, piezas.get(m.tid)?.acabaSeg ?? 0);
        }
        p.acabaSeg = Math.max(finWip, mats + (p.trabajoSeg ?? 0));
      } else p.acabaSeg = finWip;
      // R12 · Estado.
      p.estado = p.falta > 0 ? (p.via === SIN ? "sin" : "falta") : p.enMarcha > 0 ? "esperando" : "cubierto";
    }

    objetivos.push({
      order,
      piezas: procesadas,
      comoMinimoSeg: piezas.get(raiz)?.acabaSeg ?? 0,
      sinLanzar: procesadas.filter((p) => p.runs > 0 && p.trabajoSeg == null).length,
      siLaHicieras: new Map(),
      noRecipe: !bpByProduct.has(raiz),
    });
  }

  // ---- El stock LIBRE: solo stock FÍSICO. Lo que hay hoy en hangares y bodegas (aquí + nave +
  // fuera) menos lo que el plan entero gasta de ahí. No cuentan los sobrantes de trabajos que aún
  // no se han lanzado ni las unidades de trabajos en marcha que el plan no usa: nada de eso existe
  // todavía (decisión de RoGiz7, 04-12; el caso fijo lo pide: Pressurized Oxidizers, libre 0 y no
  // los 12 que sobran de su reacción). Cuando un objetivo posterior toma de `aqui`, se da por
  // gastado primero lo físico: así «libre» se queda corto, nunca largo.
  const libre = new Map<number, number>();
  for (const pool of [aqui, nave, fuera]) for (const [t, q] of pool) if (q > 0) libre.set(t, (libre.get(t) ?? 0) + q);
  for (const [t, q] of sobrante) {
    const l = (libre.get(t) ?? 0) - q;
    if (l > 0) libre.set(t, l);
    else libre.delete(t);
  }

  // ---- R8 · «Si la hicieras», para cada pieza que PODRÍA desplegar (tiene plano o fórmula) y no
  // despliega —sin decidir, o con otra vía: comprar, minar…— y a la que le falta algo. Un nivel.
  // (Hasta la fase 2, solo las sin decidir: la pieza abierta necesita comparar «Comprar» con
  // «Fabricar», y para eso hace falta la cuenta de la vía que NO se ha elegido.)
  for (const o of objetivos)
    for (const p of o.piezas) {
      if (despliega(p.via) || p.falta <= 0) continue;
      if (!bpByProduct.has(p.tid) && !reactByProduct.has(p.tid)) continue;
      const como: "fabricar" | "reaccionar" = bpByProduct.has(p.tid) ? "fabricar" : "reaccionar";
      const a = actividad(p.tid, como);
      if (!a) continue;
      const [cat, grp] = tree?.bp[String(a.receta)] ?? [null, null];
      const mio = owned.get(a.receta);
      const me = como === "fabricar" && mio ? mio.me : 0;
      // Fabricando: con tu ME si el plano es tuyo, a ME 0 si no, y los bonos de la ficha.
      // Reaccionando: con los de la refinería. Es la misma cuenta que haría el plan si se eligiera
      // esa vía.
      const pideCon =
        como === "fabricar"
          ? ((f: number) => (base: number, r: number) => matQty(base, r, f))(
              matFactor(me, inp.bonosFor ? inp.bonosFor(cat, grp) : null),
            )
          : ((f: number) => (base: number, r: number) => Math.ceil(base * r * f))(
              inp.reactBonosFor ? inp.reactBonosFor(grp).mat : 1,
            );
      const runs = Math.ceil(p.falta / a.out);
      const ins = a.act.in ?? [];
      const materiales = ins.map(([m, base]) => {
        const pide = pideCon(base, runs);
        const l = libre.get(m) ?? 0;
        return { tid: m, pide, libre: l, faltaria: Math.max(0, pide - l) };
      });
      // Para cuántas runs llega: la mayor r ≤ runs con la que ningún material pide más de lo libre.
      // Lo que pide crece con r, así que basta una búsqueda binaria.
      const llega = (r: number) => ins.every(([m, base]) => pideCon(base, r) <= (libre.get(m) ?? 0));
      let lo = 0;
      let hi = runs;
      while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (llega(mid)) lo = mid;
        else hi = mid - 1;
      }
      o.siLaHicieras.set(p.tid, { como, tuyo: mio != null, me, runs, runsConLoQueTienes: lo, materiales });
    }

  // ---- R14 · Todos juntos.
  const total = new Map<number, PiezaTotal>();
  for (const o of objetivos)
    for (const p of o.piezas) {
      let t = total.get(p.tid);
      if (!t)
        total.set(
          p.tid,
          (t = { tid: p.tid, necesita: 0, aqui: 0, nave: 0, fuera: 0, enMarcha: 0, falta: 0, runs: 0, trabajoSeg: 0, sinLanzar: false, objetivos: 0 }),
        );
      t.necesita += p.necesita;
      t.aqui += p.aqui;
      t.nave += p.nave;
      t.fuera += p.fuera;
      t.enMarcha += p.enMarcha;
      t.falta += p.falta;
      t.runs += p.runs;
      t.trabajoSeg += p.trabajoSeg ?? 0;
      if (p.runs > 0 && p.trabajoSeg == null) t.sinLanzar = true;
      t.objetivos += 1;
    }

  return { objetivos, total, libre };
}

const ORDEN_ETAPA: Etapa[] = ["casco", "componente", "intermedia", "reaccion", "materia"];

/** R14 para la PANTALLA: las piezas de todos los objetivos juntadas por tipo, con la forma de una
 *  pieza (para pintar las mismas bandas que con un objetivo solo). Las cantidades se suman; la vía,
 *  la familia y las marcas salen de la primera aparición; la etapa es la MÁS ALTA en la que aparece
 *  (un tipo que es casco de un objetivo y componente de otro va con los cascos); «acaba», el mayor;
 *  y el estado se vuelve a decidir con lo sumado. `trabajoSeg` es null si en ALGÚN objetivo tiene
 *  runs y nadie puede lanzarlo. */
export function juntarObjetivos(objetivos: ObjetivoPlan[]): Pieza[] {
  const m = new Map<number, Pieza>();
  for (const o of objetivos)
    for (const p of o.piezas) {
      const j = m.get(p.tid);
      if (!j) {
        m.set(p.tid, {
          ...p,
          noCuenta: { ...p.noCuenta },
          partesEnMarcha: [...p.partesEnMarcha],
          materiales: [...p.materiales],
          pedidaPor: [...p.pedidaPor],
        });
        continue;
      }
      j.necesita += p.necesita;
      j.aqui += p.aqui;
      j.nave += p.nave;
      j.fuera += p.fuera;
      j.enMarcha += p.enMarcha;
      j.falta += p.falta;
      j.runs += p.runs;
      j.unidades += p.unidades;
      j.sobra += p.sobra;
      j.trabajoSeg = j.trabajoSeg == null || p.trabajoSeg == null ? null : j.trabajoSeg + p.trabajoSeg;
      if (j.trabajoSeg == null && j.pideSkills == null) j.pideSkills = p.pideSkills;
      j.acabaSeg = Math.max(j.acabaSeg, p.acabaSeg);
      if (ORDEN_ETAPA.indexOf(p.etapa) < ORDEN_ETAPA.indexOf(j.etapa)) j.etapa = p.etapa;
      j.profundidad = Math.min(j.profundidad, p.profundidad);
      j.shortRuns = j.shortRuns ?? p.shortRuns;
      j.sinReactor = j.sinReactor || p.sinReactor;
      j.ciclo = j.ciclo || p.ciclo;
      j.estimado = j.estimado || p.estimado;
      j.partesEnMarcha.push(...p.partesEnMarcha);
      j.materiales.push(...p.materiales);
      j.pedidaPor.push(...p.pedidaPor);
    }
  const out = [...m.values()];
  for (const p of out)
    p.estado = p.falta > 0 ? (p.via === SIN ? "sin" : "falta") : p.enMarcha > 0 ? "esperando" : "cubierto";
  return out.sort((a, b) => a.profundidad - b.profundidad || a.tid - b.tid);
}
