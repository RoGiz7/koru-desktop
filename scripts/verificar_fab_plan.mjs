// Comprobador de src/fabPlan.ts: el motor del plan nuevo de Fabricación (fase 1).
//
//   node scripts/verificar_fab_plan.mjs
//
// ★ QUÉ MIRA.
//   A) El caso fijo del Nyx, A LA UNIDAD: 69 piezas más el casco, fila a fila (vía, necesita, aquí,
//      nave, fuera, en marcha, falta, runs; trabajo y «acaba» con tolerancia 1e-6), los recuentos
//      por estado, «como mínimo», quién no puede lanzar qué y «si la hicieras». Las entradas son
//      inventadas (stock, trabajos y personajes); la receta es la del catálogo. Copiadas aquí como
//      literales: el JSON original vive en documentacion/ y no sube.
//      Fase 2: A14 «si la hicieras» de las trece que podrían desplegar (fab-plan-caso-nyx-fase2.json)
//      y A15 `quienPuede`, cuyo primero tiene que dar `trabajoSeg` bit a bit.
//   B) Casos pequeños con un catálogo inventado (typeIDs 9xxx que no existen), uno por regla.
//   C) R15 — con las vías sin tocar, el motor da lo mismo que el plan de hoy (`planOrders`), sobre
//      el catálogo ENTERO: cada producto con plano publicado, con todos sus planos tuyos a ME 10 y
//      con ninguno. Las únicas diferencias admitidas: R3 (una pieza que se fabrica y cuelga de dos
//      padres) y R13 (los productos que se piden a sí mismos). Cualquier otra, cae. La duración del
//      casco, contra el calendario de hoy.
//   D) Que A y B pueden fallar: cada cuenta equivocada (una copia de src/fabPlan.ts con un cambio
//      pequeño, en una carpeta temporal) tiene que tumbar al menos el caso que dice.
//   E) src/fabListas.ts — la lista de la compra y la de mover que usan el resumen y las tablas, sobre
//      el caso del Nyx con precios y volúmenes INVENTADOS: los tipos y su orden, las sumas, lo que
//      va sin precio o sin volumen y el texto que se copia. Y sus cuentas equivocadas, que caen.
//
// Sin historia de git: no la necesita. Sin nombres reales.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as cuenta from "../src/fabCuenta.ts";
import * as reaccion from "../src/fabReaccion.ts";
import * as planHoy from "../src/pedidosPlan.ts";
import * as calHoy from "../src/pedidosCalendario.ts";
import * as planReal from "../src/fabPlan.ts";
import * as listasReal from "../src/fabListas.ts";

let fallos = 0;
let n = 0;
const ok = (c, m) => {
  n++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};
const cerca = (a, b, tol = 1e-6) => typeof a === "number" && typeof b === "number" && Math.abs(a - b) < tol;
const json = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const IR = json("industry_rigs.json");
const IND = json("bp_industry.json");
const TREE = json("bp_tree.json");
const GRUPOS = new Map(json("market_types.json").map((t) => [t.i, t.g]));
const BP_POR_PRODUCTO = cuenta.planoPorProducto(IND);
const REACT_POR_PRODUCTO = reaccion.formulaPorProducto(IND);
const AHORA = Date.UTC(2026, 0, 1);
const H = 3600 * 1000;

// ---------------------------------------------------------------------------------------------
// El caso fijo, copiado del JSON de documentacion/ (fab-plan-caso-nyx.json) como literales.
const NYX = {
  objetivo: {"tid":23913,"qty":1}, seguridad: -0.29,
  fichaFabricar: {"type_id":35827,"rigs":[37181,43705],"has_mfg":true},
  fichaReaccionar: {"type_id":35836,"rigs":[46497],"has_reactor":true},
  // [plano, ME, TE, original, runs]
  planos: [[23914,8,12,0,1],[21010,10,20,1,0],[57493,0,0,1,0],[57490,0,0,1,0],[4316,10,20,1,0],[4313,10,20,1,0],
            [57494,0,0,1,0],[21014,10,20,1,0],[21018,10,20,1,0],[21020,10,20,1,0],[21022,10,20,1,0],[21024,10,20,1,0],
            [21026,10,20,1,0],[21030,10,20,1,0],[21036,10,20,1,0],[21038,10,20,1,0],[24559,10,20,1,0],[24561,10,20,1,0],
            [57492,0,0,1,0],[46167,0,0,1,0],[4315,10,20,1,0],[46181,0,0,1,0],[4314,10,20,1,0],[57513,10,20,1,0],
            [46214,0,0,1,0],[46166,0,0,1,0],[46170,0,0,1,0],[46173,0,0,1,0],[46184,0,0,1,0],[46217,0,0,1,0],
            [46169,0,0,1,0],[46185,0,0,1,0],[57515,10,20,1,0],[57523,10,20,1,0],[57524,10,20,1,0],[57516,10,20,1,0],
            [57526,10,20,1,0],[57520,10,20,1,0],[57517,10,20,1,0],[57518,10,20,1,0],[57521,10,20,1,0],[57522,10,20,1,0]],
  vias: [[57489,"comprar"],[4051,"comprar"],[4246,"comprar"],[4247,"comprar"],[4312,"comprar"],[30303,"comprar"],[30304,"comprar"],[30305,"comprar"],[30306,"comprar"],[30307,"comprar"],[30308,"comprar"],[30309,"comprar"],[30310,"comprar"],[30311,"comprar"],[34,"minar"],[35,"minar"],[36,"minar"],[37,"minar"],[2312,"pi"],[3775,"pi"],[9842,"pi"],[2401,"pi"],[3645,"pi"],[2463,"pi"]],
  aqui: {"34":31000000,"35":96000000,"36":9400000,"37":2100000,"38":610000,"39":95000,"40":61000,"2312":700,"2463":800,"2867":300,"2872":500,"2876":196,"3775":400,"4051":2400,"4246":1150,"4247":6000,"9842":13062,"16633":520000,"16634":410000,"16635":196000,"16636":60000,"16640":10100,"16648":4000,"16659":60000,"21009":44,"21013":9,"21017":12,"21019":40,"21021":87,"21023":87,"21025":20,"21037":44,"24560":44,"57453":40000,"57456":31000,"57457":90000,"57478":520,"57479":120,"57486":346},
  nave: {"36":1000000,"21025":10},
  fuera: {"36":6000000,"2870":120},
  enMarcha: {"16661":[{"units":40000,"finHoras":3.4}],"21017":[{"units":8,"finHoras":6.2}],"21019":[{"units":20,"finHoras":14.5}],"21029":[{"units":60,"finHoras":31}],"21035":[{"units":35,"finHoras":1.2}],"24558":[{"units":30,"finHoras":22.4}],"57476":[{"units":40,"finHoras":9.8}]},
  personajes: [{"3380":5,"3388":5,"3402":5,"11441":5,"11453":5,"11455":5,"22242":5},{"3380":5,"3388":4,"22242":4,"45746":5},{"3380":4,"3388":3,"45746":4}],
};
// [tid, nombre, vía, elegida, estimado, necesita, aquí, nave, fuera, en marcha, falta, runs, trabajo s, acaba h]
const NYX_ESPERADO = [
  [23913,"Nyx","fabricar",0,0,1,0,0,0,0,1,1,1246586.88,620.138752],
  [21009,"Capital Propulsion Engine","fabricar",0,0,44,44,0,0,0,0,0,0,0],
  [21013,"Capital Sensor Cluster","fabricar",0,0,9,9,0,0,0,0,0,0,0],
  [21017,"Capital Armor Plates","fabricar",0,0,44,12,0,0,8,24,24,72528.6912,20.146858666666667],
  [21019,"Capital Capacitor Battery","fabricar",0,0,87,40,0,0,20,27,27,81594.7776,22.665216],
  [21021,"Capital Power Generator","fabricar",0,0,87,87,0,0,0,0,0,0,0],
  [21023,"Capital Shield Emitter","fabricar",0,0,87,87,0,0,0,0,0,0,0],
  [21025,"Capital Jump Drive","fabricar",0,0,87,20,10,0,0,57,57,172255.6416,47.848789333333336],
  [21029,"Capital Drone Bay","fabricar",0,0,217,0,0,0,60,157,157,474458.5215999999,131.79403377777774],
  [21035,"Capital Computer System","fabricar",0,0,35,0,0,0,35,0,0,0,1.2],
  [21037,"Capital Construction Parts","fabricar",0,0,44,44,0,0,0,0,0,0,0],
  [24558,"Capital Ship Maintenance Bay","fabricar",0,0,87,0,0,0,30,57,57,172255.6416,47.848789333333336],
  [24560,"Capital Corporate Hangar Bay","fabricar",0,0,44,44,0,0,0,0,0,0,0],
  [57472,"S-R Trigger Neurolink Conduit","sin",0,0,56,0,0,0,0,56,0,0,0],
  [57476,"Magnetometric-FTL Interlink Communicator","fabricar",0,0,109,0,0,0,40,69,69,208519.98719999997,273.8646186666667],
  [57478,"Auto-Integrity Preservation Seal","fabricar",0,0,692,520,0,0,0,172,58,19718.73792,5.4774272],
  [57486,"Life Support Backup Unit","fabricar",0,0,346,346,0,0,0,0,0,0,0],
  [57487,"Capital Core Temperature Regulator","fabricar",0,0,9,0,0,0,0,9,9,null,271.76855466666666],
  [57489,"Enhanced Neurolink Protection Cell","comprar",1,0,1,0,0,0,0,1,0,0,0],
  [34,"Tritanium","minar",1,0,10540532,10540532,0,0,0,0,0,0,0],
  [35,"Pyerite","minar",1,0,38085637,38085637,0,0,0,0,0,0,0],
  [36,"Mexallon","minar",1,0,10540532,9400000,1000000,140532,0,0,0,0,0],
  [37,"Isogen","minar",1,0,2934572,2100000,0,0,0,834572,0,0,0],
  [38,"Nocxium","comprar",0,0,293484,293484,0,0,0,0,0,0,0],
  [39,"Zydrine","comprar",0,0,149483,95000,0,0,0,54483,0,0,0],
  [40,"Megacyte","comprar",0,0,73929,61000,0,0,0,12929,0,0,0],
  [2312,"Supertensile Plastics","pi",1,0,197,197,0,0,0,0,0,0,0],
  [2463,"Nanites","pi",1,0,197,197,0,0,0,0,0,0,0],
  [2867,"Broadcast Node","comprar",0,0,274,274,0,0,0,0,0,0,0],
  [2868,"Integrity Response Drones","comprar",0,0,210,0,0,0,0,210,0,0,0],
  [2870,"Organic Mortar Applicators","comprar",0,0,102,0,0,102,0,0,0,0,0],
  [2872,"Self-Harmonizing Power Core","comprar",0,0,249,249,0,0,0,0,0,0,0],
  [2876,"Wetware Mainframe","comprar",0,0,126,126,0,0,0,0,0,0,0],
  [17317,"Fermionic Condensates","reaccionar",0,0,2336,0,0,0,0,2336,12,57231.36000000001,23.846400000000003],
  [30303,"Fulleroferrocene","comprar",1,0,38532,0,0,0,0,38532,0,0,0],
  [30304,"PPD Fullerene Fibers","comprar",1,0,11093,0,0,0,0,11093,0,0,0],
  [30305,"Fullerene Intercalated Graphite","comprar",1,0,22769,0,0,0,0,22769,0,0,0],
  [30306,"Methanofullerene","comprar",1,0,11093,0,0,0,0,11093,0,0,0],
  [30307,"Lanthanum Metallofullerene","comprar",1,0,11093,0,0,0,0,11093,0,0,0],
  [30308,"Scandium Metallofullerene","comprar",1,0,7590,0,0,0,0,7590,0,0,0],
  [30309,"Graphene Nanoribbons","comprar",1,0,32694,0,0,0,0,32694,0,0,0],
  [30310,"Carbon-86 Epoxy Resin","comprar",1,0,22185,0,0,0,0,22185,0,0,0],
  [30311,"C3-FTM Acid","comprar",1,0,15179,0,0,0,0,15179,0,0,0],
  [33359,"Photonic Metamaterials","reaccionar",0,0,32694,0,0,0,0,32694,109,519851.52,215.94240000000002],
  [57479,"Core Temperature Regulator","fabricar",0,0,267,120,0,0,0,147,147,222119.11679999996,271.76855466666666],
  [2401,"Chiral Structures","pi",1,0,12438,0,0,0,0,12438,0,0,0],
  [3645,"Water","pi",1,0,12438,0,0,0,0,12438,0,0,0],
  [16655,"Crystallite Alloy","reaccionar",0,0,10613,0,0,0,0,10613,54,257541.12000000002,71.53920000000001],
  [16663,"Caesarium Cadmide","reaccionar",0,0,1169,0,0,0,0,1169,6,28615.680000000004,7.948800000000001],
  [16668,"Dysporite","reaccionar",0,0,1169,0,0,0,0,1169,6,28615.680000000004,7.948800000000001],
  [17769,"Fluxed Condensates","reaccionar",0,0,1169,0,0,0,0,1169,6,28615.680000000004,7.948800000000001],
  [17960,"Prometium","reaccionar",0,0,1169,0,0,0,0,1169,6,28615.680000000004,7.948800000000001],
  [33336,"Thulium Hafnite","reaccionar",0,0,10613,0,0,0,0,10613,54,257541.12000000002,71.53920000000001],
  [57456,"Pressurized Oxidizers","reaccionar",0,0,62188,31000,0,0,0,31188,156,744007.68,210.0688],
  [57457,"Reinforced Carbon Fiber","reaccionar",0,0,89925,89925,0,0,0,0,0,0,0],
  [16640,"Cobalt","comprar",0,0,5258,5258,0,0,0,0,0,0,0],
  [16643,"Cadmium","comprar",0,0,6428,0,0,0,0,6428,0,0,0],
  [16646,"Mercury","comprar",0,0,585,0,0,0,0,585,0,0,0],
  [16647,"Caesium","comprar",0,0,585,0,0,0,0,585,0,0,0],
  [16648,"Hafnium","comprar",0,0,5258,4000,0,0,0,1258,0,0,0],
  [16650,"Dysprosium","comprar",0,0,585,0,0,0,0,585,0,0,0],
  [16651,"Neodymium","comprar",0,0,585,0,0,0,0,585,0,0,0],
  [16652,"Promethium","comprar",0,0,585,0,0,0,0,585,0,0,0],
  [16653,"Thulium","comprar",0,0,5843,0,0,0,0,5843,0,0,0],
  [16659,"Carbon Polymers","reaccionar",0,0,30377,30377,0,0,0,0,0,0,0],
  [16661,"Sulfuric Acid","reaccionar",0,0,30377,0,0,0,30377,0,0,0,3.4],
  [57454,"Oxy-Organic Solvents","sin",0,0,152,0,0,0,0,152,0,0,0],
  [4246,"Hydrogen Fuel Block","comprar",1,0,263,263,0,0,0,0,0,0,0],
  [4247,"Helium Fuel Block","comprar",1,0,352,352,0,0,0,0,0,0,0],
  [4312,"Oxygen Fuel Block","comprar",1,0,621,0,0,0,0,621,0,0,0],
];
const NYX_COMO_MINIMO_H = 620.138752;
// materiales: [tid, pide, libre, faltaría]
const NYX_SI_LA_HICIERAS = {
  57454: {"como":"reaccionar","runs":16,"runsConLoQueTienes":0,"materiales":[[4312,78,0,78],[16633,31156,520000,0],[16634,31156,410000,0]]},
  57472: {"como":"fabricar","runs":56,"runsConLoQueTienes":0,"materiales":[[57456,527,0,527],[57457,527,75,452],[57461,2106,0,2106],[57468,56,0,56]]},
};
// Fase 2 (1a): «si la hicieras» de TODA pieza que podría desplegar y no despliega y a la que le
// falta algo: las dos sin decidir y once con otra vía (comprar). `via` es la de la pieza; `tuyo` y
// `me`, los del plano o la fórmula con que se haría. Del caso fijo fab-plan-caso-nyx-fase2.json.
const NYX_SI_LA_HICIERAS_F2 = {
  4312: {"como":"fabricar","via":"comprar","tuyo":true,"me":10,"runs":16,"runsConLoQueTienes":0,"materiales":[[9848,16,0,16],[44,55,0,55],[3689,55,0,55],[9832,122,0,122],[16275,271,0,271],[3683,298,0,298],[16272,2302,0,2302],[16273,4739,0,4739],[17887,6092,0,6092]]},
  30303: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":39,"runsConLoQueTienes":0,"materiales":[[4312,190,0,190],[30371,3798,0,3798],[30370,7595,0,7595],[34,37971,20459468,0]]},
  30304: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":45,"runsConLoQueTienes":0,"materiales":[[4246,220,887,0],[30371,4382,0,4382],[30370,13144,0,13144],[35,35050,57914363,0]]},
  30305: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":190,"runsConLoQueTienes":0,"materiales":[[4246,925,887,38],[30371,18499,0,18499],[30372,18499,0,18499],[36,110991,5859468,0]]},
  30306: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":70,"runsConLoQueTienes":0,"materiales":[[4246,341,887,0],[30372,6816,0,6816],[30373,6816,0,6816],[37,20446,0,20446]]},
  30307: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":93,"runsConLoQueTienes":0,"materiales":[[4312,453,0,453],[30372,9055,0,9055],[30374,9055,0,9055],[38,18109,316516,0]]},
  30308: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":48,"runsConLoQueTienes":0,"materiales":[[4247,234,5648,0],[39,1169,0,1169],[30373,4674,0,4674],[30375,4674,0,4674]]},
  30309: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":273,"runsConLoQueTienes":0,"materiales":[[4051,1329,2400,0],[30375,26580,0,26580],[30376,26580,0,26580],[38,106318,316516,0]]},
  30310: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":139,"runsConLoQueTienes":0,"materiales":[[4051,677,2400,0],[39,4060,0,4060],[30376,13534,0,13534],[30377,13534,0,13534]]},
  30311: {"como":"reaccionar","via":"comprar","tuyo":false,"me":0,"runs":152,"runsConLoQueTienes":0,"materiales":[[4247,740,5648,0],[40,11839,0,11839],[30374,14799,0,14799],[30378,14799,0,14799]]},
  57454: {"como":"reaccionar","via":"sin","tuyo":false,"me":0,"runs":16,"runsConLoQueTienes":0,"materiales":[[4312,78,0,78],[16633,31156,520000,0],[16634,31156,410000,0]]},
  57472: {"como":"fabricar","via":"sin","tuyo":false,"me":0,"runs":56,"runsConLoQueTienes":0,"materiales":[[57456,527,0,527],[57457,527,75,452],[57461,2106,0,2106],[57468,56,0,56]]},
  57489: {"como":"fabricar","via":"comprar","tuyo":true,"me":10,"runs":1,"runsConLoQueTienes":0,"materiales":[[57442,9,0,9],[57444,9,0,9],[57451,9,0,9],[57483,9,0,9],[57449,17,0,17],[57482,64,0,64],[57458,127,0,127],[2346,2539,0,2539],[9842,12692,13062,0]]},
};
// ---------------------------------------------------------------------------------------------

const ficha = (f) => ({
  id: 1, structure_id: null, name: "prueba", system_id: 1, has_mfg: false, has_lab: false, has_reactor: false,
  rigs: [], tax: null, tax_by_activity: "", services: "", eligible: true, source: "manual", notes: null, type_id: null, ...f,
});
const pedido = (o) => ({
  id: 1, client_name: "cliente", client_char_id: null, product_type_id: 9000, product_name: "x", qty: 1,
  due_date: null, price: null, priority: 0, status: "pending", note: null, ...o,
});
const cubo = (o = {}) => ({ aqui: 0, nave: 0, fuera: 0, montado: 0, ensambladas: 0, recuperacion: 0, ...o });

/** Las entradas del Nyx. `extra` añade stock que NO cuenta (montado, ensambladas, recuperación). */
function entradaNyx(extra = new Map()) {
  const stock = new Map();
  for (const k of ["aqui", "nave", "fuera"])
    for (const [t, q] of Object.entries(NYX[k])) {
      const s = stock.get(+t) ?? cubo();
      s[k] += q;
      stock.set(+t, s);
    }
  for (const [t, o] of extra) stock.set(t, { ...(stock.get(t) ?? cubo()), ...o });
  const ff = ficha(NYX.fichaFabricar);
  const fr = ficha(NYX.fichaReaccionar);
  return {
    orders: [pedido({ product_type_id: NYX.objetivo.tid, qty: NYX.objetivo.qty })],
    ind: IND, tree: TREE, bpByProduct: BP_POR_PRODUCTO, reactByProduct: REACT_POR_PRODUCTO,
    owned: new Map(NYX.planos.map(([bp, me, te, bpo, runs]) => [bp, { me, te, bpo: !!bpo, runs }])),
    vias: new Map(NYX.vias), stock,
    wip: new Map(Object.entries(NYX.enMarcha).map(([t, l]) => [+t, l.map((x) => ({ units: x.units, fin: AHORA + x.finHoras * H }))])),
    bonosFor: cuenta.makeBonosFor(ff, IR, NYX.seguridad, true),
    timeFor: cuenta.makeTimeFor(ff, IR, NYX.seguridad),
    reactBonosFor: reaccion.makeReactBonosFor(fr, IR, NYX.seguridad, true),
    chars: NYX.personajes.map((levels) => ({ levels })), groupOf: (t) => GRUPOS.get(t) ?? null, ahora: AHORA,
  };
}

// Catálogo inventado (typeIDs que no existen). 34/35 son tritanio y pirita; 16633, un gas de luna.
//   9000 casco      ← 9100: 1 × 9001 + 1 × 9002 + 10 × 34, sale 1 · pide Industry I · 100 s
//   9001 parte A    ← 9101: 1 × 9003 + 5 × 34, sale 1 · 50 s
//   9002 parte B    ← 9102: 1 × 9003 + 5 × 35, sale 1 · 70 s
//   9003 componente ← 9103: 4 × 34, sale 3 · 30 s           (cuelga de dos padres: R3)
//   9004 reacción   ← fórmula 9104: 100 × 16633, salen 10 · pide Reactions I · 3.600 s
//   9005 ciclo      ← 9105: 1 × 9005 + 1 × 34, sale 1         (se pide a sí misma: R13)
//   9006 sin plano  ← 9106: 7 × 34 + 3 × 35, sale 1
//   9007 producto   ← 9107: 2 × 9006 + 5 × 9004, sale 1
//   9010 sin receta (se compra)
const MINI = {
  9100: { m: { t: 100, in: [[9001, 1], [9002, 1], [34, 10]], out: [[9000, 1]], sk: [[3380, 1]] } },
  9101: { m: { t: 50, in: [[9003, 1], [34, 5]], out: [[9001, 1]], sk: [] } },
  9102: { m: { t: 70, in: [[9003, 1], [35, 5]], out: [[9002, 1]], sk: [] } },
  9103: { m: { t: 30, in: [[34, 4]], out: [[9003, 3]], sk: [] } },
  9104: { r: { t: 3600, in: [[16633, 100]], out: [[9004, 10]], sk: [[45746, 1]] } },
  9105: { m: { t: 10, in: [[9005, 1], [34, 1]], out: [[9005, 1]], sk: [] } },
  9106: { m: { t: 10, in: [[34, 7], [35, 3]], out: [[9006, 1]], sk: [] } },
  9107: { m: { t: 10, in: [[9006, 2], [9004, 5]], out: [[9007, 1]], sk: [] } },
};
const BPO = { me: 0, te: 0, bpo: true, runs: 0 };
const mini = (o) => ({
  orders: [pedido({})], ind: MINI, tree: null, bpByProduct: cuenta.planoPorProducto(MINI), reactByProduct: reaccion.formulaPorProducto(MINI),
  owned: new Map(), vias: new Map(), stock: new Map(), wip: new Map(), bonosFor: null, timeFor: () => 1, reactBonosFor: null,
  chars: [{ levels: { 3380: 5, 45746: 5 } }], groupOf: () => null, ahora: AHORA, ...o,
});
const pz = (obj, tid) => obj.piezas.find((p) => p.tid === tid);
const PIEZA_CAMPOS = ["via", "viaElegida", "estimado", "necesita", "aqui", "nave", "fuera", "enMarcha", "falta", "runs"];

function bateria(F) {
  const casos = [];
  const caso = (id, nombre, pasa) => casos.push({ id, nombre, pasa: !!pasa });
  const intenta = (id, nombre, f) => {
    try {
      caso(id, nombre, f());
    } catch (e) {
      caso(id, `${nombre} — revienta: ${e.message}`, false);
    }
  };

  // ---------- A) el caso fijo ----------
  let nyx = null;
  try {
    nyx = F.fabPlan(entradaNyx()).objetivos[0];
  } catch (e) {
    caso("A0", `el caso del Nyx — revienta: ${e.message}`, false);
  }
  const malas = [];
  if (nyx) {
    for (const [tid, nom, via, eleg, est, ...num] of NYX_ESPERADO) {
      const p = pz(nyx, tid);
      const x = { via, viaElegida: !!eleg, estimado: !!est };
      ["necesita", "aqui", "nave", "fuera", "enMarcha", "falta", "runs"].forEach((k, i) => (x[k] = num[i]));
      const [trab, acabaH] = num.slice(7);
      if (!p) {
        malas.push(`${tid} ${nom}: no sale`);
        continue;
      }
      const d = PIEZA_CAMPOS.filter((k) => p[k] !== x[k]).map((k) => `${k} ${p[k]} ≠ ${x[k]}`);
      if (trab == null ? p.trabajoSeg != null : !cerca(p.trabajoSeg, trab)) d.push(`trabajo ${p.trabajoSeg} ≠ ${trab}`);
      if (!cerca(p.acabaSeg / 3600, acabaH)) d.push(`acaba ${p.acabaSeg / 3600} ≠ ${acabaH}`);
      if (d.length) malas.push(`${tid} ${nom}: ${d.join(", ")}`);
    }
    caso("A1", `las 70 filas del Nyx, a la unidad${malas.length ? ` — ${malas.length} mal: ${malas.slice(0, 3).join(" · ")}` : ""}`,
      malas.length === 0 && nyx.piezas.length === NYX_ESPERADO.length);
    caso("A2", "mismo orden que el esperado (profundidad, y dentro typeID)",
      isDeepStrictEqual(nyx.piezas.map((p) => p.tid), NYX_ESPERADO.map((r) => r[0])));
    const est = {};
    for (const p of nyx.piezas) est[p.estado] = (est[p.estado] ?? 0) + 1;
    caso("A3", "22 cubiertas, 2 esperando, 44 con falta (casco incluido), 2 sin decidir",
      isDeepStrictEqual(est, { falta: 44, cubierto: 22, esperando: 2, sin: 2 }) && pz(nyx, 23913).estado === "falta" &&
      pz(nyx, 57472).estado === "sin" && pz(nyx, 57454).estado === "sin");
    caso("A4", "como mínimo, 620,14 h", cerca(nyx.comoMinimoSeg / 3600, NYX_COMO_MINIMO_H) && nyx.comoMinimoSeg / 3600 > 620.135);
    const ccr = pz(nyx, 57487);
    caso("A5", "Capital Core Temperature Regulator: nadie puede lanzarlo; pide Advanced Industry V, Hydromagnetic Physics V y Mechanical Engineering V",
      ccr?.trabajoSeg === null && isDeepStrictEqual(ccr.pideSkills, [[3388, 5], [11443, 5], [11452, 5]]) && nyx.sinLanzar === 1);
    // ⚠️ Desde la fase 2 el mapa tiene más entradas y dos campos más (A14): A6 mira lo mismo que
    //   miraba, las dos sin decidir con sus campos de la fase 1, sin cambiar ningún número esperado.
    const sl = Object.fromEntries(
      [...nyx.siLaHicieras]
        .filter(([t]) => pz(nyx, t)?.via === "sin")
        .map(([t, s]) => [t, { como: s.como, runs: s.runs, runsConLoQueTienes: s.runsConLoQueTienes, materiales: s.materiales.map((m) => [m.tid, m.pide, m.libre, m.faltaria]) }]),
    );
    caso("A6", "«si la hicieras» de las dos sin decidir, exacto (libre: solo stock físico)",
      isDeepStrictEqual(sl, NYX_SI_LA_HICIERAS));
    // Las cinco filas con la cuenta a mano del brief, explícitas.
    const f = (t) => pz(nyx, t) ?? {};
    caso("A7", "Capital Armor Plates 44 · aquí 12 · en marcha 8 · faltan 24 → 24 runs · ≈72.529 s",
      f(21017).necesita === 44 && f(21017).aqui === 12 && f(21017).enMarcha === 8 && f(21017).runs === 24 && Math.round(f(21017).trabajoSeg) === 72529);
    caso("A8", "Auto-Integrity Preservation Seal 692 · aquí 520 · faltan 172 → 58 runs, sobran 2",
      f(57478).necesita === 692 && f(57478).falta === 172 && f(57478).runs === 58 && f(57478).sobra === 2);
    caso("A9", "Capital Jump Drive 87: 20 aquí, 10 dentro de una nave, faltan 57",
      f(21025).necesita === 87 && f(21025).aqui === 20 && f(21025).nave === 10 && f(21025).falta === 57);
    caso("A10", "Mexallon 10.540.532: 9.400.000 aquí, 1.000.000 nave, 140.532 fuera, falta 0",
      f(36).necesita === 10540532 && f(36).aqui === 9400000 && f(36).nave === 1000000 && f(36).fuera === 140532 && f(36).falta === 0);
    caso("A11", "Pressurized Oxidizers 62.188: 31.000 aquí, faltan 31.188 → 156 runs · ≈744.008 s",
      f(57456).necesita === 62188 && f(57456).aqui === 31000 && f(57456).runs === 156 && Math.round(f(57456).trabajoSeg) === 744008);
    caso("A12", "etapas: el casco, 18 componentes, la materia por familias (minerales, luna, planetología)",
      f(23913).etapa === "casco" && nyx.piezas.filter((p) => p.etapa === "componente").length === 18 &&
      f(57479).etapa === "intermedia" && f(57456).etapa === "reaccion" && f(36).familia === "minerales" &&
      f(16640).familia === "luna" && f(2312).familia === "planetologia" && f(38).etapa === "materia" &&
      // R11 al pie de la letra: el bloque de combustible tiene plano publicado, así que es
      // «intermedia» aunque su vía sea comprar. (Dicho a RoGiz7: ¿debería ir a materia prima?)
      f(4312).etapa === "intermedia" && f(4312).via === "comprar");
  }
  // A13 · Lo que no cuenta no cuenta: con montados, naves ensambladas y cosas en recuperación
  //       añadidos, el plan sale idéntico, y lo de más va a `noCuenta`.
  intenta("A13", "con stock montado, ensamblado y en recuperación añadido, el plan del Nyx no se mueve", () => {
    const r = F.fabPlan(entradaNyx(new Map([[21017, { montado: 30 }], [36, { recuperacion: 5e6 }], [57456, { ensambladas: 9999 }]]))).objetivos[0];
    const resumen = (o) => o.piezas.map((p) => PIEZA_CAMPOS.map((k) => p[k]));
    return nyx && isDeepStrictEqual(resumen(r), resumen(nyx)) && isDeepStrictEqual(pz(r, 21017).noCuenta, { montado: 30, ensambladas: 0, recuperacion: 0 });
  });

  // A14 · Fase 2 (1a): «si la hicieras» también de las que tienen plano o fórmula y otra vía. Las
  //       trece, exactas: la vía de la pieza, si la receta es tuya y con qué ME, runs, para cuántas
  //       llega y cada material.
  if (nyx) {
    const sl2 = Object.fromEntries(
      [...nyx.siLaHicieras].map(([t, s]) => [t, { como: s.como, via: pz(nyx, t)?.via, tuyo: s.tuyo, me: s.me, runs: s.runs, runsConLoQueTienes: s.runsConLoQueTienes, materiales: s.materiales.map((m) => [m.tid, m.pide, m.libre, m.faltaria]) }]),
    );
    caso("A14", "«si la hicieras» de las trece que podrían desplegar y no despliegan, exacto (Oxygen Fuel Block a ME 10, tuyo)",
      isDeepStrictEqual(sl2, NYX_SI_LA_HICIERAS_F2));
  }
  // A15 · Fase 2 (1b): `quienPuede`. Para cada pieza con runs, el primero da trabajoSeg BIT A BIT;
  //       sin nadie apto, vacío. Y sirve para la receta que la pieza NO usa (la de «si la hicieras»).
  intenta("A15", "quién puede: el primero da trabajoSeg exacto en las 70 piezas; vacío donde nadie puede; ordenado; vale para «si la hicieras»", () => {
    if (!nyx) return false;
    const ent = entradaNyx();
    let todas = true;
    let conRuns = 0;
    for (const p of nyx.piezas) {
      if (p.runs <= 0) continue;
      conRuns++;
      const q = F.quienPuede(F.recetaTrabajo(p.tid, p.via, p.runs, ent), ent.chars);
      if (p.trabajoSeg == null ? q.length !== 0 : !(q.length > 0 && q[0].seg === p.trabajoSeg)) todas = false;
      for (let i = 1; i < q.length; i++) if (q[i].seg < q[i - 1].seg) todas = false;
    }
    // Capital Armor Plates pide Capital Ship Construction I (22242): la pueden los dos primeros, no
    // el tercero, y el primero (Industry V, Advanced Industry V) es el más rápido. La Oxy-Organic
    // (sin decidir, se haría reaccionando) solo los dos con Reactions, el de nivel 5 primero.
    const plates = F.quienPuede(F.recetaTrabajo(21017, "fabricar", 24, ent), ent.chars);
    const s = nyx.siLaHicieras.get(57454);
    const oxy = F.quienPuede(F.recetaTrabajo(57454, s.como, s.runs, ent), ent.chars);
    return todas && conRuns > 10 && plates.length === 2 && plates[0].personaje === ent.chars[0] && plates[1].personaje === ent.chars[1] &&
      oxy.length === 2 && oxy[0].personaje.levels[45746] === 5 && oxy[1].personaje.levels[45746] === 4 && oxy[0].seg < oxy[1].seg;
  });

  // ---------- B) casos pequeños ----------
  const todos = new Map([[9100, BPO], [9101, BPO], [9102, BPO], [9103, BPO]]);
  // B1 · R3: el componente cuelga de A y de B, que piden 1 cada uno. Agregado: 2 → 1 run (sobra 1).
  //      Por ramas serían 2 runs. El tritanio, una sola cuenta: 10 + 5 + 4 = 19.
  intenta("B1", "R3: una pieza que cuelga de dos padres se procesa una vez con la demanda sumada (2 → 1 run)", () => {
    const o = F.fabPlan(mini({ owned: todos })).objetivos[0];
    return pz(o, 9003).necesita === 2 && pz(o, 9003).runs === 1 && pz(o, 9003).sobra === 1 && pz(o, 34).necesita === 19 &&
      isDeepStrictEqual(pz(o, 9003).pedidaPor, [{ tid: 9001, qty: 1 }, { tid: 9002, qty: 1 }]);
  });
  // B2 · R5/P9: lo que sobra de la última run cubre al objetivo siguiente… pero no es «libre».
  intenta("B2", "el sobrante vuelve al stock para el objetivo siguiente, y no cuenta como libre", () => {
    const r = F.fabPlan(mini({
      orders: [pedido({ id: 1, product_type_id: 9003, qty: 2, priority: 1 }), pedido({ id: 2, product_type_id: 9003, qty: 1 })],
      owned: new Map([[9103, BPO]]), stock: new Map([[34, cubo({ aqui: 100 })]]),
    }));
    const solo = F.fabPlan(mini({ orders: [pedido({ product_type_id: 9003, qty: 2 })], owned: new Map([[9103, BPO]]), stock: new Map([[34, cubo({ aqui: 100 })]]) }));
    const [a, b] = r.objetivos;
    return pz(a, 9003).runs === 1 && pz(b, 9003).aqui === 1 && pz(b, 9003).runs === 0 && pz(b, 9003).estado === "cubierto" &&
      r.libre.get(34) === 96 && !solo.libre.has(9003) && solo.libre.get(34) === 96;
  });
  // B3 · R13: el 9005 se pide a sí mismo. Se fabrica una vez; lo que pide el ciclo no se despliega:
  //      es falta de la misma pieza, marcada.
  intenta("B3", "R13: un tipo que se pide a sí mismo no se despliega otra vez; se marca y va a falta", () => {
    const o = F.fabPlan(mini({ orders: [pedido({ product_type_id: 9005 })], owned: new Map([[9105, BPO]]) })).objetivos[0];
    const p = pz(o, 9005);
    return o.piezas.length === 2 && p.ciclo && p.runs === 1 && p.necesita === 2 && p.falta === 2 && pz(o, 34).necesita === 1;
  });
  // B4 · R2/R5/R6/R7: vías guardadas. «fabricar» sin plano tuyo → despliega a ME 0, «estimado».
  //      «reaccionar» con fórmula (no tuya) → despliega, sin reactor: factor 1, marcado. Una vía
  //      inválida (reaccionar el tritanio) se ignora. «traer» se respeta y no despliega.
  intenta("B4", "vías guardadas: fabricar sin plano (ME 0, estimado), reaccionar sin reactor, inválida ignorada, traer respetada", () => {
    const o = F.fabPlan(mini({
      orders: [pedido({ product_type_id: 9007 })], owned: new Map([[9107, BPO]]),
      vias: new Map([[9006, "fabricar"], [9004, "reaccionar"], [34, "reaccionar"], [35, "traer"]]),
    })).objetivos[0];
    const [p6, p4, t, py] = [pz(o, 9006), pz(o, 9004), pz(o, 34), pz(o, 35)];
    return p6.via === "fabricar" && p6.viaElegida && p6.estimado && p6.me === 0 && p6.runs === 2 && t.necesita === 14 &&
      t.via === "comprar" && !t.viaElegida && py.via === "traer" && py.viaElegida && py.runs === 0 && py.necesita === 6 &&
      p4.via === "reaccionar" && p4.sinReactor && p4.runs === 1 && pz(o, 16633).necesita === 100;
  });
  // B5 · R2 por defecto: sin vía guardada, una pieza fabricable sin plano tuyo y una reacción sin
  //      fórmula tuya quedan «sin decidir» y no despliegan; R8 cuenta lo que pedirían.
  intenta("B5", "por defecto: sin plano o fórmula tuyos, «sin decidir», sin desplegar, con su «si la hicieras»", () => {
    const o = F.fabPlan(mini({
      orders: [pedido({ product_type_id: 9007 })], owned: new Map([[9107, BPO]]), stock: new Map([[34, cubo({ aqui: 20 })]]),
    })).objetivos[0];
    const s6 = o.siLaHicieras.get(9006);
    return pz(o, 9006).via === "sin" && pz(o, 9006).estado === "sin" && pz(o, 9004).via === "sin" && !pz(o, 34) &&
      isDeepStrictEqual({ como: s6.como, runs: s6.runs, runsConLoQueTienes: s6.runsConLoQueTienes, materiales: s6.materiales }, { como: "fabricar", runs: 2, runsConLoQueTienes: 0, materiales: [{ tid: 34, pide: 14, libre: 20, faltaria: 0 }, { tid: 35, pide: 6, libre: 0, faltaria: 6 }] }) &&
      o.siLaHicieras.get(9004)?.como === "reaccionar" && o.siLaHicieras.get(9004).materiales[0].pide === 100;
  });
  // B6 · R4: asignados a este pedido → aquí → nave → fuera → en marcha sin dueño → falta.
  intenta("B6", "R4: asignado 1, aquí 2, nave 3, fuera 4, en marcha sin dueño 5, falta 1 (de 16); de 4, aquí antes que nave", () => {
    const o = F.fabPlan(mini({
      orders: [pedido({ id: 7, product_type_id: 9010, qty: 16 })],
      stock: new Map([[9010, cubo({ aqui: 2, nave: 3, fuera: 4 })]]),
      wip: new Map([[9010, [{ units: 5, fin: AHORA + 2 * H }, { units: 1, fin: AHORA + 9 * H, owner: 7 }]]]),
    })).objetivos[0];
    const p = pz(o, 9010);
    // Con una demanda que no lo gasta todo se ve el orden: 4 = 1 asignado + 2 aquí + 1 de la nave.
    const q = pz(F.fabPlan(mini({
      orders: [pedido({ id: 7, product_type_id: 9010, qty: 4 })],
      stock: new Map([[9010, cubo({ aqui: 2, nave: 3, fuera: 4 })]]),
      wip: new Map([[9010, [{ units: 5, fin: AHORA + 2 * H }, { units: 1, fin: AHORA + 9 * H, owner: 7 }]]]),
    })).objetivos[0], 9010);
    return p.aqui === 2 && p.nave === 3 && p.fuera === 4 && p.enMarcha === 6 && p.falta === 1 && p.via === "comprar" &&
      isDeepStrictEqual(p.partesEnMarcha.map((x) => x.units), [1, 5]) && cerca(p.acabaSeg, 9 * 3600) &&
      q.enMarcha === 1 && q.aqui === 2 && q.nave === 1 && q.fuera === 0;
  });
  // B7 · R1: un pedido listo aparta su producto; uno entregado, no.
  intenta("B7", "R1: un pedido listo aparta su producto; uno entregado no", () => {
    const con = (status) => F.fabPlan(mini({
      orders: [pedido({ id: 1, product_type_id: 9010, qty: 2, status }), pedido({ id: 2, product_type_id: 9010, qty: 2 })],
      stock: new Map([[9010, cubo({ aqui: 3 })]]),
    })).objetivos[0];
    const l = con("ready");
    const e = con("delivered");
    return l.order.id === 2 && pz(l, 9010).aqui === 1 && pz(l, 9010).falta === 1 && pz(e, 9010).aqui === 2;
  });
  // B8 · R9/R10: el apto más rápido (Industry V: 0,8); el casco espera a su rama más lenta:
  //      9002 (70 × 0,8 = 56) + 9003 (30 × 0,8 = 24) = 80; casco 100 × 0,8 = 80 → 160 s.
  //      Sin nadie con Industry I, el casco no tiene duración y dice qué pide; cuenta 0.
  intenta("B8", "R9/R10: el apto más rápido; acaba = su rama más lenta + lo suyo (160 s); sin apto, sin duración", () => {
    const o = F.fabPlan(mini({ owned: todos, chars: [{ levels: { 3380: 1 } }, { levels: { 3380: 5 } }] })).objetivos[0];
    const nadie = F.fabPlan(mini({ owned: todos, chars: [{ levels: {} }] })).objetivos[0];
    return cerca(pz(o, 9000).trabajoSeg, 80) && cerca(o.comoMinimoSeg, 160) && o.sinLanzar === 0 &&
      pz(nadie, 9000).trabajoSeg === null && isDeepStrictEqual(pz(nadie, 9000).pideSkills, [[3380, 1]]) &&
      nadie.sinLanzar === 1 && cerca(nadie.comoMinimoSeg, 70 + 30);
  });
  // B9 · Copias: la de 1 run se la lleva el primer objetivo; el segundo se despliega igual y se marca.
  intenta("B9", "una copia de 1 run y dos objetivos: el segundo sale marcado (necesita 1, quedan 0)", () => {
    const r = F.fabPlan(mini({
      orders: [pedido({ id: 1, product_type_id: 9003, qty: 3, priority: 1 }), pedido({ id: 2, product_type_id: 9003, qty: 3 })],
      owned: new Map([[9103, { me: 0, te: 0, bpo: false, runs: 1 }]]),
    }));
    const [a, b] = r.objetivos;
    return pz(a, 9003).shortRuns === null && isDeepStrictEqual(pz(b, 9003).shortRuns, { need: 1, have: 0 }) && pz(b, 9003).runs === 1;
  });
  // B10 · R14: todos juntos suma por tipo.
  intenta("B10", "R14: la suma por tipo de todos los objetivos", () => {
    const r = F.fabPlan(mini({
      orders: [pedido({ id: 1, product_type_id: 9010, qty: 4, priority: 1 }), pedido({ id: 2, product_type_id: 9010, qty: 3 })],
      stock: new Map([[9010, cubo({ aqui: 5 })]]),
    }));
    const t = r.total.get(9010);
    return t.necesita === 7 && t.aqui === 5 && t.falta === 2 && t.objetivos === 2;
  });
  // B11 · R11: las familias son los MISMOS grupos de mercado que usa Pedidos para minar y PI.
  intenta("B11", "R11: los grupos de las familias son los de pedidosObtencion.tsx (GRUPOS_MINAR y GRUPOS_PI)", () => {
    const src = readFileSync(new URL("../src/pedidosObtencion.tsx", import.meta.url), "utf8");
    const set = (nom) => {
      const m = new RegExp(`const ${nom} = new Set\\(\\[([^\\]]*)\\]\\)`).exec(src);
      if (!m) throw new Error(`no encuentro ${nom} en pedidosObtencion.tsx`);
      return m[1].split(",").map((x) => Number(x.trim())).sort((a, b) => a - b);
    };
    const g = F.GRUPOS_FAMILIA;
    const minar = [...g.minerales, ...g.luna, ...g.hielo, ...g.gas].sort((a, b) => a - b);
    return isDeepStrictEqual(minar, set("GRUPOS_MINAR")) && isDeepStrictEqual([...g.planetologia].sort((a, b) => a - b), set("GRUPOS_PI")) &&
      F.familiaDe(1857) === "minerales" && F.familiaDe(501) === "luna" && F.familiaDe(1033) === "hielo" &&
      F.familiaDe(983) === "gas" && F.familiaDe(1335) === "planetologia" && F.familiaDe(null) === "otros";
  });
  // B12 · «Todos juntos» en pantalla: el componente 9003 es intermedia del primer objetivo (la nave)
  //       y casco del segundo. Junto: va con los cascos, suma 2 + 2, y el estado sale de lo sumado.
  intenta("B12", "todos juntos: suma por tipo, la etapa más alta, el estado con lo sumado", () => {
    const r = F.fabPlan(mini({
      orders: [pedido({ id: 1, product_type_id: 9000, priority: 1 }), pedido({ id: 2, product_type_id: 9003, qty: 2 })],
      owned: todos,
    }));
    const j = F.juntarObjetivos(r.objetivos);
    const c = j.find((p) => p.tid === 9003);
    return pz(r.objetivos[0], 9003).etapa === "intermedia" && c.etapa === "casco" && c.necesita === 4 && c.aqui === 1 &&
      c.falta === 3 && c.runs === 2 && c.estado === "falta" && j.filter((p) => p.tid === 9003).length === 1 &&
      j.find((p) => p.tid === 34).necesita === r.total.get(34).necesita &&
      juntoTrasCubierto();
  });
  // El estado se decide con lo SUMADO: el primer pedido de 9003 lo cubre la unidad del hangar y
  // sale «cubierto»; el segundo no tiene con qué. Juntos, falta.
  function juntoTrasCubierto() {
    const r = F.fabPlan(mini({
      orders: [pedido({ id: 1, product_type_id: 9003, priority: 1 }), pedido({ id: 2, product_type_id: 9003, qty: 2 })],
      owned: todos,
      stock: new Map([[9003, cubo({ aqui: 1 })]]),
    }));
    const c = F.juntarObjetivos(r.objetivos).find((p) => p.tid === 9003);
    return pz(r.objetivos[0], 9003).estado === "cubierto" && c.estado === "falta" && c.necesita === 3;
  }
  // B13 · La vía por defecto que enseña el selector: la misma que usa el motor.
  intenta("B13", "vía por defecto: fabricar con plano tuyo, reaccionar con fórmula tuya, sin decidir sin ellos, comprar sin receta", () => {
    const bp = cuenta.planoPorProducto(MINI);
    const fo = reaccion.formulaPorProducto(MINI);
    const v = (t, owned) => F.viaPorDefecto(t, bp, fo, owned);
    return v(9003, new Map([[9103, BPO]])) === "fabricar" && v(9004, new Map([[9104, BPO]])) === "reaccionar" &&
      v(9003, new Map()) === "sin" && v(9004, new Map()) === "sin" && v(34, new Map()) === "comprar";
  });
  return casos;
}

// ---------------------------------------------------------------------------------------------
// E) fabListas sobre el caso del Nyx. Precios y volúmenes INVENTADOS (no son los de Jita ni los del
// SDE): precio = tid % 97 + 0,25 para todo lo que se compra salvo 57489 (sin precio); volumen =
// 0,01 × (tid % 5 + 1) salvo 30311 y 2870 (sin volumen); 21025 a 10.000 m³ y 36 a 0,01.
const NYX_PRECIOS_INV = new Map(
  NYX_ESPERADO.filter((r) => r[2] === "comprar" && r[0] !== 57489).map((r) => [r[0], (r[0] % 97) + 0.25]),
);
const NYX_VOLS_INV = new Map([
  ...NYX_ESPERADO.filter((r) => r[2] === "comprar" && r[0] !== 30311 && r[0] !== 2870).map((r) => [r[0], 0.01 * ((r[0] % 5) + 1)]),
  [21025, 10000],
  [36, 0.01],
]);
const NYX_NOMBRE = new Map(NYX_ESPERADO.map((r) => [r[0], r[1]]));
// [tid, cantidad], de mayor a menor total; 57489 (sin precio) al final.
const NYX_COMPRA = [[39,54483],[30303,38532],[30309,32694],[30310,22185],[30305,22769],[30311,15179],[40,12929],[30307,11093],[30306,11093],[30304,11093],[16653,5843],[16643,6428],[30308,7590],[16648,1258],[16652,585],[16651,585],[16650,585],[16647,585],[16646,585],[4312,621],[2868,210],[57489,1]];
// [tid, fuera, nave]
const NYX_MOVER = [[21025,0,10],[36,140532,1000000],[2870,102,0]];

function bateriaListas(LL) {
  const casos = [];
  const intenta = (id, nombre, f) => {
    try {
      casos.push({ id, nombre, pasa: !!f() });
    } catch (e) {
      casos.push({ id, nombre: `${nombre} — revienta: ${e.message}`, pasa: false });
    }
  };
  const nyx = planReal.fabPlan(entradaNyx()).objetivos[0];
  intenta("E1", "compra: los 22 tipos con vía Comprar y falta, la cantidad = lo que falta, de mayor a menor total", () => {
    const l = LL.compraDelPlan(nyx.piezas, NYX_PRECIOS_INV, NYX_VOLS_INV);
    return isDeepStrictEqual(l.filas.map((f) => [f.tid, f.cantidad]), NYX_COMPRA);
  });
  intenta("E2", "compra: total, sin precio, m³ y sin volumen", () => {
    const l = LL.compraDelPlan(nyx.piezas, NYX_PRECIOS_INV, NYX_VOLS_INV);
    // Sin precios todavía: nada suma y todas van sin precio (no es un cero).
    const sin = LL.compraDelPlan(nyx.piezas, null, NYX_VOLS_INV);
    return cerca(l.total, 11111396.25) && l.sinPrecio === 1 && cerca(l.m3, 8524.45) && l.sinVol === 1 &&
      sin.total === 0 && sin.sinPrecio === 22 && sin.filas.length === 22;
  });
  intenta("E3", "el texto que se copia: «nombre<TAB>cantidad» por línea, en el orden de la lista", () => {
    const l = LL.compraDelPlan(nyx.piezas, NYX_PRECIOS_INV, NYX_VOLS_INV);
    const t = LL.textoCompra(l, (x) => NYX_NOMBRE.get(x));
    return t === NYX_COMPRA.map(([x, q]) => `${NYX_NOMBRE.get(x)}\t${q}`).join("\n") && t.startsWith("Zydrine\t54483\nFulleroferrocene\t38532\n");
  });
  intenta("E4", "mover: lo de otra estación y lo de dentro de una nave, con sus m³ y lo que va sin volumen", () => {
    const l = LL.moverDelPlan(nyx.piezas, NYX_VOLS_INV);
    return isDeepStrictEqual(l.filas.map((f) => [f.tid, f.fuera, f.nave]), NYX_MOVER) && cerca(l.m3, 111405.32) && l.sinVol === 1;
  });
  return casos;
}

console.log("A) el caso fijo del Nyx · B) casos pequeños, uno por regla");
for (const c of bateria(planReal)) ok(c.pasa, `[${c.id}] ${c.nombre}`);

// ---------------------------------------------------------------------------------------------
// C) R15 — lo mismo que hoy, con las vías sin tocar, sobre el catálogo entero.
console.log("\nE) fabListas: la compra y lo que hay que mover, con el caso del Nyx");
for (const c of bateriaListas(listasReal)) ok(c.pasa, `[${c.id}] ${c.nombre}`);

console.log("\nC) R15: con las vías sin tocar, lo mismo que el plan de hoy (catálogo entero)");
{
  const FICHA = ficha({ type_id: 35827, has_mfg: true, rigs: [37181, 43705] });
  const bonosFor = cuenta.makeBonosFor(FICHA, IR, -0.29, true);
  const timeFor = cuenta.makeTimeFor(FICHA, IR, -0.29);
  // Un personaje con TODAS las skills de fabricar a V: así todo casco tiene duración.
  const todas = {};
  for (const v of Object.values(IND)) for (const [s] of v.m?.sk ?? []) todas[s] = 5;
  const chars = [{ character_id: 1, name: "pj", levels: todas }];
  const ME10 = new Map([...new Set(BP_POR_PRODUCTO.values())].map((bp) => [Number(bp), { me: 10, te: 20, bpo: true, runs: 0 }]));
  const sumar = (l, campo) => {
    const m = new Map();
    for (const x of l) m.set(x.tid, (m.get(x.tid) ?? 0) + x[campo]);
    return m;
  };
  const mapaIgual = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  for (const [nombre, owned] of [["todos sus planos tuyos a ME 10", ME10], ["ninguno tuyo", new Map()]]) {
    let iguales = 0;
    let porR3 = 0;
    let porR13 = 0;
    const otras = [];
    const hoyRevienta = [];
    let durDistintas = 0;
    let durComparadas = 0;
    for (const tid of BP_POR_PRODUCTO.keys()) {
      const orders = [pedido({ product_type_id: tid })];
      let hoy;
      try {
        hoy = planHoy.planOrders({
          orders, ind: IND, tree: TREE, bpByProduct: BP_POR_PRODUCTO, reactByProduct: REACT_POR_PRODUCTO,
          owned, bonosFor, stockHere: null, stockAll: new Map(),
        });
      } catch {
        // ⚠️ El plan de hoy revienta con un plano cuya receta no trae materiales (`act.in` sin
        // definir): `pedidosPlan.ts` no se toca en esta fase. No hay con qué comparar; se cuentan
        // aparte y se exige que el motor nuevo sí los calcule (lo que pide: nada).
        hoyRevienta.push(tid);
        continue;
      }
      const nuevo = planReal.fabPlan({
        orders, ind: IND, tree: TREE, bpByProduct: BP_POR_PRODUCTO, reactByProduct: REACT_POR_PRODUCTO,
        owned, vias: new Map(), stock: new Map(), wip: new Map(), bonosFor, timeFor, reactBonosFor: null,
        chars, groupOf: () => null, ahora: AHORA,
      }).objetivos[0];
      const trabHoy = sumar(hoy.plans[0].builds, "runs");
      const necHoy = sumar(hoy.plans[0].needs, "need");
      const trabNuevo = new Map(nuevo.piezas.filter((p) => p.runs > 0).map((p) => [p.tid, p.runs]));
      const necNuevo = new Map(nuevo.piezas.filter((p) => p.via !== "fabricar" && p.via !== "reaccionar").map((p) => [p.tid, p.necesita]));
      if (mapaIgual(trabHoy, trabNuevo) && mapaIgual(necHoy, necNuevo)) {
        iguales++;
        // La duración del casco, contra el calendario de hoy (mismo plan, mismas runs).
        const cal = calHoy.programar({ plans: hoy.plans, ind: IND, tree: TREE, timeFor, chars, ocupado: new Map(), ahora: AHORA, chunkH: 0 });
        const raiz = hoy.plans[0].builds.findIndex((b) => b.parent == null);
        const j = cal.jobs.find((x) => x.tid === tid && raiz >= 0);
        const casco = pz(nuevo, tid);
        if (j && casco?.trabajoSeg != null) {
          durComparadas++;
          const s = (j.fin - j.inicio) / 1000;
          if (Math.abs(s - casco.trabajoSeg) > 1e-6 * Math.max(1, s)) durDistintas++;
        }
        continue;
      }
      // ¿Por qué difiere? R13: hay un ciclo. R3: alguna pieza que se fabrica cuelga de dos padres.
      if (nuevo.piezas.some((p) => p.ciclo)) porR13++;
      else if (nuevo.piezas.some((p) => p.runs > 0 && new Set(p.pedidaPor.map((x) => x.tid)).size >= 2)) porR3++;
      else otras.push(tid);
    }
    const total = BP_POR_PRODUCTO.size;
    console.log(`     ${nombre}: ${total} productos · ${iguales} iguales · ${porR3} difieren por R3 · ${porR13} por R13 · ${otras.length} por otra cosa · ${hoyRevienta.length} que el plan de hoy no puede calcular`);
    const sinMateriales = hoyRevienta.every((tid) => {
      const o = planReal.fabPlan({
        orders: [pedido({ product_type_id: tid })], ind: IND, tree: TREE, bpByProduct: BP_POR_PRODUCTO, reactByProduct: REACT_POR_PRODUCTO,
        owned, vias: new Map(), stock: new Map(), wip: new Map(), bonosFor, timeFor, reactBonosFor: null, chars, groupOf: () => null, ahora: AHORA,
      }).objetivos[0];
      return o.piezas.length === 1 && o.piezas[0].runs === 1 && o.piezas[0].materiales.length === 0;
    });
    ok(sinMateriales, `${nombre}: los ${hoyRevienta.length} con receta sin materiales, donde el plan de hoy revienta, el nuevo los calcula (1 run, nada que pedir)`);
    ok(otras.length === 0, `${nombre}: ninguna diferencia que no sea R3 o R13${otras.length ? ` — ${otras.slice(0, 10).join(", ")}` : ""}`);
    ok(porR13 === 40, `${nombre}: los 40 que se piden a sí mismos difieren por R13 (${porR13})`);
    ok(durDistintas === 0 && durComparadas > 3000, `${nombre}: la duración del casco, igual que el calendario de hoy (${durComparadas} comparadas, ${durDistintas} distintas)`);
  }
}

// ---------------------------------------------------------------------------------------------
// D) cada cuenta equivocada tumba su caso. Copia de src/fabPlan.ts con el cambio, en una carpeta
// temporal; sus imports relativos se apuntan a los ficheros de verdad de src/.
const SRC = new URL("../src/", import.meta.url);
const TMP = mkdtempSync(join(tmpdir(), "koru-fabplan-"));
let nMut = 0;
async function mutado(cambios, fichero = "fabPlan.ts") {
  let s = readFileSync(new URL(fichero, SRC), "utf8").replace(/\r\n/g, "\n");
  for (const [viejo, nuevo] of cambios) {
    const veces = s.split(viejo).length - 1;
    if (veces !== 1) throw new Error(`«${viejo}» sale ${veces} veces en ${fichero}: el cambio de prueba ya no apunta a nada`);
    s = s.replace(viejo, nuevo);
  }
  s = s.replace(/from "\.\/([^"]+)"/g, (_, f) => `from "${new URL(f, SRC).href}"`);
  const p = join(TMP, `${nMut++}-${fichero}`);
  writeFileSync(p, s);
  return import(pathToFileURL(p).href);
}

// Por ramas: cada padre pide lo suyo, el stock cubre a los primeros y las runs se redondean por
// separado para cada uno de los demás (lo que hace hoy `planOrders`, sin el sobrante entre ramas).
const POR_RAMA = `const runs = (() => { let r = 0, x = falta; const l = p.pedidaPor.length ? p.pedidaPor.map((y) => y.qty) : [falta];
        for (let i = l.length - 1; i >= 0 && x > 0; i--) { const u = Math.min(l[i], x); r += Math.ceil(u / a.out); x -= u; } return r; })();`;

const CAMBIOS = [
  // Las del brief.
  ["A1", "no desplegar por vía (el plan de hoy: la reacción es una etiqueta)", [['const despliega = (via: Via) => via === "fabricar" || via === "reaccionar";', 'const despliega = (via: Via) => via === "fabricar";']]],
  ["A13", "contar lo montado", [["aqui.set(t, s.aqui);", "aqui.set(t, s.aqui + s.montado);"]]],
  ["A9", "contar «nave» como «fuera»", [["nave.set(t, s.nave);\n    fuera.set(t, s.fuera);", "nave.set(t, 0);\n    fuera.set(t, s.fuera + s.nave);"]]],
  ["B1", "redondear las runs por rama en vez de por tipo", [["const runs = Math.ceil(falta / a.out);", POR_RAMA]]],
  ["A1", "aplicar a una reacción los bonos de fabricar", [["const fr = inp.reactBonosFor ? inp.reactBonosFor(grp).mat : 1;", "const fr = matFactor(0, inp.bonosFor ? inp.bonosFor(cat, grp) : null);"]]],
  ["B4", "usar un ME de plano en una pieza sin plano (fabricar elegido)", [["p.me = ob?.me ?? 0;", "p.me = ob?.me ?? 10;"]]],
  ["A6", "usar un ME de plano en «si la hicieras»", [["const me = como === \"fabricar\" && mio ? mio.me : 0;", "const me = 10;"]]],
  // Fase 2, paso 1:
  ["A14", "«si la hicieras» solo de las sin decidir (como en la fase 1)", [["if (despliega(p.via) || p.falta <= 0) continue;", "if (p.via !== SIN || p.falta <= 0) continue;"]]],
  ["A14", "«si la hicieras» siempre a ME 0, aunque el plano sea tuyo", [["const me = como === \"fabricar\" && mio ? mio.me : 0;", "const me = 0;"]]],
  ["A15", "quién puede: del más lento al más rápido", [["return out.sort((a, b) => a.seg - b.seg);", "return out.sort((a, b) => b.seg - a.seg);"]]],
  ["A15", "quién puede: sin mirar las skills", [["    if (!req.every(([s, l]) => (c.levels[s] ?? 0) >= l)) continue;\n", ""]]],
  ["A15", "quién puede: sin el TE del plano", [["r.act.t * r.runs * (1 - r.te / 100) * skillFactor(c)", "r.act.t * r.runs * skillFactor(c)"]]],
  ["A15", "receta de trabajo: sin el factor de tiempo de la ficha", [["factorTiempo: ctx.timeFor(cat, grp) };", "factorTiempo: 1 };"]]],
  ["B2", "no devolver el sobrante al stock", [["aqui.set(t, (aqui.get(t) ?? 0) + p.sobra);", ""]]],
  // Más, una por regla.
  ["A6", "contar los sobrantes como libres", [["const l = (libre.get(t) ?? 0) - q;", "const l = libre.get(t) ?? 0;"]]],
  ["B6", "«nave» antes que «aquí»", [["const hA = sacar(aqui, p.tid, resto);\n      resto -= hA;\n      const hN = sacar(nave, p.tid, resto);",
    "const hN = sacar(nave, p.tid, resto);\n      resto -= hN;\n      const hA = sacar(aqui, p.tid, resto);"], ["      resto -= hN;\n      const hF", "      resto -= hA;\n      const hF"]]],
  ["B6", "los trabajos sin dueño antes que el stock", [["const b = tomarWip(p.tid, resto, order.id, false);\n      resto -= b.w;", "const b = { w: 0, partes: [] as ParteEnMarcha[] };"],
    ["let resto = q - a.w;", "const b0 = tomarWip(p.tid, q - a.w, order.id, false);\n      let resto = q - a.w - b0.w;"], ["p.enMarcha += a.w + b.w;", "p.enMarcha += a.w + b.w + b0.w;"]]],
  ["B7", "un pedido listo no aparta su producto", [["if (r > 0) r -= sacar(aqui, o.product_type_id, r);", "r = 0;"]]],
  ["B4", "una vía guardada inválida se respeta", [['!(g === "reaccionar" && fo == null)', "true"]]],
  ["B5", "sin plano tuyo, fabricar por defecto", [["if (bp != null || fo != null) return SIN;", 'if (bp != null) return "fabricar";']]],
  ["B3", "R13: seguir el ciclo como un material más", [["if (c === 1) {", "if (false) {"]]],
  ["A1", "R3: procesar por typeID, sin mirar la profundidad", [["(prof.get(a) ?? 0) - (prof.get(b) ?? 0) || a - b", "a - b"]]],
  ["A1", "R9: el apto más LENTO", [["const sf = Math.min(...ap.map(skillFactor));", "const sf = Math.max(...ap.map(skillFactor));"]]],
  ["A5", "R9: cualquiera puede lanzar cualquier trabajo", [["const ap = aptos(req);", "const ap = inp.chars;"]]],
  ["A4", "R10: una pieza no espera a sus materiales", [["p.acabaSeg = Math.max(finWip, mats + (p.trabajoSeg ?? 0));", "p.acabaSeg = Math.max(finWip, p.trabajoSeg ?? 0);"]]],
  ["B9", "las copias no gastan runs entre objetivos", [["runsLeft.set(a.receta, Math.max(0, left - runs));", ""]]],
  ["B11", "una familia con otro grupo que el de Pedidos", [["luna: [501],", "luna: [502],"]]],
  ["B12", "todos juntos: la etapa de la primera aparición", [["if (ORDEN_ETAPA.indexOf(p.etapa) < ORDEN_ETAPA.indexOf(j.etapa)) j.etapa = p.etapa;", ""]]],
  ["B12", "todos juntos: el estado del primer objetivo", [["  for (const p of out)\n    p.estado =", "  for (const p of [])\n    p.estado ="]]],
  ["A3", "R12: lo que espera a un trabajo en marcha sale «cubierto»", [['      p.estado = p.falta > 0 ? (p.via === SIN ? "sin" : "falta") : p.enMarcha > 0 ? "esperando" : "cubierto"', '      p.estado = p.falta > 0 ? (p.via === SIN ? "sin" : "falta") : "cubierto"']]],
];

// Las de src/fabListas.ts, contra la batería E.
const CAMBIOS_LISTAS = [
  ["E1", "compra: también lo que no falta", [['p.via === "comprar" && p.falta > 0', 'p.via === "comprar"']]],
  ["E1", "compra: la cantidad es lo que necesitas, no lo que falta", [["cantidad: p.falta", "cantidad: p.necesita"]]],
  ["E1", "compra: de menor a mayor total", [["(b.total ?? -1) - (a.total ?? -1)", "(a.total ?? -1) - (b.total ?? -1)"]]],
  ["E2", "compra: sin precio cuenta como cero", [["precios?.get(p.tid) ?? null", "precios?.get(p.tid) ?? 0"]]],
  ["E3", "texto: espacio en vez de tabulador", [["`${nombre(f.tid)}\\t${f.cantidad}`", "`${nombre(f.tid)} ${f.cantidad}`"]]],
  ["E4", "mover: solo lo de otra estación", [["p.fuera > 0 || p.nave > 0", "p.fuera > 0"]]],
  ["E4", "mover: los m³ sin lo de dentro de la nave", [["vol * (p.fuera + p.nave)", "vol * p.fuera"]]],
];

console.log("\nD) cada cuenta equivocada tumba su caso");
try {
  for (const [id, nombre, cambios] of CAMBIOS_LISTAS) {
    let caidos;
    try {
      const m = await mutado(cambios, "fabListas.ts");
      caidos = bateriaListas(m).filter((c) => !c.pasa).map((c) => c.id);
    } catch (e) {
      ok(false, `${nombre}: ${e.message}`);
      continue;
    }
    ok(caidos.includes(id), `${nombre}: cae [${id}]${caidos.length ? ` (caen ${caidos.join(", ")})` : " — ¡NO CAE NADA!"}`);
  }
  for (const [id, nombre, cambios] of CAMBIOS) {
    let caidos;
    try {
      const m = await mutado(cambios);
      caidos = bateria(m).filter((c) => !c.pasa).map((c) => c.id);
    } catch (e) {
      ok(false, `${nombre}: ${e.message}`);
      continue;
    }
    ok(caidos.includes(id), `${nombre}: cae [${id}]${caidos.length ? ` (caen ${caidos.join(", ")})` : " — ¡NO CAE NADA!"}`);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
