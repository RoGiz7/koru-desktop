// Las casillas de cantidades del Planificador (cantidad, fábricas, ritmo): de lo escrito solo
// cuentan los DÍGITOS, y siempre es un entero.
//
// ⚠️ La trampa: con `type="number"` + `Number()`, «87.929» —el máximo tal como Koru lo enseña, con
// el punto de los miles— se leía como 87,929 y la cadena salía «para 87» (visto en pantalla el
// 02-12). Aquí punto, coma y espacio son separadores de miles, y no hay decimales: para ritmos
// pequeños están «por día» y «por semana». Por eso «12,5» da 125 (la casilla lo dice en su title).
// La prueba está en scripts/verificar_pi_planificador.mjs.

/** Entero de una casilla; null si no hay ningún dígito (vacía = «lo máximo», o texto sin cifras). */
export function enteroCasilla(s: string): number | null {
  const digitos = s.replace(/\D/g, "");
  if (digitos === "") return null;
  const n = Number(digitos);
  return Number.isSafeInteger(n) ? n : null;
}
