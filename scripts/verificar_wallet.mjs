/**
 * Comprueba los totales de la franja de Wallet (`src/walletTotales.ts`): el neto con los gastos
 * en NEGATIVO, como llegan de `get_wallet_series`.
 *
 * Solo lee. Carga `src/walletTotales.ts` TAL CUAL — no tiene una copia de la regla.
 *
 *   node scripts/verificar_wallet.mjs
 *
 * Y se comprueba a sí mismo: la misma batería se pasa a la fórmula vieja (`ingresos - gastos`,
 * la de la 0.14.0 a la 0.59.1) y TIENE que fallar. Un comprobador que no puede fallar no comprueba.
 */
import { totalesWallet } from "../src/walletTotales.ts";

let fallos = 0;
let cuenta = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};
const B = 1e9;
const cerca = (a, b) => Math.abs(a - b) < 1; // ISK: a la unidad
const todo = () => true;

// El caso del reporte: más gasto que ingreso en el rango.
const DIAS = [
  { date: "2026-11-01", income: 12.0 * B, expense: -9.5 * B },
  { date: "2026-11-15", income: 8.24 * B, expense: -11.62 * B },
  { date: "2026-10-31", income: 99 * B, expense: -1 * B }, // fuera del rango de noviembre
];
const noviembre = (f) => f.startsWith("2026-11");

/** La batería, sobre cualquier implementación del neto. Devuelve cuántos casos fallan. */
function bateria(neto, informar) {
  let mal = 0;
  const chk = (c, m) => {
    if (!c) mal++;
    if (informar) ok(c, m);
  };
  const r = totalesWallet(DIAS, noviembre);
  chk(cerca(r.ingresos, 20.24 * B), "ingresos del rango: 20,24 B (el día de octubre no cuenta)");
  chk(cerca(r.gastos, -21.12 * B), "gastos del rango: -21,12 B, en negativo como llegan");
  chk(cerca(neto(r.ingresos, r.gastos), -0.88 * B), "neto: -0,88 B (no +41,36 B)");
  chk(cerca(neto(5 * B, 0), 5 * B), "sin gastos, el neto son los ingresos");
  chk(cerca(neto(0, -3 * B), -3 * B), "sin ingresos, el neto son los gastos, en negativo");
  const vacio = totalesWallet([], todo);
  chk(vacio.ingresos === 0 && vacio.gastos === 0 && vacio.neto === 0, "sin días, todo a cero");
  return mal;
}

console.log("Wallet — el neto con los gastos en negativo");
bateria((ing, gas) => totalesWallet([{ date: "x", income: ing, expense: gas }], todo).neto, true);
// Y que el neto que da la función es el mismo que se compara arriba.
{
  const r = totalesWallet(DIAS, noviembre);
  ok(cerca(r.neto, -0.88 * B), "totalesWallet().neto del caso del reporte: -0,88 B");
}

console.log("El comprobador salta con la fórmula vieja");
const malViejo = bateria((ing, gas) => ing - gas, false);
ok(malViejo > 0, `la fórmula vieja (ingresos - gastos) falla ${malViejo} caso(s) de la batería`);

console.log(fallos === 0 ? `\n${cuenta}/${cuenta} bien` : `\n${fallos} de ${cuenta} MAL`);
process.exit(fallos === 0 ? 0 : 1);
