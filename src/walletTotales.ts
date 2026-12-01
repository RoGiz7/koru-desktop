/**
 * Los totales de la franja de Wallet (Ingresos / Gastos / Neto) de un rango de días.
 *
 * ⚠️ EL SIGNO DE LOS GASTOS. `WalletDay.expense` llega en NEGATIVO: es la suma de los `amount < 0`
 * del journal (`get_wallet_series`, commands.rs). Así que el neto es `ingresos + gastos`, no
 * `ingresos - gastos`. Con la resta (así estuvo desde la 0.14.0), restar un negativo SUMA: con
 * 20,24 B de ingresos y -21,12 B de gastos, Wallet pintaba +41,36 B de neto cuando era -0,88 B.
 * La gráfica de flujo de al lado ya sumaba bien, y por eso las dos no cuadraban.
 * Ojo: el Resumen mensual usa OTRA convención (`expense_total`, magnitud positiva, y allí el neto
 * sí es una resta). No mezclarlas.
 *
 * Función pura y sin dependencias para que `scripts/verificar_wallet.mjs` la cargue tal cual.
 */
export type DiaWallet = { date: string; income: number; expense: number };

export function totalesWallet(
  dias: readonly DiaWallet[],
  enRango: (fecha: string) => boolean,
): { ingresos: number; gastos: number; neto: number } {
  let ingresos = 0;
  let gastos = 0; // negativo, como llega
  for (const d of dias) {
    if (!enRango(d.date)) continue;
    ingresos += d.income;
    gastos += d.expense;
  }
  return { ingresos, gastos, neto: ingresos + gastos };
}
