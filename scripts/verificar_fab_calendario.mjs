// Comprobador de la fase 3 de Fabricación: la CUENTA de «En marcha», «Posible» y el calendario con
// ranuras (src/fabRanuras.ts, src/fabEnMarcha.ts, src/fabPosible.ts, src/fabCalendario.ts).
//
//   node scripts/verificar_fab_calendario.mjs
//
// ★ QUÉ MIRA.
//   A) El caso fijo del Nyx de la fase 3 (fab-plan-caso-nyx-fase3.json, copiado aquí como literales:
//      el JSON vive en documentacion/ y no sube). Es el de las fases 1 y 2 (scripts/caso_nyx_fab.mjs)
//      con las skills de ranura, de quién es cada trabajo y dos trabajos que no son del plan. A LA
//      UNIDAD: las ranuras de cada personaje, las cifras de «En marcha» y los 19 trabajos de
//      «Posible» con sus materiales cortos. Y que el plan no cambia un número con esos añadidos.
//   B) El núcleo del calendario con el caso hecho a mano del brief: el reparto, el troceo y el tope
//      de 30 días por parte. Y casos pequeños de «Posible» que el Nyx no distingue (runs que no son
//      una regla de tres, el tope de las copias, quién tiene ranura).
//   C) Propiedades del calendario sobre el Nyx, con 24 h y sin trocear: ninguna ranura se pisa,
//      nada empieza antes que sus materiales, cada parte la lanza alguien que puede, las runs suman.
//      Sin la skill que falta, el Nyx se queda sin fecha y dice por qué; con ella (una variante),
//      tiene fecha, y no antes de lo que dura su cadena más larga con el más rápido.
//   D) Que A, B y C pueden fallar: cada cuenta equivocada (una copia de src/ con un cambio pequeño,
//      en una carpeta temporal) tiene que tumbar al menos el caso que dice.
//
// Sin historia de git: no la necesita. Sin nombres reales: todo el caso es inventado.
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as cuenta from "../src/fabCuenta.ts";
import * as reaccion from "../src/fabReaccion.ts";
import { fabPlan, quienPuede, recetaTrabajo } from "../src/fabPlan.ts";
import { AHORA, H, entradaNyx, pedido, cubo } from "./caso_nyx_fab.mjs";

let fallos = 0;
let n = 0;
const ok = (c, m) => {
  n++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};

// ---------------------------------------------------------------------------------------------
// El caso fijo de la fase 3, copiado del JSON de documentacion/ como literales.
const F3_PERSONAJES = [
  ["A", {"3380":5,"3387":5,"3388":5,"3402":5,"11441":5,"11453":5,"11455":5,"22242":5,"24625":4}],
  ["B", {"3380":5,"3387":5,"3388":4,"22242":4,"24625":4,"45746":5,"45748":5}],
  ["C", {"3380":4,"3387":4,"3388":3,"24625":3,"45746":4,"45748":5}],
];
// [jobId, de, clase, tid, unidades, finHoras, estado, fuera del plan]
const F3_TRABAJOS = [
  [1,"A","fabricacion",21017,8,6.2,"active",0],
  [2,"A","fabricacion",21019,20,14.5,"active",0],
  [3,"B","fabricacion",21029,60,31,"active",0],
  [4,"B","fabricacion",21035,35,1.2,"active",0],
  [5,"C","fabricacion",24558,30,22.4,"active",0],
  [6,"C","fabricacion",57476,40,9.8,"active",0],
  [7,"B","reaccion",16661,40000,3.4,"active",0],
  [8,"A","fabricacion",238,20000,3.1,"active",1],
  [9,"A","fabricacion",209,5000,-0.5,"ready",1],
];
// [ref, fabricación total/ocupadas/libres, reacción total/ocupadas/libres, reacciona]
const F3_RANURAS = [
  ["A",[10,4,6],[0,0,0],0],
  ["B",[10,2,8],[6,1,5],1],
  ["C",[8,2,6],[6,0,6],1],
];
const F3_TOTALES = {"fabricacion":{"total":28,"libres":20},"reaccion":{"total":12,"libres":11}};
const F3_EN_MARCHA = {"trabajos":9,"deFabricacion":8,"deReaccion":1,"paraRecoger":1,"paraRecogerTid":209,"siguienteAcabaHoras":1.2,"siguienteTid":21035,"delPlan":7,"fueraDelPlan":2};
const F3_CUENTA = {"varios":11,"uno":3,"ya":4,"nadie":1};
// [tid, grupo, runs, runsPosibles, nadiePuede, cortos: [tid, pide, aquí, falta, vía, otra estación, nave, en marcha, runs de su trabajo]]
const F3_POSIBLE = [
  [23913,"varios",1,0,0,[[21017,44,12,32,"fabricar",0,0,8,24],[21019,87,40,47,"fabricar",0,0,20,27],[21025,87,20,67,"fabricar",0,10,0,57],[21029,217,0,217,"fabricar",0,0,60,157],[21035,35,0,35,"fabricar",0,0,35,null],[24558,87,0,87,"fabricar",0,0,30,57],[57472,56,0,56,"sin",0,0,0,null],[57476,109,0,109,"fabricar",0,0,40,69],[57478,692,520,172,"fabricar",0,0,0,58],[57487,9,0,9,"fabricar",0,0,0,9],[57489,1,0,1,"comprar",0,0,0,null]]],
  [21017,"uno",24,0,0,[[2870,102,0,102,"comprar",120,0,0,null]]],
  [21019,"ya",27,27,0,[]],
  [21025,"ya",57,57,0,[]],
  [21029,"ya",157,157,0,[]],
  [24558,"uno",57,0,0,[[2868,57,0,57,"comprar",0,0,0,null]]],
  [57476,"varios",69,0,0,[[17317,2336,0,2336,"reaccionar",0,0,0,12],[30308,7590,0,7590,"comprar",0,0,0,null],[30304,11093,0,11093,"comprar",0,0,0,null],[30306,11093,0,11093,"comprar",0,0,0,null],[30307,11093,0,11093,"comprar",0,0,0,null],[30311,15179,0,15179,"comprar",0,0,0,null],[30310,22185,0,22185,"comprar",0,0,0,null],[30305,22769,0,22769,"comprar",0,0,0,null],[30309,32694,0,32694,"comprar",0,0,0,null],[33359,32694,0,32694,"reaccionar",0,0,0,109],[30303,38532,0,38532,"comprar",0,0,0,null]]],
  [57478,"ya",58,58,0,[]],
  [57487,"nadie",9,0,1,[[2868,153,0,153,"comprar",0,0,0,null],[57479,267,120,147,"fabricar",0,0,0,147]]],
  [17317,"varios",12,0,0,[[16663,1169,0,1169,"reaccionar",0,0,0,6],[16668,1169,0,1169,"reaccionar",0,0,0,6],[17769,1169,0,1169,"reaccionar",0,0,0,6],[17960,1169,0,1169,"reaccionar",0,0,0,6]]],
  [33359,"varios",109,0,0,[[4312,531,0,531,"comprar",0,0,0,null],[16655,10613,0,10613,"reaccionar",0,0,0,54],[33336,10613,0,10613,"reaccionar",0,0,0,54]]],
  [57479,"varios",147,0,0,[[2401,12438,0,12438,"pi",0,0,0,null],[3645,12438,0,12438,"pi",0,0,0,null],[57456,62188,31000,31188,"reaccionar",0,0,0,156]]],
  [16655,"uno",54,0,0,[[16643,5258,0,5258,"comprar",0,0,0,null]]],
  [16663,"varios",6,0,0,[[4312,30,0,30,"comprar",0,0,0,null],[16643,585,0,585,"comprar",0,0,0,null],[16647,585,0,585,"comprar",0,0,0,null]]],
  [16668,"varios",6,0,0,[[16646,585,0,585,"comprar",0,0,0,null],[16650,585,0,585,"comprar",0,0,0,null]]],
  [17769,"varios",6,0,0,[[4312,30,0,30,"comprar",0,0,0,null],[16651,585,0,585,"comprar",0,0,0,null],[16653,585,0,585,"comprar",0,0,0,null]]],
  [17960,"varios",6,0,0,[[4312,30,0,30,"comprar",0,0,0,null],[16643,585,0,585,"comprar",0,0,0,null],[16652,585,0,585,"comprar",0,0,0,null]]],
  [33336,"varios",54,0,0,[[16648,5258,4000,1258,"comprar",0,0,0,null],[16653,5258,0,5258,"comprar",0,0,0,null]]],
  [57456,"varios",156,0,0,[[16661,30377,0,30377,"reaccionar",0,0,40000,null],[57454,152,0,152,"sin",0,0,0,null]]],
];
// ---------------------------------------------------------------------------------------------

const ID = { A: 1, B: 2, C: 3 };
const PERSONAJES = F3_PERSONAJES.map(([ref, niv]) => ({
  character_id: ID[ref],
  name: `Fabricante ${ref}`,
  levels: Object.fromEntries(Object.entries(niv).map(([k, v]) => [+k, v])),
}));
const BASE = entradaNyx();
/** Lo que sale por run de un producto, del catálogo (para pasar de unidades a runs). */
function porRun(tid, clase) {
  const id = (clase === "fabricacion" ? BASE.bpByProduct : BASE.reactByProduct).get(tid);
  const a = clase === "fabricacion" ? BASE.ind[id]?.m : BASE.ind[id]?.r;
  return (a?.out ?? []).find((x) => x[0] === tid)?.[1] ?? a?.out?.[0]?.[1] ?? 1;
}
const VIVOS = F3_TRABAJOS.map(([jobId, de, clase, tid, unidades, finH, estado]) => ({
  jobId, charId: ID[de], clase, tid, runs: unidades / porRun(tid, clase), unidades, fin: AHORA + finH * H, estado,
}));
/** La entrada del motor con los trabajos (con su jobId, como llegan de `orders_wip`) y los personajes de la fase 3. */
function entradaF3(personajes = PERSONAJES) {
  const wip = new Map();
  for (const v of VIVOS) {
    if (!wip.has(v.tid)) wip.set(v.tid, []);
    wip.get(v.tid).push({ jobId: v.jobId, units: v.unidades, fin: v.fin });
  }
  return { ...entradaNyx(), wip, chars: personajes };
}
/** La variante con fecha: el Fabricante A aprende lo que pide el Capital Core Temperature Regulator. */
const CON_SKILL = PERSONAJES.map((c) => (c.character_id === 1 ? { ...c, levels: { ...c.levels, 11443: 5, 11452: 5 } } : c));

function bateria(M) {
  const casos = [];
  const intenta = (id, nombre, f) => {
    try {
      casos.push({ id, nombre, pasa: !!f() });
    } catch (e) {
      casos.push({ id, nombre: `${nombre} — revienta: ${e.message}`, pasa: false });
    }
  };
  const { R, E, P, C } = M;
  const ent = entradaF3();
  const plan = fabPlan(ent).objetivos;
  const ran = R.calcularRanuras(PERSONAJES, VIVOS);

  // ---------- A) el caso fijo ----------
  intenta("A0", "el plan con los jobId y las skills de ranura da lo mismo que el de las fases 1 y 2", () => {
    const sinJob = (o) => o.piezas.map((p) => ({ ...p, partesEnMarcha: p.partesEnMarcha.map(({ jobId, ...r }) => r) }));
    return isDeepStrictEqual(sinJob(fabPlan(entradaNyx()).objetivos[0]), sinJob(plan[0]));
  });
  intenta("A1", "ranuras por personaje: total, ocupadas y libres de cada clase, y si reacciona", () =>
    isDeepStrictEqual(
      ran.porPersonaje.map((r) => [r.nombre.slice(-1), [r.fabricacion.total, r.fabricacion.ocupadas, r.fabricacion.libres], [r.reaccion.total, r.reaccion.ocupadas, r.reaccion.libres], r.reacciona ? 1 : 0]),
      F3_RANURAS,
    ));
  intenta("A2", "ranuras: los totales (fabricación 20 libres de 28, reacción 11 de 12)", () =>
    ["fabricacion", "reaccion"].every((k) => ran.totales[k].total === F3_TOTALES[k].total && ran.totales[k].libres === F3_TOTALES[k].libres));
  intenta("A3", "en marcha: 9 trabajos (8 + 1), 1 para recoger, el siguiente acaba en 1,2 h, 7 del plan y 2 de fuera", () => {
    const e = E.calcularEnMarcha(VIVOS, plan, ran, AHORA);
    const c = e.cifras;
    const recoger = e.filas.filter((f) => f.situacion === "paraRecoger");
    return c.trabajos === F3_EN_MARCHA.trabajos && c.deFabricacion === F3_EN_MARCHA.deFabricacion && c.deReaccion === F3_EN_MARCHA.deReaccion &&
      c.paraRecoger === F3_EN_MARCHA.paraRecoger && recoger.length === 1 && recoger[0].tid === F3_EN_MARCHA.paraRecogerTid &&
      e.filas[0].tid === F3_EN_MARCHA.paraRecogerTid &&
      c.siguiente?.tid === F3_EN_MARCHA.siguienteTid && Math.abs((c.siguiente.fin - AHORA) / H - F3_EN_MARCHA.siguienteAcabaHoras) < 1e-9 &&
      c.delPlan === F3_EN_MARCHA.delPlan && c.fueraDelPlan === F3_EN_MARCHA.fueraDelPlan &&
      // Los de fuera del plan son justo los dos añadidos, y los del plan sirven al Nyx.
      isDeepStrictEqual(e.filas.filter((f) => f.objetivos.length === 0).map((f) => f.jobId).sort(), F3_TRABAJOS.filter((t) => t[7]).map((t) => t[0]).sort()) &&
      e.filas.filter((f) => f.objetivos.length).every((f) => isDeepStrictEqual(f.objetivos, [1]));
  });
  intenta("A4", "posible: lo que pide cada trabajo para las runs del plan es BIT A BIT lo del motor", () =>
    plan[0].piezas.filter((p) => p.runs > 0 && (p.via === "fabricar" || p.via === "reaccionar")).every((p) => isDeepStrictEqual(P.pideMateriales(p, p.runs, ent), p.materiales)));
  const po = P.calcularPosible(plan, ent, PERSONAJES, ran, VIVOS, AHORA);
  intenta("A5", "posible: 4 «ya», 3 «uno», 11 «varios», 1 «nadie»", () =>
    po.trabajos.length === 19 && ["ya", "uno", "varios", "nadie"].every((g) => po.cuenta[g] === F3_CUENTA[g]) && po.cuenta.sinPlano === 0);
  intenta("A6", "posible: los 19 trabajos a la unidad (grupo, runs, runs posibles, nadie, y cada material corto)", () => {
    const fila = (t) => [t.tid, t.grupo, t.runs, t.runsPosibles, t.nadiePuede ? 1 : 0,
      t.cortos.map((x) => [x.tid, x.pide, x.aqui, x.falta, x.via, x.enOtraEstacion, x.enNave, x.enMarcha, x.suTrabajo?.runs ?? null]).sort((a, b) => a[0] - b[0])];
    const esp = F3_POSIBLE.map(([t, g, r, rp, nd, c]) => [t, g, r, rp, nd, [...c].sort((a, b) => a[0] - b[0])]).sort((a, b) => a[0] - b[0]);
    return isDeepStrictEqual(po.trabajos.map(fila).sort((a, b) => a[0] - b[0]), esp);
  });
  intenta("A7", "posible: dónde está lo que falta (las Plates, en otra estación y llega; los drones y el cadmio, a comprar)", () => {
    const d = (t) => po.trabajos.find((x) => x.tid === t).donde;
    return isDeepStrictEqual(d(21017), { tipo: "traer", enOtraEstacion: 120, enNave: 0, llega: true, resto: null }) &&
      isDeepStrictEqual(d(24558), { tipo: "comprar" }) && isDeepStrictEqual(d(16655), { tipo: "comprar" }) &&
      po.trabajos.filter((x) => x.grupo !== "uno").every((x) => x.donde == null);
  });
  intenta("A8", "posible: quién puede ya — con las skills y una ranura libre, del más rápido al más lento", () => {
    const q = (t) => po.trabajos.find((x) => x.tid === t).quienYa.map((x) => x.charId);
    // El Auto-Integrity lo pueden los tres; las Plates, A y B (C no tiene Capital Ship Construction);
    // el Crystallite Alloy (reacción), B y C (A no reacciona).
    return isDeepStrictEqual(q(57478), [1, 2, 3]) && isDeepStrictEqual(q(21017), [1, 2]) && isDeepStrictEqual(q(16655), [2, 3]) &&
      po.trabajos.find((x) => x.tid === 57487).quienYa.length === 0;
  });
  intenta("A9", "ranuras: sin Reactions, cero de reacción aunque tenga Mass Reactions; sin leer sus skills, no suma", () => {
    const r = R.calcularRanuras(
      [{ character_id: 7, name: "x", levels: { 45748: 5, 45749: 3 } }, { character_id: 8, name: "y", levels: null }, { character_id: 9, name: "z", levels: { 45746: 1, 45748: 2 } }],
      [],
    );
    return r.porPersonaje[0].reaccion.total === 0 && r.porPersonaje[0].fabricacion.total === 1 && !r.porPersonaje[1].leido &&
      r.porPersonaje[1].fabricacion === null && isDeepStrictEqual(r.sinLeer, [8]) && r.totales.fabricacion.total === 2 && r.porPersonaje[2].reaccion.total === 3;
  });
  intenta("A10", "de orders_wip: la clase por la actividad, las unidades por run; un entregado no está en marcha; uno con el fin pasado, para recoger", () => {
    const fila = (o) => ({ job_id: 1, character_id: 1, activity_id: 1, product_type_id: 21017, blueprint_type_id: Number(BASE.bpByProduct.get(21017)), runs: 2, status: "active", end_date: new Date(AHORA + H).toISOString(), ...o });
    const fo = Number(BASE.reactByProduct.get(16661));
    const { trabajos, fuera } = R.trabajosDeWip([
      fila({}),
      fila({ job_id: 2, activity_id: 11, product_type_id: 16661, blueprint_type_id: fo, runs: 3 }),
      fila({ job_id: 3, status: "delivered" }),
      fila({ job_id: 4, end_date: new Date(AHORA - H).toISOString() }),
      fila({ job_id: 5, activity_id: 5 }),
    ], BASE.ind);
    const e = E.calcularEnMarcha(trabajos, [], R.calcularRanuras([], trabajos), AHORA);
    return fuera === 1 && trabajos[1].clase === "reaccion" && trabajos[1].unidades === 3 * porRun(16661, "reaccion") &&
      trabajos[0].unidades === 2 * porRun(21017, "fabricacion") &&
      isDeepStrictEqual(e.filas.map((f) => [f.jobId, f.situacion]), [[4, "paraRecoger"], [1, "enMarcha"], [2, "enMarcha"]]);
  });

  // ---------- B) el núcleo, con el caso del brief (horas desde ahora) ----------
  const h = (x) => x * H;
  const X = 0, Y = 1;
  const fab = (xH, yH) => (pj, runs) => (pj === X ? h(xH * runs) : yH == null ? null : h(yH * runs));
  const CASO = () => [
    { id: "R", clase: "reaccion", runs: 5, profundidad: 2, espera: [], noAntes: 0, dur: (pj, r) => (pj === X ? h(2 * r) : null) },
    { id: "A", clase: "fabricacion", runs: 10, profundidad: 1, espera: [], noAntes: 0, dur: fab(1, 2) },
    { id: "C", clase: "fabricacion", runs: 3, profundidad: 1, espera: [], noAntes: 0, dur: fab(1, 2) },
    { id: "B", clase: "fabricacion", runs: 6, profundidad: 1, espera: ["R"], noAntes: 0, dur: fab(1, 2) },
    { id: "D", clase: "fabricacion", runs: 8, profundidad: 1, espera: [], noAntes: 0, dur: fab(1, 2) },
    { id: "casco", clase: "fabricacion", runs: 1, profundidad: 0, espera: ["A", "B", "C", "D"], noAntes: 0, dur: fab(8, 16) },
  ];
  // X: dos de fabricación (una ocupada hasta la hora 4) y una de reacción libre. Y: una de fabricación libre.
  const RANURAS_CASO = () => [{ fabricacion: [h(4), 0], reaccion: [0] }, { fabricacion: [0], reaccion: [] }];
  const tabla = (rep) => rep.partes.map((p) => [p.id, p.pj === X ? "X" : "Y", p.inicio / H, p.fin / H]);
  intenta("B1", "el caso hecho a mano: R, A, C, B, D y el casco donde y cuando dice el brief; el objetivo, en la hora 26", () => {
    const rep = C.repartir([CASO()], RANURAS_CASO(), { ahora: 0, chunkMs: 0 });
    return isDeepStrictEqual(tabla(rep), [["R", "X", 0, 10], ["A", "X", 0, 10], ["C", "Y", 0, 6], ["B", "X", 10, 16], ["D", "X", 10, 18], ["casco", "X", 18, 26]]) &&
      rep.fin[0].get("casco") === h(26);
  });
  intenta("B2", "troceo a 4 h, solo A: partes de 4, 3 y 3 runs; X 0–4, Y 0–6, X 4–7; A acaba en la hora 7", () => {
    const rep = C.repartir([[CASO()[1]]], RANURAS_CASO(), { ahora: 0, chunkMs: h(4) });
    return isDeepStrictEqual(rep.partes.map((p) => [p.runs, p.parte, p.partes, p.pj === X ? "X" : "Y", p.inicio / H, p.fin / H]),
      [[4, 1, 3, "X", 0, 4], [3, 2, 3, "Y", 0, 6], [3, 3, 3, "X", 4, 7]]) && rep.fin[0].get("A") === h(7);
  });
  intenta("B3", "tope de 30 días: sin trocear, ninguna parte de más de una run pasa de 30 días; una sola run, sí", () => {
    const T = (id, runs, porRunH) => ({ id, clase: "fabricacion", runs, profundidad: 0, espera: [], noAntes: 0, dur: (pj, r) => h((pj === 0 ? porRunH : porRunH * 1.5) * r) });
    const rep = C.repartir([[T("largo", 7, 250), T("uno", 1, 1000)]], [{ fabricacion: [0, 0, 0, 0], reaccion: [] }, { fabricacion: [0, 0, 0, 0], reaccion: [] }], { ahora: 0, chunkMs: 0 });
    const largo = rep.partes.filter((p) => p.id === "largo");
    const uno = rep.partes.filter((p) => p.id === "uno");
    return largo.reduce((s, p) => s + p.runs, 0) === 7 && largo.every((p) => p.runs === 1 || p.fin - p.inicio <= h(720)) && largo.length === 4 &&
      uno.length === 1 && uno[0].fin - uno[0].inicio === h(1000);
  });
  intenta("B4", "lo que nadie puede lanzar no se programa, y lo que lo espera tampoco", () => {
    const c = CASO().map((t) => (t.id === "R" ? { ...t, dur: () => null } : t));
    const rep = C.repartir([c], RANURAS_CASO(), { ahora: 0, chunkMs: 0 });
    return rep.sinQuien[0].has("R") && rep.bloqueados[0].has("B") && rep.bloqueados[0].has("casco") && !rep.partes.some((p) => ["R", "B", "casco"].includes(p.id));
  });

  // Posible, con un catálogo inventado: 9200 ← 9201 (3 × 34, sale 1, sin skills), 10 s por run.
  intenta("A11", "posible: lo de fuera — ni de otro trabajo del plan ni cubierto por lo que está en marcha", () => {
    const f = (t) => po.trabajos.find((x) => x.tid === t).cortos.filter((c) => c.deFuera).map((c) => c.tid).sort((a, b) => a - b);
    // Las Plates, en otra estación; el 57456, solo lo sin decidir (el 16661 lo cubre su reacción en
    // marcha); el casco, lo sin decidir y lo de comprar (de las 11 cortas, 8 salen de trabajos del
    // plan y la 21035 la cubre su trabajo en marcha); el 57476, sus 9 de comprar.
    return isDeepStrictEqual(f(21017), [2870]) && isDeepStrictEqual(f(57456), [57454]) &&
      isDeepStrictEqual(f(23913), [57472, 57489]) && f(57476).length === 9 && !f(57476).includes(17317) &&
      isDeepStrictEqual(f(21019), []);
  });
  const IND_P = { 9201: { m: { t: 10, in: [[34, 3]], out: [[9200, 1]], sk: [] } } };
  const posibleMini = (o = {}) => {
    const e = {
      orders: [pedido({ product_type_id: 9200, qty: 5 })], ind: IND_P, tree: null,
      bpByProduct: cuenta.planoPorProducto(IND_P), reactByProduct: reaccion.formulaPorProducto(IND_P),
      owned: new Map([[9201, o.copia ?? { me: 10, te: 0, bpo: true, runs: 0 }]]), vias: new Map(),
      stock: new Map([[34, cubo({ aqui: o.aqui ?? 11, fuera: o.fuera ?? 0 })]]), wip: new Map(), bonosFor: null, timeFor: () => 1, reactBonosFor: null,
      chars: o.pjs ?? [{ character_id: 1, name: "x", levels: {} }], groupOf: () => null, ahora: AHORA,
    };
    const pl = fabPlan(e).objetivos;
    const vivos = o.vivos ?? [];
    const r = R.calcularRanuras(e.chars, vivos);
    return P.calcularPosible(pl, e, e.chars, r, vivos, AHORA).trabajos.find((t) => t.tid === 9200);
  };
  intenta("B5", "posible: las runs posibles no son una regla de tres (ME 10, 3 por run: 5 runs piden 14; con 11 se lanzan 4)", () => {
    const t = posibleMini();
    return t.runs === 5 && t.runsPosibles === 4 && t.grupo === "ya" && t.cortos.length === 1 && t.cortos[0].pide === 14;
  });
  intenta("B6", "posible: con una copia, el tope son las runs que le quedan", () => {
    const t = posibleMini({ aqui: 100, copia: { me: 10, te: 0, bpo: false, runs: 2 } });
    return t.runsPosibles === 2 && t.grupo === "ya";
  });
  intenta("B7", "posible: sin ranura libre nadie lo lanza ya, y se dice quién la libera primero y cuándo", () => {
    const pjs = [{ character_id: 1, name: "x", levels: {} }, { character_id: 2, name: "y", levels: {} }];
    const viv = (j, c, finH, estado = "active") => ({ jobId: j, charId: c, clase: "fabricacion", tid: 1, runs: 1, unidades: 1, fin: AHORA + finH * H, estado });
    const t = posibleMini({ pjs, vivos: [viv(1, 1, 5), viv(2, 2, 3)] });
    const u = posibleMini({ pjs, vivos: [viv(1, 1, 5), viv(2, 2, 3, "ready")] });
    return t.quienYa.length === 0 && isDeepStrictEqual(t.primeroQueLibera, { charId: 2, cuando: AHORA + 3 * H }) &&
      isDeepStrictEqual(u.quienYa.map((x) => x.charId), []) && isDeepStrictEqual(u.primeroQueLibera, { charId: 2, cuando: AHORA });
  });

  intenta("B8", "posible: lo de otra estación no llega — la frase sigue con de dónde sale el resto", () => {
    const t = posibleMini({ aqui: 0, fuera: 5 });
    const u = posibleMini({ aqui: 0, fuera: 20 });
    return t.grupo === "uno" && isDeepStrictEqual(t.donde, { tipo: "traer", enOtraEstacion: 5, enNave: 0, llega: false, resto: { tipo: "comprar" } }) &&
      isDeepStrictEqual(u.donde, { tipo: "traer", enOtraEstacion: 20, enNave: 0, llega: true, resto: null }) && t.cortos[0].deFuera;
  });

  // ---------- C) propiedades sobre el Nyx ----------
  for (const chunkH of [24, 0]) {
    const sufijo = chunkH ? "con 24 h" : "sin trocear";
    const sinFecha = C.calendarioDelPlan(plan, ent, PERSONAJES, VIVOS, { ahora: AHORA, chunkH });
    const entV = entradaF3(CON_SKILL);
    const planV = fabPlan(entV).objetivos;
    const cal = C.calendarioDelPlan(planV, entV, CON_SKILL, VIVOS, { ahora: AHORA, chunkH });
    const piezas = new Map(planV[0].piezas.map((p) => [p.tid, p]));
    intenta("C1", `${sufijo}: ningún personaje tiene a la vez más trabajos de una clase que ranuras, contando los que ya corren`, () => {
      for (const c of CON_SKILL)
        for (const clase of ["fabricacion", "reaccion"]) {
          const total = clase === "fabricacion" ? 1 + (c.levels[3387] ?? 0) + (c.levels[24625] ?? 0) : (c.levels[45746] ?? 0) < 1 ? 0 : 1 + (c.levels[45748] ?? 0) + (c.levels[45749] ?? 0);
          const tramos = [
            ...cal.trabajos.filter((t) => t.charId === c.character_id && t.clase === clase).map((t) => [t.inicio, t.fin]),
            ...VIVOS.filter((v) => v.charId === c.character_id && v.clase === clase).map((v) => [AHORA, v.estado === "ready" || v.fin <= AHORA ? AHORA : v.fin]),
          ].filter(([a, b]) => b > a);
          const ev = tramos.flatMap(([a, b]) => [[a, 1], [b, -1]]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
          let k = 0;
          for (const [, d] of ev) if ((k += d) > total) return false;
        }
      return cal.trabajos.length > 0;
    });
    intenta("C2", `${sufijo}: nada empieza antes de que acaben los trabajos del plan y los que corren que le dan materiales`, () =>
      cal.trabajos.every((t) => {
        const p = piezas.get(t.tid);
        return p.materiales.every((m) => {
          const pm = piezas.get(m.tid);
          if (!pm) return true;
          const suyos = cal.trabajos.filter((x) => x.tid === m.tid).map((x) => x.fin);
          const corren = pm.partesEnMarcha.filter((x) => !x.entregado).map((x) => x.fin);
          return [...suyos, ...corren].every((f) => t.inicio >= f);
        });
      }));
    intenta("C3", `${sufijo}: cada parte la lanza alguien con las skills, con SU duración`, () =>
      cal.trabajos.every((t) => {
        const p = piezas.get(t.tid);
        const r = recetaTrabajo(t.tid, p.via, t.runs, entV);
        const q = quienPuede(r, CON_SKILL.filter((c) => c.character_id === t.charId));
        return q.length === 1 && Math.abs(q[0].seg * 1000 - (t.fin - t.inicio)) < 1e-3;
      }));
    intenta("C4", `${sufijo}: las runs de las partes de cada pieza suman las del plan, y entra toda pieza con runs`, () => {
      const con = planV[0].piezas.filter((p) => p.runs > 0 && (p.via === "fabricar" || p.via === "reaccionar"));
      return con.every((p) => cal.trabajos.filter((t) => t.tid === p.tid).reduce((s, t) => s + t.runs, 0) === p.runs) &&
        new Set(cal.trabajos.map((t) => t.tid)).size === con.length;
    });
    intenta("C5", `${sufijo}: sin la skill, el Capital Core Temperature Regulator no lo lanza nadie y el Nyx se queda sin fecha diciendo por qué`, () => {
      const f = sinFecha.fechas[0];
      return f.fin === null && isDeepStrictEqual(f.nadie, [57487]) && isDeepStrictEqual(f.bloqueadas, [23913]) &&
        !sinFecha.trabajos.some((t) => t.tid === 57487 || t.tid === 23913);
    });
    // ⚠️ DOS COTAS (decidido con RoGiz7, 04-12). Sin trocear, la del brief: cada pieza ENTERA con el
    //   más rápido. Con troceo esa no puede valer: las partes de una pieza corren a la vez en ranuras
    //   distintas (con el Nyx a 24 h la fecha sale en 17,5 días y aquella cota da 25,9). Con troceo,
    //   la misma cadena con la parte MÁS GRANDE de cada pieza, que ninguna ranura puede acortar.
    intenta("C6", `${sufijo}: con la skill, el Nyx tiene fecha: el fin de su casco, y no antes que su cadena más larga con el más rápido (${chunkH ? "la parte más grande de cada pieza" : "cada pieza entera"})`, () => {
      const f = cal.fechas[0];
      const casco = cal.trabajos.filter((t) => t.tid === 23913);
      // La cadena más larga: lo que dura cada pieza con el más rápido, sumado por el camino más largo.
      const rapido = (p) => {
        const runs = chunkH ? Math.max(...cal.trabajos.filter((t) => t.tid === p.tid).map((t) => t.runs)) : p.runs;
        const r = recetaTrabajo(p.tid, p.via, runs, entV);
        return quienPuede(r, CON_SKILL)[0].seg * 1000;
      };
      const memo = new Map();
      const cadena = (tid) => {
        if (memo.has(tid)) return memo.get(tid);
        const p = piezas.get(tid);
        let v = 0;
        if (p && p.runs > 0 && (p.via === "fabricar" || p.via === "reaccionar"))
          v = rapido(p) + Math.max(0, ...p.materiales.map((m) => cadena(m.tid)));
        memo.set(tid, v);
        return v;
      };
      return f.fin != null && casco.length === 1 && f.fin === casco[0].fin && f.fin - AHORA >= cadena(23913) - 1e-3 && f.nadie.length === 0;
    });
  }
  return casos;
}

const SRC = new URL("../src/", import.meta.url);
async function modulos(dir = SRC) {
  const im = (f) => import(new URL(f, dir).href);
  return { R: await im("fabRanuras.ts"), E: await im("fabEnMarcha.ts"), P: await im("fabPosible.ts"), C: await im("fabCalendario.ts") };
}

console.log("A) el caso fijo del Nyx · B) el núcleo y casos pequeños · C) propiedades");
const reales = await modulos();
for (const c of bateria(reales)) ok(c.pasa, `[${c.id}] ${c.nombre}`);

// ---------------------------------------------------------------------------------------------
// Las fechas que da el calendario para el Nyx (variante con fecha): lo que se mira antes de pintarlo.
{
  const entV = entradaF3(CON_SKILL);
  const planV = fabPlan(entV).objetivos;
  console.log("\nEl calendario del Nyx (variante con fecha: el Fabricante A con Hydromagnetic Physics V y Mechanical Engineering V)");
  for (const chunkH of [24, 0]) {
    const cal = reales.C.calendarioDelPlan(planV, entV, CON_SKILL, VIVOS, { ahora: AHORA, chunkH });
    const f = cal.fechas[0];
    const d = (ms) => `${(ms / H / 24).toFixed(2)} d`;
    const porClase = ["fabricacion", "reaccion"].map((k) => {
      const l = cal.trabajos.filter((t) => t.clase === k);
      return `${k}: ${l.length} partes, ${d(l.reduce((s, t) => s + t.fin - t.inicio, 0))} de trabajo, la última acaba a ${d(Math.max(...l.map((t) => t.fin)) - AHORA)}`;
    });
    const casco = cal.trabajos.find((t) => t.tid === 23913);
    console.log(`  · ${chunkH ? "trocear a 24 h" : "sin trocear"}: ${cal.trabajos.length} trabajos; el casco empieza a ${d(casco.inicio - AHORA)} y acaba a ${d(casco.fin - AHORA)}; fecha del Nyx ${d(f.fin - AHORA)}`);
    for (const x of porClase) console.log(`      ${x}`);
    console.log(`      dado por puesto: ${JSON.stringify(f.puesto)}`);
  }
}

// ---------------------------------------------------------------------------------------------
// D) cada cuenta equivocada tumba su caso. Copia de los cuatro módulos (con el cambio en uno) en una
// carpeta temporal; sus otros imports relativos se apuntan a los ficheros de verdad de src/.
const TMP = mkdtempSync(join(tmpdir(), "koru-fabcal-"));
const PROPIOS = ["fabRanuras.ts", "fabEnMarcha.ts", "fabPosible.ts", "fabCalendario.ts"];
let nMut = 0;
async function mutado(fichero, cambios) {
  const dir = join(TMP, String(nMut++));
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir);
  for (const f of PROPIOS) {
    let s = readFileSync(new URL(f, SRC), "utf8").replace(/\r\n/g, "\n");
    if (f === fichero)
      for (const [viejo, nuevo, todas] of cambios) {
        const veces = s.split(viejo).length - 1;
        if (todas ? veces < 1 : veces !== 1) throw new Error(`«${viejo}» sale ${veces} veces en ${f}: el cambio de prueba ya no apunta a nada`);
        s = todas ? s.split(viejo).join(nuevo) : s.replace(viejo, nuevo);
      }
    // Los imports entre los cuatro, a la copia; los demás, a src/.
    s = s.replace(/from "\.\/([^"]+)"/g, (_, g) => (PROPIOS.includes(g) ? `from "./${g}"` : `from "${new URL(g, SRC).href}"`));
    writeFileSync(join(dir, f), s);
  }
  return modulos(pathToFileURL(dir + "/"));
}

const CAMBIOS = [
  // Las del brief, con el caso hecho a mano.
  ["B1", "fabCalendario.ts", "no descontar la ranura ocupada", [["const ini = Math.max(ls[s], listo);", "const ini = Math.max(opt.ahora, listo);"]]],
  ["B1", "fabCalendario.ts", "no esperar a los materiales", [["...t.espera.map((e) => fin.get(e) ?? opt.ahora)", "opt.ahora"]]],
  ["B1", "fabCalendario.ts", "la ranura que antes EMPIEZA en vez de la que antes termina", [["f < mejor.fin ||\n", "ini < mejor.ini ||\n"], ["(f === mejor.fin &&\n                (ini < mejor.ini ||", "(ini === mejor.ini &&\n                (f < mejor.fin ||"]]],
  ["B1", "fabCalendario.ts", "la reacción en ranura de fabricación", [["[t.clase]", ".fabricacion", true]]],
  ["B1", "fabCalendario.ts", "la duración del más rápido para todos", [["const d = t.dur(pj, runs)!;", "const d = minDur(runs);"]]],
  // Más.
  ["B2", "fabCalendario.ts", "trocear con floor", [["Math.ceil(total / opt.chunkMs)", "Math.floor(total / opt.chunkMs)"]]],
  ["B3", "fabCalendario.ts", "sin el tope de 30 días", [["partes = Math.min(t.runs, Math.max(partes, Math.ceil(t.runs / maxRuns)));", ""], ["if (runs > 1 && d > tope) continue;", ""]]],
  ["B4", "fabCalendario.ts", "programar lo que espera a lo que nadie lanza", [["if (t.espera.some((e) => sinQuien.has(e) || bloqueados.has(e))) {", "if (false) {"]]],
  ["C2", "fabCalendario.ts", "sin esperar a los trabajos en marcha de sus materiales", [["noAntes = Math.max(noAntes, finEnMarcha(pm));", ""]]],
  ["C5", "fabCalendario.ts", "fecha aunque nadie pueda lanzar una pieza", [["fin: nadie.length || bloqueadas.length ? null : fin,", "fin,"]]],
  ["A1", "fabRanuras.ts", "un trabajo listo para recoger no ocupa ranura", [[' || t.estado === "ready";', ";"]]],
  ["A1", "fabRanuras.ts", "ranuras de reacción sin Reactions", [["if ((c.levels[REACTIONS_SKILL] ?? 0) < 1) return 0;", ""]]],
  ["A9", "fabRanuras.ts", "sin leer las skills cuenta como cero", [["if (c.levels == null) {", "if (false) {"], ["const levels = c.levels;", "const levels = c.levels ?? {};"]]],
  ["C1", "fabRanuras.ts", "la ranura de un trabajo que corre, libre ya", [['.map((t) => (t.estado === "ready" || t.fin == null || t.fin <= ahora ? ahora : t.fin))', ".map(() => ahora)"]]],
  ["A10", "fabRanuras.ts", "para recoger solo si ESI dice «ready»", [['t.estado === "ready" || (t.estado === "active" && t.fin != null && t.fin <= ahora)', 't.estado === "ready"']]],
  ["A3", "fabEnMarcha.ts", "el siguiente, contando los que están para recoger", [['const corren = filas.filter((f) => f.situacion === "enMarcha");', "const corren = filas;"]]],
  ["A10", "fabEnMarcha.ts", "los entregados, como en marcha", [[".filter(ocupaRanura)", '.filter((t) => ocupaRanura(t) || t.estado === "delivered")']]],
  ["A6", "fabPosible.ts", "comparar con aquí + otra estación + nave", [["const aquiDe = (t: number) => ctx.stock.get(t)?.aqui ?? 0;", "const aquiDe = (t: number) => (ctx.stock.get(t)?.aqui ?? 0) + (ctx.stock.get(t)?.fuera ?? 0) + (ctx.stock.get(t)?.nave ?? 0);"]]],
  ["B5", "fabPosible.ts", "runs posibles con una regla de tres", [["for (let r = p.runs - 1; r >= 1; r--)", "for (let r = Math.floor(p.runs * Math.min(...pideMateriales(p, p.runs, ctx).map((m) => aquiDe(m.tid) / m.qty))); r >= 1; r--)"], ["if (pideMateriales(p, r, ctx).every((m) => aquiDe(m.tid) >= m.qty)) {", "if (true) {"]]],
  ["B6", "fabPosible.ts", "sin el tope de las copias", [["runsPosibles = Math.min(runsPosibles, topeCopia(ctx.owned, p.receta));", ""]]],
  ["B7", "fabPosible.ts", "quién puede ya, sin mirar las ranuras", [[".filter((a) => libres(a.personaje.character_id, clase) > 0)", ""]]],
  ["A7", "fabPosible.ts", "dónde está: lo de comprar antes que lo de otra estación", [["if (c.enOtraEstacion + c.enNave > 0)", 'if (c.via === "comprar") t.donde = { tipo: "comprar" };\n      else if (c.enOtraEstacion + c.enNave > 0)']]],
  ["A11", "fabPosible.ts", "de fuera, también lo que sale de otro trabajo del plan", [["deFuera: !(pm && pm.runs > 0 && despliega(pm.via)) && em.u < m.qty - aqui,", "deFuera: em.u < m.qty - aqui,"]]],
  ["A11", "fabPosible.ts", "de fuera, también lo que cubre lo que está en marcha", [["deFuera: !(pm && pm.runs > 0 && despliega(pm.via)) && em.u < m.qty - aqui,", "deFuera: !(pm && pm.runs > 0 && despliega(pm.via)),"]]],
  ["B8", "fabPosible.ts", "con lo de otra estación que no llega, sin decir de dónde sale el resto", [["resto: llega ? null : pista(c)", "resto: null"]]],
  ["A4", "fabPosible.ts", "la reacción con el mínimo de una por run", [["pide = (base) => Math.ceil(base * runs * fr);", "pide = (base) => Math.max(runs, Math.ceil(base * runs * fr));"]]],
];

console.log("\nD) cada cuenta equivocada tumba su caso");
try {
  for (const [id, fichero, nombre, cambios] of CAMBIOS) {
    let caidos;
    try {
      caidos = bateria(await mutado(fichero, cambios)).filter((c) => !c.pasa).map((c) => c.id);
    } catch (e) {
      ok(false, `${nombre}: ${e.message}`);
      continue;
    }
    ok(caidos.includes(id), `${nombre}: cae [${id}]${caidos.length ? ` (caen ${[...new Set(caidos)].join(", ")})` : " — ¡NO CAE NADA!"}`);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
