// Planetología: de qué tipos se piden precios (`get_type_prices`, el prices_map local, sin red).
//
// ⚠️ De TODOS los tipos de PI, no de los que hay en tus pines. Antes se pedían solo los de tus
//   colonias (lo que extraes y lo que entra y sale de tus fábricas), y Posible —que enseña justo lo
//   que todavía NO fabricas— salía casi entero «sin precio». En Node no se vio porque el banco de
//   pruebas inventaba precio para todo. Son 83 tipos: pedirlos todos no cuesta nada.
//
// Sin importar nada que no sea tipos: lo lee también Node, en scripts/verificar_pi_posible.mjs.
import type { PiSchematic } from "./types";

/** Los 15 P0 (si ya cargó pi_p0_planets.json) más la entrada y la salida de cada esquema. Los P0
 *  salen también como entrada de los esquemas de P1; la tabla de P0 es por si un día no. */
export function tiposPiConPrecio(
  esquemas: Readonly<Record<string, PiSchematic>>,
  p0table: { p0: Record<string, unknown> } | null,
): number[] {
  const ids = new Set<number>();
  for (const k of Object.keys(p0table?.p0 ?? {})) ids.add(Number(k));
  for (const s of Object.values(esquemas)) {
    ids.add(s.out[0]);
    for (const [t] of s.in) ids.add(t);
  }
  return [...ids].sort((a, b) => a - b);
}
