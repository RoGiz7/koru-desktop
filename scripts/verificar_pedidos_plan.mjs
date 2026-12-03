// Comprobador de Pedidos: src/pedidosPlan.ts (qué hay que fabricar y conseguir) y
// src/pedidosCalendario.ts (cuándo, y con quién).
//
//   node scripts/verificar_pedidos_plan.mjs
//
// ★ POR QUÉ EXISTE. En la fase 0 de Fabricación no se tocó la lógica de Pedidos: se le puso esta
//   prueba para dejar ESCRITO cómo se comporta HOY, porque es lo siguiente que va a cambiar y hay
//   que ver exactamente qué se mueve cuando cambie. Por eso varios casos dicen «comportamiento de
//   hoy»: no son una decisión, son una foto. Si cambias el motor a propósito, cambia el caso a
//   propósito, en el mismo commit, y dilo.
//
//   B) Los casos P1–P9 (el plan) y C1–C5 (el calendario), con los números escritos a mano. P1, P2
//      y C5 usan la Bantam y los JSON de verdad; el resto, catálogos pequeños inventados (typeIDs
//      que no existen) para aislar un solo comportamiento cada vez.
//   C) Que B puede fallar: cada caso se pasa también a una copia del código de `src/` con un cambio
//      pequeño (se escribe en una carpeta temporal y se importa de ahí), y ese caso TIENE que caer.
//      Si un cambio no tumba nada, el caso no está mirando lo que dice.
//
// Sin historia de git: no la necesita. Sin nombres reales.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as cuenta from "../src/fabCuenta.ts";
import * as reaccion from "../src/fabReaccion.ts";
import * as planReal from "../src/pedidosPlan.ts";
import * as calReal from "../src/pedidosCalendario.ts";

let fallos = 0;
let n = 0;
const ok = (c, m) => {
  n++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};
const cerca = (a, b) => typeof a === "number" && Math.abs(a - b) < 1e-6;
const json = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const IR = json("industry_rigs.json");
const IND = json("bp_industry.json");
const TREE = json("bp_tree.json");
const BP_POR_PRODUCTO = cuenta.planoPorProducto(IND);
const REACT_POR_PRODUCTO = reaccion.formulaPorProducto(IND);

const BANTAM = 582; // producto; su plano es el 683
const AHORA = Date.UTC(2026, 0, 1); // el motor recibe «ahora» por parámetro: así la prueba no depende del reloj
const H = 3600 * 1000;

const pedido = (o) => ({
  id: 1, client_name: "cliente", client_char_id: null, product_type_id: BANTAM, product_name: "x", qty: 1,
  due_date: null, price: null, priority: 0, status: "pending", note: null, ...o,
});
// La ficha del caso 1 de verificar_fabricacion: Sotiyo con los rigs 37181 y 43705, seguridad −0,29.
const FICHA = {
  id: 1, structure_id: null, name: "prueba", system_id: 30000142, type_id: 35827, has_mfg: true, has_lab: false,
  has_reactor: false, rigs: [37181, 43705], tax: null, tax_by_activity: "", services: "", eligible: true,
  source: "manual", notes: null,
};

// Catálogo inventado (typeIDs que no existen en el juego). 34 es tritanio, como hoja cualquiera.
//   9000 «nave»        ← plano 9100: 2 × 9001 + 10 × 34, sale 1 por run
//   9001 «componente»  ← plano 9101: 5 × 34, sale 3 por run · pide Industry I
const MINI = {
  9100: { m: { t: 100, in: [[9001, 2], [34, 10]], out: [[9000, 1]], sk: [[3380, 1]] } },
  9101: { m: { t: 50, in: [[34, 5]], out: [[9001, 3]], sk: [[3380, 1]] } },
};
const MINI_BP = new Map([[9000, "9100"], [9001, "9101"]]);
const BPO = { me: 0, te: 0, bpo: true, runs: 0 };

/** Plan con valores neutros; cada caso cambia solo lo suyo. */
const entrada = (o) => ({
  orders: [pedido({})], ind: IND, tree: TREE, bpByProduct: BP_POR_PRODUCTO, reactByProduct: REACT_POR_PRODUCTO,
  owned: new Map(), bonosFor: null, stockHere: null, stockAll: new Map(), ...o,
});
const mini = (o) => entrada({ ind: MINI, tree: null, bpByProduct: MINI_BP, reactByProduct: new Map(), ...o });
const porTid = (l, campo) => Object.fromEntries(l.map((x) => [x.tid, campo ? x[campo] : x]));

function bateria(P, C) {
  const casos = [];
  const caso = (id, nombre, pasa) => casos.push({ id, nombre, pasa: !!pasa });
  const intenta = (id, nombre, f) => {
    try {
      caso(id, nombre, f());
    } catch (e) {
      caso(id, `${nombre} — revienta: ${e.message}`, false);
    }
  };

  // P1 · Bantam × 1, plano tuyo a ME 10, sin ficha: solo el ME. 0,9 × base, ceil:
  //      24.000 → 21.600 · 4.500 → 4.050 · 1.875 → 1.687,5 → 1.688 · 375 → 337,5 → 338.
  intenta("P1", "Bantam × 1, ME 10, sin ficha: 21.600 / 4.050 / 1.688 / 338", () => {
    const r = P.planOrders(entrada({ owned: new Map([[683, { me: 10, te: 20, bpo: true, runs: 0 }]]) }));
    return isDeepStrictEqual(porTid(r.plans[0].needs, "need"), { 34: 21600, 35: 4050, 36: 1688, 37: 338 });
  });

  // P2 · Lo mismo con la ficha del caso 1 (factor 0,8460936): 20.307 / 3.808 / 1.587 / 318.
  intenta("P2", "Bantam × 1 con la ficha del caso 1: 20.307 / 3.808 / 1.587 / 318", () => {
    const r = P.planOrders(entrada({
      owned: new Map([[683, { me: 10, te: 20, bpo: true, runs: 0 }]]),
      bonosFor: cuenta.makeBonosFor(FICHA, IR, -0.29, true),
    }));
    return isDeepStrictEqual(porTid(r.plans[0].needs, "need"), { 34: 20307, 35: 3808, 36: 1587, 37: 318 });
  });

  // P3 · Orden: prioridad mayor primero; a igual prioridad, la fecha más cercana (sin fecha, al
  //      final); a igual fecha, el id MENOR. ⚠️ El brief decía «el más antiguo»: el código desempata
  //      por id, no por `created_at` (ver el pedido 5, creado antes que el 4 y que va detrás).
  intenta("P3", "orden de pedidos: prioridad, luego fecha (sin fecha al final), luego id", () => {
    const l = P.sortOrders([
      pedido({ id: 1, priority: 0, due_date: null }),
      pedido({ id: 2, priority: 0, due_date: "2026-12-10" }),
      pedido({ id: 3, priority: 1, due_date: null }),
      pedido({ id: 5, priority: 0, due_date: "2026-12-05", created_at: "2026-11-01" }),
      pedido({ id: 4, priority: 0, due_date: "2026-12-05", created_at: "2026-11-20" }),
    ]);
    return isDeepStrictEqual(l.map((o) => o.id), [3, 4, 5, 2, 1]);
  });

  // P4 · Dos pedidos de la «nave» con una COPIA de 1 run: el primero se la lleva; el segundo sale
  //      en shortRuns (necesita 1, quedan 0).
  intenta("P4", "una copia de 1 run y dos pedidos: el primero la usa, el segundo sale en shortRuns", () => {
    const r = P.planOrders(mini({
      orders: [pedido({ id: 1, product_type_id: 9000, priority: 1 }), pedido({ id: 2, product_type_id: 9000 })],
      owned: new Map([[9100, { me: 0, te: 0, bpo: false, runs: 1 }], [9101, BPO]]),
      stockAll: new Map([[9001, 10]]),
    }));
    const [a, b] = r.plans;
    return a.order.id === 1 && a.shortRuns.length === 0 &&
      isDeepStrictEqual(b.shortRuns, [{ bp: 9100, tid: 9000, need: 1, have: 0 }]);
  });

  // P5 · El stock de la instalación se gasta antes que el de fuera, y lo de fuera va a bringTotal.
  //      La nave pide 10 de tritanio: 4 aquí + 6 fuera (de 10 en total). Sin instalación conocida
  //      (stockHere nulo), todo cuenta como «aquí» y bringTotal queda vacío.
  intenta("P5", "stock: la instalación primero, lo de fuera a bringTotal; sin instalación, todo «aquí»", () => {
    const base = { orders: [pedido({ product_type_id: 9000 })], owned: new Map([[9100, BPO]]), stockAll: new Map([[34, 10], [9001, 2]]) };
    const con = P.planOrders(mini({ ...base, stockHere: new Map([[34, 4], [9001, 2]]) }));
    const sin = P.planOrders(mini({ ...base, stockHere: null }));
    const t1 = porTid(con.plans[0].needs)[34];
    const t2 = porTid(sin.plans[0].needs)[34];
    return t1.fromHere === 4 && t1.fromElsewhere === 6 && t1.missing === 0 &&
      isDeepStrictEqual([...con.bringTotal], [[34, 6]]) &&
      t2.fromHere === 10 && t2.fromElsewhere === 0 && sin.bringTotal.size === 0;
  });

  // P6 · Un intermedio cuyo plano NO es tuyo va a needs como build-no-bp y NO se despliega: sus
  //      materiales (5 de tritanio por run) ni aparecen ni se descuentan. La nave pide 2 de
  //      componente y 10 de tritanio: el tritanio se queda en 10, no 15.
  //      COMPORTAMIENTO DE HOY, cambia en la fase de vías.
  intenta("P6", "comportamiento de hoy: el intermedio sin plano tuyo es build-no-bp y no se despliega", () => {
    const r = P.planOrders(mini({ orders: [pedido({ product_type_id: 9000 })], owned: new Map([[9100, BPO]]) }));
    const nd = porTid(r.plans[0].needs);
    return nd[9001]?.kind === "build-no-bp" && nd[9001].need === 2 && nd[34]?.need === 10 &&
      isDeepStrictEqual(r.plans[0].builds.map((b) => b.tid), [9000]);
  });

  // P7 · Un pedido LISTO aparta su producto: con 3 naves en el hangar y uno listo de 2, el otro
  //      pedido de 2 solo ve 1 y fabrica 1. Uno ENTREGADO no aparta nada: el otro ve las 3.
  intenta("P7", "un pedido listo aparta su producto; uno entregado no aparta nada", () => {
    const plan = (status) => P.planOrders(mini({
      orders: [pedido({ id: 1, product_type_id: 9000, qty: 2, status }), pedido({ id: 2, product_type_id: 9000, qty: 2 })],
      owned: new Map([[9100, BPO], [9101, BPO]]), stockAll: new Map([[9000, 3]]),
    })).plans[0];
    const listo = plan("ready");
    const entregado = plan("delivered");
    return listo.order.id === 2 && listo.builds[0]?.runs === 1 && porTid(listo.covered)[9000]?.fromHere === 1 &&
      entregado.builds.length === 0 && porTid(entregado.covered)[9000]?.fromHere === 2;
  });

  // P8 · Lo que está en el horno se gasta DESPUÉS del stock y ANTES de fabricar, y quien lo espera
  //      hereda su hora de fin: pedido de 3 naves, 1 en el hangar, 1 en un job que acaba en +5 h →
  //      se fabrica 1, y el pedido espera a +5 h. Un componente en el horno retrasa a su padre.
  //      Un job ASIGNADO a este pedido va antes que el stock: la nave del hangar queda para el otro.
  intenta("P8", "jobs en marcha: después del stock y antes de fabricar; heredan su fin; el asignado va antes que el stock", () => {
    const owned = new Map([[9100, BPO], [9101, BPO]]);
    const r1 = P.planOrders(mini({
      orders: [pedido({ product_type_id: 9000, qty: 3 })], owned, stockAll: new Map([[9000, 1]]),
      wip: new Map([[9000, [{ jobId: 7, units: 1, fin: AHORA + 5 * H }]]]),
    })).plans[0];
    const r2 = P.planOrders(mini({
      orders: [pedido({ product_type_id: 9000 })], owned, stockAll: new Map([[34, 100]]),
      wip: new Map([[9001, [{ jobId: 8, units: 2, fin: AHORA + 2 * H }]]]),
    })).plans[0];
    const r3 = P.planOrders(mini({
      orders: [pedido({ id: 1, product_type_id: 9000, priority: 1 }), pedido({ id: 2, product_type_id: 9000 })],
      owned, stockAll: new Map([[9000, 1]]),
      wip: new Map([[9000, [{ jobId: 9, units: 1, fin: AHORA + H, owner: 1 }]]]),
    })).plans;
    const c1 = porTid(r1.covered)[9000];
    return c1?.fromHere === 1 && c1.enCamino === 1 && r1.builds[0]?.runs === 1 && r1.esperaRaiz === AHORA + 5 * H &&
      r2.builds[0]?.tid === 9000 && r2.builds[0].espera === AHORA + 2 * H && r2.builds.length === 1 &&
      porTid(r3[0].covered)[9000]?.enCamino === 1 && porTid(r3[0].covered)[9000].fromHere === 0 &&
      porTid(r3[1].covered)[9000]?.fromHere === 1 && r3[1].builds.length === 0;
  });

  // P9 · El componente sale de 3 en 3: el primer pedido pide 2, fabrica 1 run (3) y sobra 1, que
  //      vuelve al stock; el segundo pedido de 1 lo coge y no fabrica nada.
  intenta("P9", "lo que sobra de la última run vuelve al stock y lo usa el siguiente pedido", () => {
    const r = P.planOrders(mini({
      orders: [pedido({ id: 1, product_type_id: 9001, qty: 2, priority: 1 }), pedido({ id: 2, product_type_id: 9001, qty: 1 })],
      owned: new Map([[9101, BPO]]), stockAll: new Map([[34, 100]]),
    })).plans;
    return r[0].builds[0]?.runs === 1 && r[0].builds[0].units === 3 &&
      r[1].builds.length === 0 && porTid(r[1].covered)[9001]?.fromHere === 1;
  });

  // ---- El calendario ----
  const fab = (id, levels) => ({ character_id: id, name: `pj${id}`, levels });
  const planMini = (o = {}) => P.planOrders(mini({
    orders: [pedido({ product_type_id: 9000 })], owned: new Map([[9100, BPO], [9101, BPO]]), stockAll: new Map([[34, 1000]]), ...o,
  })).plans;
  const cal = (o) => C.programar({ ind: MINI, tree: null, timeFor: () => 1, ocupado: new Map(), ahora: AHORA, chunkH: 0, ...o });

  // C1 · Ranuras = 1 + Mass Production + Advanced Mass Production: 1 + 4 + 3 = 8. Las ocupadas son
  //      las de jobs que acaban DESPUÉS de ahora: dos en el futuro y uno ya pasado → 2.
  intenta("C1", "ranuras = 1 + Mass Production + Advanced Mass Production; ocupadas, las que aún no acaban", () => {
    const pj = fab(1, { 3387: 4, 24625: 3, 3380: 1 });
    const r = cal({ plans: planMini(), chars: [pj], ocupado: new Map([[1, [AHORA + H, AHORA + 2 * H, AHORA - H]]]) });
    return C.ranurasDe(pj) === 8 && isDeepStrictEqual(r.ranuras, [{ charId: 1, name: "pj1", total: 8, ocupadas: 2 }]);
  });

  // C2 · Un personaje sin la skill que pide el plano (Industry I) no recibe ese trabajo. Si nadie
  //      la tiene, el pedido no tiene fecha (null) y cuenta sus jobs sin fabricante.
  intenta("C2", "sin la skill que pide el plano no recibe el trabajo; sin nadie apto, sin fecha", () => {
    const r = cal({ plans: planMini(), chars: [fab(1, {}), fab(2, { 3380: 1 })] });
    const nadie = cal({ plans: planMini(), chars: [fab(1, {})] });
    const f = nadie.fechas.get(1);
    return r.jobs.length === 2 && r.jobs.every((j) => j.charId === 2) && f?.fin === null && f.sinFabricante === 2;
  });

  // C3 · Los hijos antes que el padre: el componente (50 s × 0,96 de Industry I = 48 s) acaba
  //      antes de que empiece la nave, aunque haya ranuras de sobra para empezar los dos a la vez.
  intenta("C3", "los hijos se programan antes que el padre", () => {
    const r = cal({ plans: planMini(), chars: [fab(1, { 3380: 1, 3387: 5, 24625: 5 })] });
    const hijo = r.jobs.find((j) => j.tid === 9001);
    const padre = r.jobs.find((j) => j.tid === 9000);
    return hijo && padre && cerca((hijo.fin - AHORA) / 1000, 48) && padre.inicio === hijo.fin;
  });

  // C4 · El troceo. Un trabajo de 10 runs × 3.600 s, con pj1 lento (factor 1) y pj2 con Industry V
  //      (0,8 h por run). El número de partes se calcula con el MÁS RÁPIDO: 10 × 0,8 = 8 h, trozos
  //      de 4 h → 2 partes de 5 runs. (El brief no lo decía; es lo que hace el código.)
  //      Cada parte a la ranura que ANTES la TERMINA (no la que antes empieza):
  //        parte 1 (5 runs): pj1 acabaría a 5 h, pj2 a 4 h → pj2, 0 → 4 h
  //        parte 2 (5 runs): pj1 a 5 h, pj2 a 4 + 4 = 8 h → pj1, 0 → 5 h. El pedido, a 5 h.
  //      Con «la que antes empieza», la parte 1 iría a pj1 (empatan a 0) y acabaría a 5 h.
  intenta("C4", "troceo: 8 h (con el más rápido) en trozos de 4 h → 5/5 runs, cada una a la ranura que antes la termina", () => {
    const IND_C4 = { 9200: { m: { t: 3600, in: [[34, 1]], out: [[9002, 1]], sk: [] } } };
    const plans = P.planOrders(entrada({
      orders: [pedido({ product_type_id: 9002, qty: 10 })], ind: IND_C4, tree: null, bpByProduct: new Map([[9002, "9200"]]),
      reactByProduct: new Map(), owned: new Map([[9200, BPO]]), stockAll: new Map([[34, 10]]),
    })).plans;
    const r = C.programar({ plans, ind: IND_C4, tree: null, timeFor: () => 1, chars: [fab(1, {}), fab(2, { 3380: 5 })],
      ocupado: new Map(), ahora: AHORA, chunkH: 4 });
    const t = r.jobs.map((j) => [j.parte, j.runs, j.charId, (j.inicio - AHORA) / H, (j.fin - AHORA) / H]);
    const esperado = [[1, 5, 2, 0, 4], [2, 5, 1, 0, 5]];
    return t.length === 2 && t.every((x, i) => x.every((v, k) => cerca(v, esperado[i][k]))) &&
      cerca((r.fechas.get(1).fin - AHORA) / H, 5);
  });

  // C5 · La Bantam con TE 20, todo a V y la ficha del caso 1: 6.000 × 0,80 × 0,68 × 0,3472 =
  //      1.133,2608 s, los 1.133 s (18:53) del caso 2 de verificar_fabricacion.
  intenta("C5", "Bantam con TE 20, todo a V y la ficha del caso 1: 1.133,2608 s (18:53)", () => {
    const plans = P.planOrders(entrada({
      owned: new Map([[683, { me: 10, te: 20, bpo: true, runs: 0 }]]), stockAll: new Map([[34, 1e6], [35, 1e6], [36, 1e6], [37, 1e6]]),
    })).plans;
    const r = C.programar({ plans, ind: IND, tree: TREE, timeFor: cuenta.makeTimeFor(FICHA, IR, -0.29),
      chars: [fab(1, { 3380: 5, 3388: 5 })], ocupado: new Map(), ahora: AHORA, chunkH: 0 });
    const s = (r.jobs[0].fin - r.jobs[0].inicio) / 1000;
    return r.jobs.length === 1 && cerca(s, 1133.2608) && Math.round(s) === 1133;
  });
  return casos;
}

console.log("B) Pedidos hoy: el plan (P1–P9) y el calendario (C1–C5)");
for (const c of bateria(planReal, calReal)) ok(c.pasa, `[${c.id}] ${c.nombre}`);

// ---------- C) que cada caso puede caer ----------
// Copia del código de src/ con UN cambio, en una carpeta temporal; sus imports relativos se
// apuntan a los ficheros de verdad de src/. Cada cambio tiene que encontrar su texto UNA vez.
const SRC = new URL("../src/", import.meta.url);
const TMP = mkdtempSync(join(tmpdir(), "koru-pedidos-"));
let nMut = 0;
async function mutado(fichero, viejo, nuevo) {
  let s = readFileSync(new URL(fichero, SRC), "utf8");
  const veces = s.split(viejo).length - 1;
  if (veces !== 1) throw new Error(`«${viejo}» sale ${veces} veces en ${fichero}: el cambio de prueba ya no apunta a nada`);
  s = s.replace(viejo, nuevo).replace(/from "\.\/([^"]+)"/g, (_, f) => `from "${new URL(f, SRC).href}"`);
  const p = join(TMP, `${nMut++}-${fichero}`);
  writeFileSync(p, s);
  return import(pathToFileURL(p).href);
}

const CAMBIOS = [
  ["P1", "pedidosPlan.ts", "despliega con ME 0 aunque tengas el plano", "const me = ob?.me ?? 0;", "const me = 0;"],
  ["P2", "pedidosPlan.ts", "no aplica los bonos de la ficha", "matFactor(me, bonosFor ? bonosFor(c, g) : null)", "matFactor(me, null)"],
  ["P3", "pedidosPlan.ts", "prioridad menor primero", "return b.priority - a.priority;", "return a.priority - b.priority;"],
  ["P4", "pedidosPlan.ts", "las copias no gastan runs", "runsLeft.set(Number(bp), Math.max(0, left - runs));", ""],
  ["P5", "pedidosPlan.ts", "sin instalación conocida, igualmente separa «aquí» y «fuera»", "if (inp.stockHere == null) {", "if (false) {"],
  ["P6", "pedidosPlan.ts", "despliega también los intermedios sin plano tuyo", "(depth === 0 || bpOwned) && depth < MAX_DEPTH", "depth < MAX_DEPTH"],
  ["P7", "pedidosPlan.ts", "un pedido listo no aparta su producto", "if (r > 0) take(o.product_type_id, r);", ""],
  ["P8", "pedidosPlan.ts", "el job asignado no va antes que el stock", "const a = takeWip(tid, qty, order.id, true);", "const a = { w: 0, fin: 0, partes: [] };"],
  ["P9", "pedidosPlan.ts", "lo que sobra de la última run se pierde", "if (surplus > 0) here.set(tid, (here.get(tid) ?? 0) + surplus);", ""],
  ["C1", "pedidosCalendario.ts", "sin la ranura base", "return 1 + (c.levels[MASS_PRODUCTION]", "return 0 + (c.levels[MASS_PRODUCTION]"],
  ["C2", "pedidosCalendario.ts", "cualquiera puede lanzar cualquier job", "const capaces = chars.filter((c) => req.every(([s, lvl]) => (c.levels[s] ?? 0) >= lvl));", "const capaces = chars;"],
  ["C3", "pedidosCalendario.ts", "los padres antes que los hijos", "z.b.depth - a.b.depth", "a.b.depth - z.b.depth"],
  ["C4", "pedidosCalendario.ts", "cada parte a la ranura que antes EMPIEZA", "if (!mejor || f < mejor.fin)", "if (!mejor || ini < mejor.ini)"],
  ["C5", "pedidosCalendario.ts", "sin el TE del plano", "act.t * (1 - b.te / 100) * timeFor(cat, grp)", "act.t * timeFor(cat, grp)"],
];

console.log("\nC) cada cambio pequeño en src/ tumba su caso");
try {
  for (const [id, fichero, nombre, viejo, nuevo] of CAMBIOS) {
    const m = await mutado(fichero, viejo, nuevo);
    // Un cambio en el plan se prueba con el calendario de verdad, y al revés.
    const casos = fichero === "pedidosPlan.ts" ? bateria(m, calReal) : bateria(planReal, m);
    const caidos = casos.filter((c) => !c.pasa).map((c) => c.id);
    ok(caidos.includes(id), `${fichero}, ${nombre}: cae [${id}]${caidos.length ? ` (caen ${caidos.join(", ")})` : " — ¡NO CAE NADA!"}`);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
