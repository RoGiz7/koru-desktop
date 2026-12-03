// Fabricación — el STOCK con el que cuentan el árbol de Industria y el plan de Pedidos.
//
// Puro (sin React ni invoke). Estaba escrito dos veces, igual, en `industry.tsx` (BomPanel) y en
// `pedidos.tsx`; ahora vive aquí, solo, porque es lo primero que cambia en la fase siguiente y
// tiene su prueba aparte (`scripts/verificar_fabricacion.mjs`, apartado del stock).
//
// ⚠️ COMPORTAMIENTO DE HOY, que se sabe que no es el bueno y NO se toca en la fase 0: se suma por
//   tipo TODO lo que devuelve `get_assets_detail` — también los módulos montados en naves, las
//   naves ensambladas y lo que está en recuperación. Y si la lectura de hangares falla, la pantalla
//   la da por vacía (`.catch(() => setStockRows([]))`) sin avisar. Las dos cosas cambian en la
//   fase del stock.

/** Una fila de `get_assets_detail`: un montón de un tipo en una ubicación RAÍZ (el backend sube
 *  contenedor/nave → estructura con `root_location`). */
export type StockRow = { type_id: number; quantity: number; location_id: number };

/** Stock TOTAL por tipo, de todas tus ubicaciones. */
export function stockTotal(rows: StockRow[]): Map<number, number> {
  const m = new Map<number, number>();
  for (const r of rows) m.set(r.type_id, (m.get(r.type_id) ?? 0) + r.quantity);
  return m;
}

/** Stock EN la estructura de la ficha elegida. `null` si no hay filas todavía o si la ficha no
 *  tiene `structure_id` (ficha manual): ahí «no lo sé» es la respuesta honesta — sin estructura no
 *  hay ubicación que casar, y no fingimos un 0. */
export function stockEnInstalacion(
  rows: StockRow[] | null,
  structureId: number | null | undefined,
): Map<number, number> | null {
  if (rows == null || structureId == null) return null;
  const m = new Map<number, number>();
  for (const r of rows)
    if (r.location_id === structureId) m.set(r.type_id, (m.get(r.type_id) ?? 0) + r.quantity);
  return m;
}
