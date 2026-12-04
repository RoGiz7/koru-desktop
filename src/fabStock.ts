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

// ---------------------------------------------------------------------------------------------
// Fase 1 — el stock BIEN LEÍDO, para el plan nuevo de Fabricación (`fabPlan.ts`). Las dos funciones
// de arriba se quedan como están: las usan Industria y el Plan de producción, que no se tocan.

/** Dónde está un montón, tal como lo clasifica `get_fab_stock` en Rust (`clasificar_fab_stock`). */
export type DondeStock = "hangar" | "bodega" | "montado" | "ensamblada" | "recuperacion";

/** Una fila de `get_fab_stock`: tipo, cantidad, ubicación RAÍZ y dónde está. */
export type FabStockFila = { type_id: number; quantity: number; location_id: number; donde: DondeStock };

/** El stock de un tipo, repartido. Solo `aqui`, `nave` y `fuera` cuentan para el plan; los otros
 *  tres NO, y van para poder decirlo en pantalla («3 montados en naves: no cuentan»). */
export type StockRepartido = {
  /** En el hangar de alguna de las instalaciones elegidas. */
  aqui: number;
  /** En la bodega de una nave que está en alguna de las instalaciones elegidas: hay que sacarlo. */
  nave: number;
  /** En hangar o bodega en cualquier otro sitio: hay que traerlo. */
  fuera: number;
  montado: number;
  ensambladas: number;
  recuperacion: number;
};

const vacio = (): StockRepartido => ({ aqui: 0, nave: 0, fuera: 0, montado: 0, ensambladas: 0, recuperacion: 0 });

/** Reparte las filas de `get_fab_stock` por tipo.
 *
 *  `instalaciones` = las estructuras de la ficha de fabricar y de la de reaccionar JUNTAS: en esta
 *  fase son un solo «aquí». (Mover material entre las dos es cosa de Transporte, más adelante.)
 *  `null` = ninguna ficha con estructura conocida: entonces todo lo que cuenta va a `aqui`, como hace
 *  hoy el plan — decir «tráelo» de algo que quizá ya está ahí sería inventar un viaje. Con un
 *  conjunto VACÍO, en cambio, sí se sabe: nada está aquí. */
export function repartirStock(
  filas: FabStockFila[],
  instalaciones: Set<number> | null,
): Map<number, StockRepartido> {
  const m = new Map<number, StockRepartido>();
  for (const f of filas) {
    let r = m.get(f.type_id);
    if (!r) m.set(f.type_id, (r = vacio()));
    const q = f.quantity;
    switch (f.donde) {
      case "montado":
        r.montado += q;
        break;
      case "ensamblada":
        r.ensambladas += q;
        break;
      case "recuperacion":
        r.recuperacion += q;
        break;
      case "hangar":
      case "bodega": {
        if (instalaciones == null) r.aqui += q;
        else if (!instalaciones.has(f.location_id)) r.fuera += q;
        else if (f.donde === "hangar") r.aqui += q;
        else r.nave += q;
        break;
      }
      default:
        // Un `donde` que este código no conoce (Rust añadió uno): NO cuenta, y se dice en la consola.
        // Contarlo sería decidir por él si es material; callarlo, perderlo sin rastro.
        console.error("repartirStock: donde desconocido", f);
    }
  }
  return m;
}
