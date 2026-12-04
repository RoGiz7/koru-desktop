// Fabricación · Plan: las dos listas para ACTUAR — qué comprar y qué mover — con sus sumas y el texto
// que se copia para la compra múltiple del juego. Puro: sin React ni Tauri, para que lo pruebe
// `verificar_fab_plan.mjs`.
//
// ★ UNA SOLA CUENTA. La usan la cifra de arriba (Visual y Tablas) y las tablas de abajo. Antes había
//   dos filtros «vía Comprar y falta > 0» escritos por separado (uno para la cifra, otro para la
//   tabla): el día que uno cambiara, la cifra y la lista dirían cosas distintas sin que nada fallara.
//
// Lo que no se sabe NO es un cero: una fila sin precio o sin volumen se cuenta aparte (`sinPrecio`,
// `sinVol`) y no suma.
import type { Pieza } from "./fabPlan.ts";

export type FilaCompra = { tid: number; cantidad: number; precio: number | null; total: number | null; m3: number | null };
export type ListaCompra = {
  /** De mayor a menor total; las que no tienen precio, al final (no se sabe cuánto pesan). */
  filas: FilaCompra[];
  /** Suma de los totales con precio. */
  total: number;
  sinPrecio: number;
  /** Suma de los m³ con volumen conocido. */
  m3: number;
  sinVol: number;
};

/** Lo que hay que comprar: las piezas con vía Comprar a las que les falta algo, la cantidad = lo que
 *  falta (lo que ya tienes está descontado). `precios` null = aún no han llegado: todas sin precio. */
export function compraDelPlan(
  piezas: Pieza[],
  precios: ReadonlyMap<number, number> | null,
  vols: ReadonlyMap<number, number>,
): ListaCompra {
  const filas: FilaCompra[] = piezas
    .filter((p) => p.via === "comprar" && p.falta > 0)
    .map((p) => {
      const precio = precios?.get(p.tid) ?? null;
      const vol = vols.get(p.tid);
      return { tid: p.tid, cantidad: p.falta, precio, total: precio != null ? precio * p.falta : null, m3: vol != null ? vol * p.falta : null };
    })
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.tid - b.tid);
  return {
    filas,
    total: filas.reduce((s, f) => s + (f.total ?? 0), 0),
    sinPrecio: filas.filter((f) => f.precio == null).length,
    m3: filas.reduce((s, f) => s + (f.m3 ?? 0), 0),
    sinVol: filas.filter((f) => f.m3 == null).length,
  };
}

/** El texto de «Copiar lista»: una línea por pieza, «nombre<TAB>cantidad», en el orden de la lista.
 *  Es el formato que acepta la compra múltiple del juego (probado por RoGiz7 el 04-12: 31 tipos). */
export function textoCompra(l: ListaCompra, nombre: (t: number) => string): string {
  return l.filas.map((f) => `${nombre(f.tid)}\t${f.cantidad}`).join("\n");
}

export type FilaMover = { tid: number; fuera: number; nave: number; m3: number | null };
export type ListaMover = { filas: FilaMover[]; m3: number; sinVol: number };

/** Lo que el plan cuenta de otra estación o de dentro de una nave: eso hay que moverlo. */
export function moverDelPlan(piezas: Pieza[], vols: ReadonlyMap<number, number>): ListaMover {
  const filas: FilaMover[] = piezas
    .filter((p) => p.fuera > 0 || p.nave > 0)
    .map((p) => {
      const vol = vols.get(p.tid);
      return { tid: p.tid, fuera: p.fuera, nave: p.nave, m3: vol != null ? vol * (p.fuera + p.nave) : null };
    });
  return {
    filas,
    m3: filas.reduce((s, f) => s + (f.m3 ?? 0), 0),
    sinVol: filas.filter((f) => f.m3 == null).length,
  };
}
