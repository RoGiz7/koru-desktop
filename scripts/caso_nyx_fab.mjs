// El caso fijo del Nyx de Fabricación y cómo se arma la entrada del motor con él. Compartido por
// `verificar_fab_plan.mjs` (fases 1 y 2) y `verificar_fab_calendario.mjs` (fase 3), para que las dos
// pruebas cuenten EXACTAMENTE el mismo caso. Todo inventado salvo la receta, que es la del catálogo.
// Sacado de verificar_fab_plan.mjs el 04-12 sin cambiar nada.
import { readFileSync } from "node:fs";
import * as cuenta from "../src/fabCuenta.ts";
import * as reaccion from "../src/fabReaccion.ts";

export const json = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
export const IR = json("industry_rigs.json");
export const IND = json("bp_industry.json");
export const TREE = json("bp_tree.json");
export const GRUPOS = new Map(json("market_types.json").map((t) => [t.i, t.g]));
export const BP_POR_PRODUCTO = cuenta.planoPorProducto(IND);
export const REACT_POR_PRODUCTO = reaccion.formulaPorProducto(IND);
export const AHORA = Date.UTC(2026, 0, 1);
export const H = 3600 * 1000;

// El caso fijo, copiado del JSON de documentacion/ (fab-plan-caso-nyx.json) como literales.
export const NYX = {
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

export const ficha = (f) => ({
  id: 1, structure_id: null, name: "prueba", system_id: 1, has_mfg: false, has_lab: false, has_reactor: false,
  rigs: [], tax: null, tax_by_activity: "", services: "", eligible: true, source: "manual", notes: null, type_id: null, ...f,
});
export const pedido = (o) => ({
  id: 1, client_name: "cliente", client_char_id: null, product_type_id: 9000, product_name: "x", qty: 1,
  due_date: null, price: null, priority: 0, status: "pending", note: null, ...o,
});
export const cubo = (o = {}) => ({ aqui: 0, nave: 0, fuera: 0, montado: 0, ensambladas: 0, recuperacion: 0, ...o });

/** Las entradas del Nyx. `extra` añade stock que NO cuenta (montado, ensambladas, recuperación). */
export function entradaNyx(extra = new Map()) {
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
