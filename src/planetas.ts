// El nombre de un planeta: el de su sistema más su índice en números romanos («Jita IV»).
//
// ESI no da el nombre de una colonia; el SDE da su índice (`celestialIndex`). Lo extrae
// scripts/extract_planet_index.py a public/planet_index.json, en un formato compacto que se explica
// allí: `d` = los planet_id ordenados, en diferencias base 36 separadas por comas; `i` = un carácter
// base 36 por planeta con su índice. Módulo PURO (sin React ni i18n): lo prueba
// scripts/verificar_pi.mjs contra el fichero de verdad.

/** public/planet_index.json, tal cual llega. */
export type IndicePlanetasCrudo = { d: string; i: string };

const BASE36 = /^[0-9a-z]+$/;

/** planet_id → índice del planeta en su sistema. ⚠️ Si el fichero viene roto (distinto número de
 *  ids que de índices, o un número que no se lee), LANZA: un índice corrido una posición pondría
 *  a cada colonia el nombre de su vecina, y eso no se nota a simple vista. */
export function descodificarIndicePlanetas(crudo: IndicePlanetasCrudo): Map<number, number> {
  const difs = crudo.d.split(",");
  if (difs.length !== crudo.i.length)
    throw new Error(`planet_index.json: ${difs.length} planetas y ${crudo.i.length} índices`);
  const m = new Map<number, number>();
  let id = 0;
  for (let k = 0; k < difs.length; k++) {
    // ⚠️ Se mira el texto ANTES de leerlo: `parseInt("x!", 36)` da 33 y se calla el «!», así que
    //    un dato roto pasaba por bueno (lo cazó verificar_pi.mjs al escribir esto).
    if (!BASE36.test(difs[k]) || !BASE36.test(crudo.i[k]))
      throw new Error(`planet_index.json: dato ilegible en la posición ${k}`);
    const dif = parseInt(difs[k], 36);
    const idx = parseInt(crudo.i[k], 36);
    if (dif <= 0) throw new Error(`planet_index.json: los ids no van en orden en la posición ${k}`);
    id += dif;
    m.set(id, idx);
  }
  return m;
}

const ROMANOS: [number, string][] = [
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

/** 1 → «I», 4 → «IV», 18 → «XVIII». Hasta 39 basta con estas cinco cifras (el máximo hoy es 18). */
export function romano(n: number): string {
  let s = "";
  for (const [v, r] of ROMANOS)
    while (n >= v) {
      s += r;
      n -= v;
    }
  return s;
}

/** «Jita IV», o null si falta el sistema o el planeta no está en el índice: entonces la pantalla
 *  enseña lo de antes (sistema, tipo y nivel), nunca un nombre inventado. */
export function nombrePlaneta(
  sistema: string | null,
  planetId: number,
  indice: ReadonlyMap<number, number> | null,
): string | null {
  const idx = indice?.get(planetId);
  if (!sistema || idx == null) return null;
  return `${sistema} ${romano(idx)}`;
}
