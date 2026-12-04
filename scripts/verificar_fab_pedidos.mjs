// Comprobador de los pedidos de Fabricación (fase 4a): src/fabPedidos.ts.
//
//   node scripts/verificar_fab_pedidos.mjs
//
// ★ POR QUÉ EXISTE. Desde la fase 4a, un pedido se apunta, se cambia y se le asignan trabajos desde
//   Fabricación, y Plan de producción sigue viva al lado hasta la 4f. Lo que no es pantalla —en qué
//   orden salen los pedidos, qué productos se pueden pedir, cómo se nombra un pedido, de quién es un
//   trabajo y qué se manda a `order_job_set`, qué estado propone Koru— vive en un módulo puro, y aquí
//   se fija con pedidos y clientes INVENTADOS (typeIDs 90xx, que no existen en el juego).
//
//   B) Los casos F1–F10, con lo esperado escrito a mano. F9 y F10 pasan por el `fabPlan` de verdad:
//      la propuesta de estado y el «Para:» tienen que decir lo mismo que el plan.
//   C) Que B puede fallar: cada caso se pasa a una copia de src/fabPedidos.ts con un cambio pequeño
//      (en una carpeta temporal) y ese caso TIENE que caer. Si un cambio no tumba nada, el caso no
//      está mirando lo que dice.
//
// Sin historia de git: no la necesita. Sin nombres reales.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import * as cuenta from "../src/fabCuenta.ts";
import * as reaccion from "../src/fabReaccion.ts";
import * as planReal from "../src/fabPlan.ts";
import * as pedReal from "../src/fabPedidos.ts";

let fallos = 0;
let n = 0;
const ok = (c, m) => {
  n++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};

const AHORA = Date.UTC(2026, 0, 1);
const H = 3600 * 1000;
const pedido = (o) => ({
  id: 1, client_name: "", client_char_id: null, product_type_id: 9000, product_name: "Producto Uno", qty: 1,
  due_date: null, price: null, priority: 0, status: "pending", note: null, ...o,
});
const cubo = (o = {}) => ({ aqui: 0, nave: 0, fuera: 0, montado: 0, ensambladas: 0, recuperacion: 0, ...o });

// Catálogo inventado:
//   9000 producto    ← 9100: 1 × 9001 + 10 × 34, sale 1
//   9001 componente  ← 9101: 5 × 34, sale 1
//   9004 reacción    ← fórmula 9104 (solo reacción: NO se puede pedir)
//   9009 con plano y sin nombre en el catálogo de mercado (no se ofrece)
const CAT = {
  9100: { m: { t: 100, in: [[9001, 1], [34, 10]], out: [[9000, 1]], sk: [] } },
  9101: { m: { t: 50, in: [[34, 5]], out: [[9001, 1]], sk: [] } },
  9104: { r: { t: 3600, in: [[16633, 100]], out: [[9004, 10]], sk: [] } },
  9109: { m: { t: 10, in: [[34, 1]], out: [[9009, 1]], sk: [] } },
};
const BPO = { me: 0, te: 0, bpo: true, runs: 0 };
const entrada = (o) => ({
  orders: [pedido({})], ind: CAT, tree: null, bpByProduct: cuenta.planoPorProducto(CAT), reactByProduct: reaccion.formulaPorProducto(CAT),
  owned: new Map([[9100, BPO], [9101, BPO]]), vias: new Map(), stock: new Map(), wip: new Map(), bonosFor: null, timeFor: () => 1,
  reactBonosFor: null, chars: [{ levels: {} }], groupOf: () => null, ahora: AHORA, ...o,
});
const NOMBRES = new Map([[9000, "Producto Uno"], [9001, "Componente"], [9004, "Reactivo"], [34, "Mineral"]]);

function bateria(P) {
  const casos = [];
  const intenta = (id, nombre, f) => {
    let pasa = false;
    try {
      pasa = f() === true;
    } catch {
      pasa = false;
    }
    casos.push({ id, nombre, pasa });
  };

  const LISTA = [
    pedido({ id: 1, priority: 0, due_date: "2026-02-10" }),
    pedido({ id: 2, priority: 1, due_date: null }),
    pedido({ id: 3, priority: 0, due_date: null }),
    pedido({ id: 4, priority: 0, due_date: "2026-01-20", status: "in_progress" }),
    pedido({ id: 5, status: "ready" }),
    pedido({ id: 6, status: "delivered" }),
    pedido({ id: 7, status: "cancelled" }),
    pedido({ id: 8, priority: 0, due_date: "2026-01-20" }),
  ];

  // F1 · Los activos, en el orden del plan: prioridad, fecha (sin fecha al final), id.
  intenta("F1", "activos en el orden del plan: 2 (prioridad), 4 y 8 (misma fecha, por id), 1, 3 (sin fecha)", () =>
    isDeepStrictEqual(P.pedidosActivos(LISTA).map((o) => o.id), [2, 4, 8, 1, 3]),
  );
  // F2 · Los cerrados: listo, entregado y cancelado, en el orden de la lista.
  intenta("F2", "cerrados: 5, 6, 7 (listo, entregado, cancelado), en el orden de la lista", () =>
    isDeepStrictEqual(P.pedidosCerrados(LISTA).map((o) => o.id), [5, 6, 7]),
  );
  // F3 · La lista de productos: solo con plano de fabricar y con nombre, por nombre.
  intenta("F3", "productos: solo con plano de fabricar y nombre (ni la reacción ni el sin nombre), por nombre", () => {
    const l = P.productosPedibles(cuenta.planoPorProducto(CAT), NOMBRES);
    return isDeepStrictEqual(l, [{ tid: 9001, n: "Componente" }, { tid: 9000, n: "Producto Uno" }]);
  });
  // F4 · El nombre de un pedido en el selector.
  intenta("F4", "nombre: «10 × Producto Uno · Cliente A»; sin cliente (o solo espacios), «pedido propio»; sin nombre guardado, el del catálogo", () =>
    P.nombrePedido(pedido({ qty: 10, client_name: "Cliente A" }), "pedido propio") === "10 × Producto Uno · Cliente A" &&
    P.nombrePedido(pedido({ qty: 3 }), "pedido propio") === "3 × Producto Uno · pedido propio" &&
    P.nombrePedido(pedido({ qty: 3, client_name: "   " }), "pedido propio") === "3 × Producto Uno · pedido propio" &&
    P.nombrePedido(pedido({ product_name: "" }), "propio", (t) => NOMBRES.get(t)) === "1 × Producto Uno · propio",
  );
  // F5 · De quién es un trabajo.
  const ASIG = new Map([[101, 0], [102, 1], [103, 5], [104, 99]]);
  intenta("F5", "asignación: sin fila auto · 0 ninguno · activo · cerrado · pedido que ya no existe = cerrado", () => {
    const a = (j) => P.asignacionDe(j, ASIG, LISTA);
    return (
      a(100).tipo === "auto" && !P.aMano(a(100)) &&
      a(101).tipo === "ninguno" && P.aMano(a(101)) &&
      a(102).tipo === "pedido" && a(102).orderId === 1 && a(102).cerrado === false && a(102).order?.id === 1 &&
      a(103).tipo === "pedido" && a(103).cerrado === true && a(103).order?.id === 5 &&
      a(104).tipo === "pedido" && a(104).cerrado === true && a(104).order === null &&
      P.valorAsignacion(a(100)) === "auto" && P.valorAsignacion(a(101)) === "0" && P.valorAsignacion(a(103)) === "5"
    );
  });
  // F6 · Las opciones del selector.
  intenta("F6", "opciones: automático, los activos en el orden del plan, el cerrado ACTUAL (si lo es) y «de ningún pedido»", () => {
    const v = (a) => P.opcionesAsignar(LISTA, a).map((x) => x.valor);
    const cerrado = P.asignacionDe(103, ASIG, LISTA);
    const opc = P.opcionesAsignar(LISTA, cerrado);
    return (
      isDeepStrictEqual(v({ tipo: "auto" }), ["auto", "2", "4", "8", "1", "3", "0"]) &&
      isDeepStrictEqual(v(cerrado), ["auto", "2", "4", "8", "1", "3", "5", "0"]) &&
      opc.find((x) => x.valor === "5")?.cerrado === true &&
      // El cerrado que no es el actual no se ofrece: a un pedido cerrado no se le asigna nada nuevo.
      !v(P.asignacionDe(102, ASIG, LISTA)).includes("5")
    );
  });
  // F7 · Lo que se manda a order_job_set.
  intenta("F7", "order_job_set: automático = sin pedido (null) · «0» = de ninguno · un id = ese pedido · basura = error", () => {
    let tiro = false;
    try {
      P.argsAsignar(1, "x");
    } catch {
      tiro = true;
    }
    return (
      isDeepStrictEqual(P.argsAsignar(7, "auto"), { jobId: 7, orderId: null }) &&
      isDeepStrictEqual(P.argsAsignar(7, "0"), { jobId: 7, orderId: 0 }) &&
      isDeepStrictEqual(P.argsAsignar(7, "12"), { jobId: 7, orderId: 12 }) &&
      tiro
    );
  });
  // F8 · El «Para:» de un trabajo.
  intenta("F8", "para: el plan manda · cerrado tal cual (aunque el plan no lo use) · ninguno · a mano y sin usar · sin objetivo", () => {
    const a = (j) => P.asignacionDe(j, ASIG, LISTA);
    return (
      isDeepStrictEqual(P.paraDe([1, 3], a(100)), { tipo: "plan", ids: [1, 3] }) &&
      P.paraDe([], a(103)).tipo === "cerrado" && P.paraDe([], a(103)).order?.id === 5 &&
      P.paraDe([], a(104)).tipo === "cerrado" && P.paraDe([], a(104)).order === null &&
      P.paraDe([], a(101)).tipo === "ninguno" &&
      P.paraDe([], a(102)).tipo === "noLoUsa" && P.paraDe([], a(102)).order.id === 1 &&
      isDeepStrictEqual(P.paraDe([1], a(102)), { tipo: "plan", ids: [1] }) &&
      P.paraDe([], a(100)).tipo === "sin"
    );
  });
  // F9 · Lo que Koru propone, con el plan de verdad.
  intenta("F9", "propone: listo con el producto en el hangar o ya entregado; en curso con un trabajo suyo; nada si corre el del producto y ya está en curso", () => {
    const obj = (o) => planReal.fabPlan(entrada(o)).objetivos[0];
    const enHangar = obj({ stock: new Map([[9000, cubo({ fuera: 1 })]]) });
    const entregado = obj({ wip: new Map([[9000, [{ jobId: 1, units: 1, fin: AHORA, entregado: true }]]]) });
    const corre = obj({ wip: new Map([[9000, [{ jobId: 1, units: 1, fin: AHORA + H }]]]) });
    const correEnCurso = obj({ orders: [pedido({ status: "in_progress" })], wip: new Map([[9000, [{ jobId: 1, units: 1, fin: AHORA + H }]]]) });
    const componente = obj({ wip: new Map([[9001, [{ jobId: 2, units: 1, fin: AHORA + H }]]]) });
    const nada = obj({});
    const corto = obj({ orders: [pedido({ qty: 2 })], stock: new Map([[9000, cubo({ aqui: 1 })]]) });
    return (
      P.estadoPropuesto(enHangar) === "listo" &&
      P.estadoPropuesto(entregado) === "listo" &&
      P.estadoPropuesto(corre) === "enCurso" &&
      P.estadoPropuesto(correEnCurso) === null &&
      P.estadoPropuesto(componente) === "enCurso" &&
      P.estadoPropuesto(nada) === null &&
      P.estadoPropuesto(corto) === null
    );
  });
  // F10 · El «Para:» y el plan dicen lo mismo: un trabajo a mano a un pedido cerrado no cuenta
  //       para nadie (y se dice «cerrado»); uno a mano al segundo activo es del segundo.
  intenta("F10", "con el plan: a mano a un cerrado no lo usa nadie (y «Para» dice cerrado); a mano al segundo activo es del segundo", () => {
    const orders = [pedido({ id: 1, priority: 1 }), pedido({ id: 2 }), pedido({ id: 5, status: "delivered" })];
    const asig = new Map([[11, 5], [12, 2]]);
    const r = planReal.fabPlan(entrada({
      orders,
      wip: new Map([[9000, [{ jobId: 11, units: 1, fin: AHORA + H, owner: 5 }, { jobId: 12, units: 1, fin: AHORA + 2 * H, owner: 2 }]]]),
    }));
    const usan = (job) => r.objetivos.filter((o) => o.piezas.some((p) => p.partesEnMarcha.some((x) => x.jobId === job))).map((o) => o.order.id);
    return (
      isDeepStrictEqual(r.objetivos.map((o) => o.order.id), [1, 2]) &&
      isDeepStrictEqual(usan(11), []) &&
      isDeepStrictEqual(usan(12), [2]) &&
      P.paraDe(usan(11), P.asignacionDe(11, asig, orders)).tipo === "cerrado" &&
      isDeepStrictEqual(P.paraDe(usan(12), P.asignacionDe(12, asig, orders)), { tipo: "plan", ids: [2] })
    );
  });
  // F11 · Las tarjetas salen de la lista de pedidos, con o sin plan.
  intenta("F11", "tarjetas: los activos en el orden del plan, con su objetivo si lo hay; sin plan, todas sin objetivo", () => {
    const orders = [pedido({ id: 1 }), pedido({ id: 2, priority: 1 }), pedido({ id: 5, status: "delivered" })];
    const r = planReal.fabPlan(entrada({ orders }));
    const con = P.tarjetasObjetivos(orders, r.objetivos);
    const sin = P.tarjetasObjetivos(orders, null);
    return (
      isDeepStrictEqual(con.map((t) => [t.order.id, t.objetivo?.order.id, t.indice]), [[2, 2, 0], [1, 1, 1]]) &&
      isDeepStrictEqual(sin.map((t) => [t.order.id, t.objetivo, t.indice]), [[2, null, -1], [1, null, -1]]) &&
      // Un activo que el plan no trae sale igual, sin objetivo.
      isDeepStrictEqual(P.tarjetasObjetivos(orders, r.objetivos.slice(0, 1)).map((t) => t.objetivo?.order.id ?? null), [2, null])
    );
  });
  // F12 · Con qué pedido falla el plan: cada activo solo, con los cerrados.
  intenta("F12", "rompen: el que falla solo (no el de al lado, ni un cerrado); si solo falla la mezcla, nadie", () => {
    const orders = [pedido({ id: 1 }), pedido({ id: 2, product_type_id: 9666 }), pedido({ id: 3, product_type_id: 9666, status: "cancelled" })];
    const vistos = [];
    const calcular = (os) => {
      vistos.push(os.map((o) => o.id));
      if (os.some((o) => o.product_type_id === 9666 && o.status === "pending")) throw new Error("roto");
    };
    const r = P.pedidosQueRompen(orders, calcular).map((o) => o.id);
    const mezcla = P.pedidosQueRompen(orders, (os) => {
      if (os.filter((o) => o.status === "pending").length > 1) throw new Error("solo la mezcla");
    });
    return isDeepStrictEqual(r, [2]) && isDeepStrictEqual(vistos, [[1, 3], [2, 3]]) && mezcla.length === 0;
  });
  return casos;
}

console.log("B) los casos, con lo esperado escrito a mano");
for (const c of bateria(pedReal)) ok(c.pasa, `[${c.id}] ${c.nombre}`);

// ---------- C) que cada caso puede caer ----------
const SRC = new URL("../src/", import.meta.url);
const TMP = mkdtempSync(join(tmpdir(), "koru-fabpedidos-"));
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

const F = "fabPedidos.ts";
const CAMBIOS = [
  ["F11", "las tarjetas salen del plan (sin plan, ninguna)", "return pedidosActivos(orders).map((order) => {", "return (objetivos ?? []).map((x) => x.order).map((order) => {"],
  ["F11", "la tarjeta se queda con el objetivo de otro pedido del mismo producto", "objetivos.findIndex((x) => x.order.id === order.id)", "objetivos.findIndex((x) => x.order.product_type_id === order.product_type_id)"],
  ["F12", "se calcula cada activo sin los cerrados", "calcular([o, ...cerrados]);", "calcular([o]);"],
  ["F12", "se calcula cada activo con todos los demás (la mezcla)", "calcular([o, ...cerrados]);", "calcular(orders);"],
  ["F1", "los activos sin ordenar", "return sortOrders(orders.filter(esActivo));", "return orders.filter(esActivo);"],
  ["F2", "un pedido listo cuenta como cerrado… y uno en curso también", "return orders.filter((o) => !esActivo(o));", "return orders.filter((o) => o.status !== \"pending\");"],
  ["F3", "la lista sin quitar los que no tienen nombre", "    .filter((p) => p.n)\n", ""],
  ["F4", "un cliente de solo espacios sale como cliente", "const cli = o.client_name.trim() || propio;", "const cli = o.client_name || propio;"],
  ["F5", "un pedido que ya no existe no cuenta como cerrado", "cerrado: order == null || !esActivo(order)", "cerrado: order != null && !esActivo(order)"],
  ["F6", "el cerrado actual no sale en el selector", "out.push({ valor: String(actual.orderId), tipo: \"pedido\", order: actual.order, cerrado: true });", ""],
  ["F7", "automático manda 0 (de ningún pedido) en vez de borrar la fila", "if (valor === \"auto\") return { jobId, orderId: null };", "if (valor === \"auto\") return { jobId, orderId: 0 };"],
  ["F8", "lo asignado a un cerrado sale como «sin objetivo»", "if (a.tipo === \"pedido\" && a.cerrado) return { tipo: \"cerrado\", orderId: a.orderId, order: a.order };", ""],
  ["F9", "propone «listo» con el producto aún en el horno", "casco.partesEnMarcha.every((x) => x.entregado)", "true"],
  ["F9", "propone «en curso» también a uno que ya está en curso", "if (st === \"pending\" && o.piezas.some", "if (o.piezas.some"],
  ["F10", "el plan manda menos que la asignación a mano", "if (objetivosDelPlan.length > 0) return { tipo: \"plan\", ids: objetivosDelPlan };", "if (objetivosDelPlan.length > 0 && a.tipo === \"auto\") return { tipo: \"plan\", ids: objetivosDelPlan };"],
];

console.log("\nC) cada cambio pequeño en src/fabPedidos.ts tumba su caso");
try {
  for (const [id, nombre, viejo, nuevo] of CAMBIOS) {
    const m = await mutado(F, viejo, nuevo);
    const caidos = bateria(m).filter((c) => !c.pasa).map((c) => c.id);
    ok(caidos.includes(id), `${nombre}: cae [${id}]${caidos.length ? ` (caen ${caidos.join(", ")})` : " — ¡NO CAE NADA!"}`);
  }
} finally {
  rmSync(TMP, { recursive: true, force: true });
}

console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
