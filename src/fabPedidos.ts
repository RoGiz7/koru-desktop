// Fabricación · fase 4a — los pedidos desde la sección nueva. Puro: sin React, sin invoke, sin tr().
//
// Lo que es CUENTA y no pantalla, para que se pueda probar (scripts/verificar_fab_pedidos.mjs):
//   · en qué orden salen los pedidos (el mismo en que el plan se reparte el stock: `sortOrders`);
//   · la lista de productos que se pueden pedir (la MISMA en Fabricación y en Plan de producción);
//   · el nombre con que se enseña un pedido en un selector;
//   · de quién es un trabajo: automático, a mano a un pedido (activo, cerrado o que ya no existe) o
//     de ningún pedido; qué opciones da su selector y qué se manda a `order_job_set`;
//   · qué estado PROPONE Koru para un pedido, con lo que ve (como Plan de producción: el clic es tuyo).
//
// ⚠️ Los textos que se enseñan NO se traducen aquí: el que llama pasa los suyos con tr(). Un módulo
//   puro que importara i18n arrastraría el navegador a las pruebas de Node.
import { ACTIVE, sortOrders, type OrderStatus, type ProductionOrder } from "./pedidosPlan.ts";
import type { ObjetivoPlan } from "./fabPlan.ts";

/** Los cinco estados, en el orden del selector. La etiqueta va en español y se pasa por tr(). */
export const ESTADOS: { k: OrderStatus; label: string }[] = [
  { k: "pending", label: "Pendiente" },
  { k: "in_progress", label: "En curso" },
  { k: "ready", label: "Listo" },
  { k: "delivered", label: "Entregado" },
  { k: "cancelled", label: "Cancelado" },
];

/** Un pedido nuevo, vacío: pendiente, 1 unidad, sin prioridad manual. */
export const PEDIDO_VACIO: ProductionOrder = {
  id: null,
  client_name: "",
  client_char_id: null,
  product_type_id: 0,
  product_name: "",
  qty: 1,
  due_date: null,
  price: null,
  priority: 0,
  status: "pending",
  note: null,
};

export const esActivo = (o: ProductionOrder) => ACTIVE.includes(o.status);

/** Los activos, en el orden en que el plan se reparte el stock (prioridad, fecha de entrega, id). */
export function pedidosActivos(orders: ProductionOrder[]): ProductionOrder[] {
  return sortOrders(orders.filter(esActivo));
}

/** Los cerrados (listos, entregados, cancelados), en el orden en que llegan de `orders_list`. */
export function pedidosCerrados(orders: ProductionOrder[]): ProductionOrder[] {
  return orders.filter((o) => !esActivo(o));
}

/** Lo que se puede pedir: todo producto con plano de FABRICAR publicado y con nombre, por nombre.
 *  ⚠️ Un producto que solo sale de una reacción NO entra: el objetivo del plan es siempre de fabricar. */
export function productosPedibles(bpByProduct: Map<number, string>, names: Map<number, string>): { tid: number; n: string }[] {
  return [...bpByProduct.keys()]
    .map((tid) => ({ tid, n: names.get(tid) ?? "" }))
    .filter((p) => p.n)
    .sort((a, b) => a.n.localeCompare(b.n));
}

/** «10 × Bantam · cliente» (o «· <propio>» sin cliente). `propio` llega ya traducido. */
export function nombrePedido(o: ProductionOrder, propio: string, nombre?: (t: number) => string): string {
  const prod = o.product_name || (nombre ? nombre(o.product_type_id) : `#${o.product_type_id}`);
  const cli = o.client_name.trim() || propio;
  return `${o.qty} × ${prod} · ${cli}`;
}

/** De quién es un trabajo según `production_order_job`.
 *  · auto: sin fila — lo toma el pedido activo que antes lo necesite.
 *  · ninguno: fila con `order_id` 0.
 *  · pedido: fila con un pedido. `order` null = ese pedido ya no existe (borrar un pedido borra sus
 *    filas en Rust, así que no debería pasar; si pasa, se dice en vez de enseñar un número suelto).
 *    Cerrado (o inexistente) = no cuenta para nadie, igual que en el plan. */
export type Asignacion =
  | { tipo: "auto" }
  | { tipo: "ninguno" }
  | { tipo: "pedido"; orderId: number; order: ProductionOrder | null; cerrado: boolean };

export function asignacionDe(jobId: number, asignados: Map<number, number>, orders: ProductionOrder[]): Asignacion {
  const a = asignados.get(jobId);
  if (a == null) return { tipo: "auto" };
  if (a === 0) return { tipo: "ninguno" };
  const order = orders.find((o) => o.id === a) ?? null;
  return { tipo: "pedido", orderId: a, order, cerrado: order == null || !esActivo(order) };
}

/** ¿Lo ha dicho el piloto? (todo lo que no es automático). */
export const aMano = (a: Asignacion) => a.tipo !== "auto";

/** El valor del <select>: «auto», «0» o el id del pedido. */
export function valorAsignacion(a: Asignacion): string {
  return a.tipo === "auto" ? "auto" : a.tipo === "ninguno" ? "0" : String(a.orderId);
}

export type OpcionAsignar = { valor: string; tipo: "auto" | "ninguno" | "pedido"; order: ProductionOrder | null; cerrado: boolean };

/** Las opciones del selector de un trabajo: automático, cada pedido ACTIVO en el orden del plan, y
 *  «de ningún pedido». Si el trabajo está ya asignado a uno cerrado (o que ya no existe), ese va
 *  también, detrás de los activos: si no, el selector no podría enseñar lo que hay guardado. */
export function opcionesAsignar(orders: ProductionOrder[], actual: Asignacion): OpcionAsignar[] {
  const out: OpcionAsignar[] = [{ valor: "auto", tipo: "auto", order: null, cerrado: false }];
  for (const o of pedidosActivos(orders)) if (o.id != null) out.push({ valor: String(o.id), tipo: "pedido", order: o, cerrado: false });
  if (actual.tipo === "pedido" && actual.cerrado)
    out.push({ valor: String(actual.orderId), tipo: "pedido", order: actual.order, cerrado: true });
  out.push({ valor: "0", tipo: "ninguno", order: null, cerrado: false });
  return out;
}

/** Lo que se manda a `order_job_set`: sin pedido (null) = volver a automático; 0 = de ninguno. */
export function argsAsignar(jobId: number, valor: string): { jobId: number; orderId: number | null } {
  if (valor === "auto") return { jobId, orderId: null };
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 0) throw new Error(`valor de asignación no válido: ${valor}`);
  return { jobId, orderId: n };
}

/** «Para: …» de un trabajo en En marcha.
 *  · plan: el plan lo reparte a esos objetivos (por los `jobId` de sus piezas).
 *  · cerrado: asignado a mano a un pedido cerrado (o que ya no existe): no cuenta para nadie y se
 *    enseña tal cual, no como «sin objetivo».
 *  · ninguno: asignado a mano a «de ningún pedido».
 *  · noLoUsa: asignado a mano a un pedido activo cuyo plan no lo usa (otro producto, o ya cubierto).
 *  · sin: automático y ningún objetivo lo necesita. */
export type Para =
  | { tipo: "plan"; ids: (number | null)[] }
  | { tipo: "cerrado"; orderId: number; order: ProductionOrder | null }
  | { tipo: "ninguno" }
  | { tipo: "noLoUsa"; order: ProductionOrder }
  | { tipo: "sin" };

export function paraDe(objetivosDelPlan: (number | null)[], a: Asignacion): Para {
  if (a.tipo === "ninguno") return { tipo: "ninguno" };
  if (a.tipo === "pedido" && a.cerrado) return { tipo: "cerrado", orderId: a.orderId, order: a.order };
  if (objetivosDelPlan.length > 0) return { tipo: "plan", ids: objetivosDelPlan };
  if (a.tipo === "pedido" && a.order) return { tipo: "noLoUsa", order: a.order };
  return { tipo: "sin" };
}

/** El cambio de estado que Koru PROPONE con lo que ve, como en Plan de producción (P4). Un producto
 *  en tu hangar puede ser tuyo y no del cliente: por eso se propone y no se marca solo.
 *  · «listo»: el producto ya está hecho — el casco no lanza nada, no le falta nada y lo que le
 *    llega de trabajos (si algo) ya está entregado. Es el «Ya está en tus hangares» y el
 *    «Entregado: llegando» de hoy.
 *  · «enCurso»: pendiente, sin estar listo, y con algún trabajo suyo en marcha. */
export function estadoPropuesto(o: ObjetivoPlan): "listo" | "enCurso" | null {
  const st = o.order.status;
  if (st !== "pending" && st !== "in_progress") return null;
  const casco = o.piezas.find((p) => p.tid === o.order.product_type_id && p.etapa === "casco");
  // Sin runs y sin falta, el casco está cubierto entero por stock y por trabajos: si ninguno de esos
  // trabajos sigue en el horno, el producto ya existe.
  if (casco && casco.runs === 0 && casco.falta === 0 && casco.partesEnMarcha.every((x) => x.entregado)) return "listo";
  // Como hoy: cualquier trabajo que el plan le reparte (también uno ya entregado de una pieza).
  if (st === "pending" && o.piezas.some((p) => p.partesEnMarcha.length > 0)) return "enCurso";
  return null;
}

/** Las tarjetas de la fila de objetivos: salen de la LISTA DE PEDIDOS (los activos, en el orden del
 *  plan), no del resultado del plan. Cada una con su objetivo si el plan lo tiene; sin plan (o sin
 *  ese objetivo), `objetivo` null y la tarjeta sale igual, sin barra ni fecha.
 *  ⚠️ Antes salían de `plan.objetivos`: un pedido que hiciera fallar el plan no se podía editar ni
 *  borrar desde Fabricación, justo el que había que arreglar. */
export function tarjetasObjetivos(
  orders: ProductionOrder[],
  objetivos: ObjetivoPlan[] | null,
): { order: ProductionOrder; objetivo: ObjetivoPlan | null; indice: number }[] {
  return pedidosActivos(orders).map((order) => {
    const indice = objetivos ? objetivos.findIndex((x) => x.order.id === order.id) : -1;
    return { order, objetivo: indice >= 0 ? objetivos![indice] : null, indice };
  });
}

/** Con qué pedido falla el plan, si se sabe: cada activo se calcula SOLO (con los cerrados, que también
 *  cuentan: uno listo aparta su producto) y salen los que fallan así. Vacío = ninguno falla solo (el
 *  fallo viene de la combinación) y no se nombra a nadie. Solo para decirlo: el plan no se parte. */
export function pedidosQueRompen(orders: ProductionOrder[], calcular: (orders: ProductionOrder[]) => unknown): ProductionOrder[] {
  const cerrados = pedidosCerrados(orders);
  return pedidosActivos(orders).filter((o) => {
    try {
      calcular([o, ...cerrados]);
      return false;
    } catch {
      return true;
    }
  });
}
