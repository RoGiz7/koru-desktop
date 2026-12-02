/**
 * Comprueba la cuenta de Planetología (`src/piFlujo.ts`): lo que SALE de la red, lo que FALTA y el
 * rendimiento de cada fábrica, con la falta de insumos arrastrada de P0 a P4.
 *
 * Solo lee. Carga `src/piFlujo.ts` TAL CUAL — no tiene una copia de la regla. Las colonias y los
 * esquemas son INVENTADOS (typeIDs ficticios, sistema Jita): nada de datos reales.
 *
 *   node scripts/verificar_pi.mjs
 *
 * Y se comprueba a sí mismo, dos veces:
 * - la misma batería se pasa a la regla vieja (sumar la salida de todas las fábricas, la de la
 *   0.60.0 y anteriores) y TIENE que fallar;
 * - y al P0 repartido en toda la red (la cuenta de antes de cuadrarlo por colonia), y TIENE que
 *   fallar el caso 11;
 * - el caso del resto de coma flotante comprueba que el resto EXISTE antes de exigir que no salga.
 * Un comprobador que no puede fallar no comprueba.
 */
import { readFileSync } from "node:fs";
import { calcularPiFlujo, tiersPi } from "../src/piFlujo.ts";

let fallos = 0;
let cuenta = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};
const cerca = (a, b) => a != null && Math.abs(a - b) < 1e-6;

// ---------- Esquemas inventados (misma forma que public/pi_schematics.json) ----------
// P0: 100 A · 101 B · 102 C
// P1: 200 ← A · 201 ← B · 202 ← C (básicas: 3000 cada 30 min → 20; piden 6000/h, dan 40/h)
// P2: 300 ← 200 + 201 (40 + 40 → 5 por hora) · 301 ← 200 (80 → 5 por hora)
// P3: 400 ← 300 (10 → 3 por hora)
// P4: 500 ← 400 + 202 (3 + 40 → 1 por hora): un P4 que pide un P1, como los de verdad
// Diminuta: 203 ← A (3 → 1 cada 10 h): pide 0,3/h, para el resto de coma flotante.
const n = (x) => ({ es: x, en: x });
const ESQ = {
  1: { n: n("P1a"), t: 1800, in: [[100, 3000]], out: [200, 20], pins: [] },
  2: { n: n("P1b"), t: 1800, in: [[101, 3000]], out: [201, 20], pins: [] },
  3: { n: n("P1c"), t: 1800, in: [[102, 3000]], out: [202, 20], pins: [] },
  4: { n: n("P2"), t: 3600, in: [[200, 40], [201, 40]], out: [300, 5], pins: [] },
  5: { n: n("P2 de uno"), t: 3600, in: [[200, 80]], out: [301, 5], pins: [] },
  6: { n: n("P3"), t: 3600, in: [[300, 10]], out: [400, 3], pins: [] },
  7: { n: n("P4"), t: 3600, in: [[400, 3], [202, 40]], out: [500, 1], pins: [] },
  8: { n: n("Diminuta"), t: 36000, in: [[100, 3]], out: [203, 1], pins: [] },
};
const PRECIOS = new Map([
  [100, 1], [101, 1], [102, 1], [200, 400], [201, 400], [202, 400],
  [300, 9000], [301, 9000], [400, 70000], [500, 1_200_000], [203, 5],
]);
const AHORA = Date.parse("2026-01-01T00:00:00Z");
const VIVO = "2026-01-03T00:00:00Z";
const CADUCADO = "2025-12-31T12:00:00Z";

// ---------- Constructor de colonias ----------
/**
 * col(personaje, planeta, { ext: [[tipo, qty, ciclo, caducidad]], fab: [[esquema, n, sinRutaDe?]],
 *                           guardado: [[tipo, cantidad]] })
 * Cada fábrica recibe una ruta desde el almacén por cada insumo, salvo los de `sinRutaDe`
 * ("todos" = ninguna ruta).
 */
function col(personaje, planeta, { ext = [], fab = [], guardado = [] } = {}) {
  let pid = 1;
  const ALM = pid++;
  const pins = [{ pin_id: ALM, type_id: 1, schematic_id: null, expiry_time: null, install_time: null,
    last_cycle_start: null, extractor: null, contents: guardado.map(([type_id, amount]) => ({ type_id, amount })) }];
  const routes = [];
  for (const [tipo, qty, ciclo, cad] of ext) {
    const id = pid++;
    pins.push({ pin_id: id, type_id: 2, schematic_id: null, expiry_time: cad, install_time: null,
      last_cycle_start: null, contents: [],
      extractor: tipo == null
        ? { product_type_id: null, qty_per_cycle: null, cycle_time: null }
        : { product_type_id: tipo, qty_per_cycle: qty, cycle_time: ciclo } });
    if (tipo != null) routes.push({ source_pin_id: id, destination_pin_id: ALM, content_type_id: tipo, quantity: qty });
  }
  for (const [esq, cuantas, sinRutaDe = []] of fab) {
    const s = ESQ[esq];
    for (let k = 0; k < cuantas; k++) {
      const id = pid++;
      pins.push({ pin_id: id, type_id: 3, schematic_id: esq, expiry_time: null, install_time: null,
        last_cycle_start: null, extractor: null, contents: [] });
      for (const [i, q] of s.in) {
        if (sinRutaDe === "todos" || sinRutaDe.includes(i)) continue;
        routes.push({ source_pin_id: ALM, destination_pin_id: id, content_type_id: i, quantity: q });
      }
      routes.push({ source_pin_id: id, destination_pin_id: ALM, content_type_id: s.out[0], quantity: s.out[1] });
    }
  }
  return {
    planet: { system_id: 30000142, system_name: "Jita", planet_id: planeta, character_id: personaje,
      planet_type: "barren", upgrade_level: 4, num_pins: pins.length, last_update: null },
    detalle: { pins, routes },
  };
}

// ---------- La regla vieja, para que la batería se vea fallar ----------
// Hasta la 0.60.0: cada fábrica con esquema produce a pleno ritmo, tenga ruta o no, y todo lo que
// fabrica cuenta como producción. Devuelve la misma forma que calcularPiFlujo para la batería.
function reglaVieja(entrada, esquemas, precios, ahora) {
  const sale = new Map();
  const colonias = [];
  const sumar = (k, v) => sale.set(k, (sale.get(k) ?? 0) + v);
  let parados = 0;
  for (const { planet, detalle } of entrada) {
    const grupos = new Map();
    const extr = new Map();
    for (const pin of detalle.pins) {
      const ex = pin.extractor;
      if (ex) {
        const vivo = ex.product_type_id && ex.qty_per_cycle && ex.cycle_time &&
          !(pin.expiry_time && Date.parse(pin.expiry_time) <= ahora);
        if (!vivo) parados++;
        else extr.set(ex.product_type_id, (extr.get(ex.product_type_id) ?? 0) + (ex.qty_per_cycle * 3600) / ex.cycle_time);
      }
      const s = pin.schematic_id != null ? esquemas[String(pin.schematic_id)] : null;
      if (!s) continue;
      const g = grupos.get(pin.schematic_id) ?? { esquemaId: pin.schematic_id, producto: s.out[0], fabricas: 0,
        conRuta: 0, sinRuta: 0, capacidadHora: 0, rendimiento: 1, ritmoHora: 0, frenadoPor: null, llega: 1, insumosSinRuta: [] };
      g.fabricas++;
      g.conRuta++;
      g.capacidadHora += (s.out[1] * 3600) / s.t;
      g.ritmoHora = g.capacidadHora;
      grupos.set(pin.schematic_id, g);
    }
    // Valor/día: fábricas si las hay; si no, extracción.
    if (grupos.size > 0) for (const g of grupos.values()) sumar(g.producto, g.ritmoHora);
    else for (const [t, v] of extr) sumar(t, v);
    colonias.push({ clave: `${planet.character_id}:${planet.planet_id}`, grupos: [...grupos.values()], excedentes: [],
      extractoresParados: 0 });
  }
  const productos = [...sale].map(([tipo, h]) => {
    const precio = precios.get(tipo) ?? null;
    return { tipo, netoHora: h, faltaHora: 0, gastadoHora: 0, demandaHora: 0, guardado: 0, seGastaEn: [],
      precio, valorDia: precio == null ? null : h * 24 * precio, valorFaltaDia: 0 };
  });
  const conPrecio = productos.every((p) => p.valorDia != null);
  return { colonias, productos, totales: { saleValorDia: productos.reduce((s, p) => s + (p.valorDia ?? 0), 0),
    saleTodoConPrecio: conPrecio, productosQueFaltan: 0, fabricasSinRuta: 0, extractoresParados: parados } };
}

// ---------- El P0 repartido en toda la red (la cuenta antes del 02-12, 11:50) ----------
// Sin copiar la regla: se juntan todas las colonias en UNA (pines y rutas renumerados) y se pasa a
// la cuenta de verdad. Dentro de una colonia el P0 se reparte entero, así que esto es exactamente
// repartirlo en toda la red. El caso 11 TIENE que fallar así.
function p0EnTodaLaRed(entrada, esquemas, precios, ahora) {
  const pins = [];
  const routes = [];
  entrada.forEach(({ detalle }, j) => {
    const off = (j + 1) * 1000;
    for (const p of detalle.pins) pins.push({ ...p, pin_id: p.pin_id + off });
    for (const r of detalle.routes)
      routes.push({ ...r, source_pin_id: r.source_pin_id + off, destination_pin_id: r.destination_pin_id + off });
  });
  return calcularPiFlujo([{ planet: entrada[0].planet, detalle: { pins, routes } }], esquemas, precios, ahora);
}

// ---------- La batería ----------
const P = (r, t) =>
  r.productos.find((p) => p.tipo === t) ??
  { tipo: t, netoHora: 0, faltaHora: 0, gastadoHora: 0, demandaHora: 0, guardado: 0, valorDia: 0, seGastaEn: [] };
const G = (r, ci, producto) => r.colonias[ci]?.grupos.find((g) => g.producto === producto);
const salen = (r) => r.productos.filter((p) => p.netoHora > 0).map((p) => p.tipo).sort((a, b) => a - b);
const iguales = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** La batería, sobre cualquier implementación de la cuenta. Devuelve los casos que fallan. */
function bateria(calc, informar) {
  const mal = [];
  const chk = (c, m) => {
    if (!c) mal.push(m);
    if (informar) ok(c, m);
  };
  const run = (colonias, precios = PRECIOS) => calc(colonias, ESQ, precios, AHORA);

  // 1. Cadena P1 → P4 completa y bien alimentada.
  const cadena = col(1, 1, {
    ext: [[100, 3000, 900, VIVO], [101, 3000, 900, VIVO], [102, 1500, 900, VIVO]],
    fab: [[1, 2], [2, 2], [3, 1], [4, 2], [6, 1], [7, 1]],
  });
  {
    const r = run([cadena]);
    chk(iguales(salen(r), [500]), "1. cadena completa: sale SOLO el P4");
    chk(cerca(P(r, 500).netoHora, 1), "1. el P4 sale a 1/h");
    chk(cerca(r.totales.saleValorDia, 24 * 1_200_000), "1. el total es el del P4: 28,8 M/día, sin intermedios");
    chk(r.totales.productosQueFaltan === 0, "1. no falta nada");
  }

  // 2. Fábrica sin ninguna ruta de entrada.
  {
    const r = run([col(1, 2, { ext: [[100, 1500, 900, VIVO]], fab: [[1, 1, "todos"]] })]);
    const g = G(r, 0, 200);
    chk(g && g.ritmoHora === 0 && g.conRuta === 0, "2. sin ninguna ruta: produce 0");
    chk(g && iguales(g.insumosSinRuta, [100]), "2. sale marcada con el insumo sin ruta");
    chk(P(r, 100).gastadoHora === 0 && cerca(P(r, 100).netoHora, 6000), "2. no gasta: el P0 extraído sale entero");
    chk(P(r, 200).netoHora === 0, "2. su P1 no sale");
    chk(r.totales.fabricasSinRuta === 1, "2. cuenta en «fábricas sin ruta»");
  }

  // 3. Falta la ruta de UNO de dos insumos.
  {
    const r = run([col(1, 3, {
      ext: [[100, 1500, 900, VIVO], [101, 1500, 900, VIVO]],
      fab: [[1, 1], [2, 1], [4, 1, [201]]],
    })]);
    const g = G(r, 0, 300);
    chk(g && g.ritmoHora === 0, "3. falta la ruta de un insumo: produce 0");
    chk(g && iguales(g.insumosSinRuta, [201]), "3. nombra el que falta (201), no el otro");
    chk(P(r, 300).netoHora === 0, "3. su P2 no sale");
    chk(cerca(P(r, 200).netoHora, 40) && cerca(P(r, 201).netoHora, 40), "3. los dos P1 salen enteros: no los gasta");
  }

  // 4. Extractor caducado y fábricas básicas CON ruta.
  {
    const r = run([col(1, 4, { ext: [[100, 3000, 900, CADUCADO]], fab: [[1, 2]], guardado: [[100, 5000]] })]);
    chk(cerca(G(r, 0, 200)?.ritmoHora ?? -1, 0), "4. extractor caducado: el P1 sale a 0");
    chk(salen(r).length === 0 && r.totales.saleValorDia === 0, "4. no se vende nada");
    chk(cerca(P(r, 100).faltaHora, 12000), "4. «te falta» el P0 entero: 12.000/h");
    chk(P(r, 100).guardado === 5000, "4. con lo que había guardado: 5.000");
    chk(r.totales.extractoresParados === 1, "4. el extractor cuenta como parado");
  }
  // 4b. Extractor sin programa.
  {
    const r = run([col(1, 5, { ext: [[null, 0, 0, null]] })]);
    chk(r.totales.extractoresParados === 1 && salen(r).length === 0, "4. extractor sin programa: 0 y parado");
  }

  // 5. Déficit: dos fábricas piden 80/h de un P1 y la red da 40/h.
  {
    const r = run([col(1, 6, {
      ext: [[100, 1500, 900, VIVO], [101, 3000, 900, VIVO]],
      fab: [[1, 1], [2, 2], [4, 2]],
    })]);
    const g = G(r, 0, 300);
    chk(g && cerca(g.rendimiento, 0.5), "5. rinden al 50 %");
    chk(g && cerca(g.ritmoHora, 5) && cerca(g.capacidadHora, 10), "5. la salida es la mitad: 5/h de 10/h");
    chk(g && g.frenadoPor === 200 && cerca(g.llega, 0.5), "5. la frena el 200, que le llega al 50 %");
    chk(cerca(P(r, 200).faltaHora, 40), "5. «te falta» 40/h del 200");
    chk(cerca(P(r, 201).gastadoHora, 40) && cerca(P(r, 201).netoHora, 40), "5. el otro insumo se gasta a la mitad y su sobrante (40/h) sale");
    chk(cerca(P(r, 300).netoHora, 5), "5. sale el P2 que de verdad se hace: 5/h");
  }

  // 6. Dos personajes: uno produce un P1 y el otro lo gasta entero.
  {
    const a = col(1, 7, { ext: [[100, 3000, 900, VIVO]], fab: [[1, 2]] });
    const b = col(2, 8, { fab: [[5, 1]] });
    const r = run([a, b]);
    chk(P(r, 200).netoHora === 0 && P(r, 200).faltaHora === 0, "6. el P1 ni sale ni falta");
    chk(cerca(P(r, 301).netoHora, 5), "6. sale lo que hace el segundo con él");
    const exc = r.colonias[0].excedentes.find((e) => e.tipo === 200);
    chk(exc && iguales(exc.vaA, ["2:8"]), "6. en la colonia del primero, el P1 «va a» la del segundo");
  }

  // 7. P0 extraído de más.
  {
    const r = run([col(1, 9, { ext: [[100, 3750, 900, VIVO]], fab: [[1, 2]] })]);
    chk(cerca(P(r, 100).netoHora, 3000), "7. el sobrante de P0 sale: 15.000 − 12.000 = 3.000/h");
    chk(cerca(P(r, 200).netoHora, 80), "7. y el P1, a pleno ritmo");
  }

  // 8. Precio desconocido de algo que sale.
  {
    const sinP4 = new Map(PRECIOS);
    sinP4.delete(500);
    const r = run([cadena], sinP4);
    chk(r.totales.saleTodoConPrecio === false, "8. sin precio del P4: el total dice que le falta un precio");
    chk(P(r, 500).valorDia === null, "8. el valor del P4 es «desconocido», no 0");
  }

  // 9. Un P4 que pide un P1 además del P3.
  {
    const r = run([cadena]);
    chk(cerca(P(r, 202).demandaHora, 40), "9. la demanda del P1 que pide el P4 cuenta: 40/h");
    chk(P(r, 202).netoHora === 0, "9. y ese P1 no sale: se gasta en el P4");
    // Sin el P3, el P4 no rinde y ese P1 se queda sin gastar.
    const sinP3 = col(1, 10, { ext: [[102, 1500, 900, VIVO]], fab: [[3, 1], [7, 1]] });
    const r2 = run([sinP3]);
    chk(cerca(P(r2, 202).demandaHora, 40) && cerca(P(r2, 202).netoHora, 40), "9. sin P3, el P4 no rinde y su P1 sale");
    chk(cerca(P(r2, 400).faltaHora, 3), "9. y «te falta» el P3: 3/h");
  }

  // 10. Neto que debería ser 0 y da un resto de coma flotante.
  {
    const r = run([col(1, 11, {
      ext: [[100, 1, 36000, VIVO], [100, 1, 36000, VIVO], [100, 1, 36000, VIVO]],
      fab: [[8, 1]],
    })]);
    const resto = 0.1 + 0.1 + 0.1 - 0.3;
    chk(resto !== 0, `10. el resto existe de verdad (${resto.toExponential(1)}): el caso no es de adorno`);
    chk(P(r, 100).netoHora === 0, "10. 3 × 0,1/h extraído − 0,3/h gastado: no sale");
    chk(P(r, 100).faltaHora === 0, "10. ni falta");
  }

  // 11. Dos colonias con el mismo P0: una con de sobra y otra corta. El P0 no viaja.
  {
    const x = col(1, 12, { ext: [[100, 5000, 900, VIVO]], fab: [[1, 2]], guardado: [[100, 9000]] });
    const y = col(1, 13, { ext: [[100, 1000, 900, VIVO]], fab: [[1, 2]], guardado: [[100, 700]] });
    const r = run([x, y]);
    chk(cerca(G(r, 1, 200)?.rendimiento ?? -1, 1 / 3), "11. la colonia corta rinde a 1/3: el sobrante de la otra no la alimenta");
    chk(cerca(P(r, 200).netoHora, 80 + 80 / 3), "11. sale el P1 de verdad: 80 + 26,7 = 106,7/h (no 160)");
    chk(cerca(P(r, 100).netoHora, 8000), "11. el P0 que sobra en una sale: 8.000/h");
    chk(cerca(P(r, 100).faltaHora, 8000), "11. y el que falta en la otra, falta: 8.000/h. No se compensan");
    chk(P(r, 100).guardado === 700, "11. lo guardado que acompaña a la falta es el de la colonia corta (700), no el de las dos");
    const exc = r.colonias[0].excedentes.find((e) => e.tipo === 100);
    chk(exc && exc.vaA.length === 0, "11. el P0 que sobra no «va a» otra colonia");
  }
  return mal;
}

console.log("Planetología — lo que sale de la red, con la falta arrastrada de P0 a P4");
bateria(calcularPiFlujo, true);

console.log("Los esquemas de verdad (public/pi_schematics.json)");
{
  const esq = JSON.parse(readFileSync(new URL("../public/pi_schematics.json", import.meta.url), "utf8"));
  const t = tiersPi(esq);
  const por = [1, 2, 3, 4].map((k) => [...t.values()].filter((v) => v === k).length);
  ok(Object.keys(esq).length === 68, `68 esquemas (hay ${Object.keys(esq).length})`);
  ok(iguales(por, [15, 24, 21, 8]), `P1 15 · P2 24 · P3 21 · P4 8 (sale ${por.join(" · ")})`);
  let salta = false;
  try {
    tiersPi({ 1: { ...ESQ[1], in: [[200, 1]], out: [200, 1] } });
  } catch {
    salta = true;
  }
  ok(salta, "un ciclo en los esquemas se LANZA, no se inventa un tier");
}

console.log("El comprobador salta con la regla vieja y con el P0 repartido en toda la red");
const malViejo = bateria(reglaVieja, false);
ok(malViejo.length > 0, `la regla vieja (salida de todas las fábricas) falla ${malViejo.length} caso(s) de la batería`);
const malRed = bateria(p0EnTodaLaRed, false);
ok(
  malRed.some((m) => m.startsWith("11.")),
  `con el P0 repartido en toda la red falla el caso 11 (${malRed.filter((m) => m.startsWith("11.")).length} de sus comprobaciones)`,
);

console.log(fallos === 0 ? `\n${cuenta}/${cuenta} bien` : `\n${fallos} de ${cuenta} MAL`);
process.exit(fallos === 0 ? 0 : 1);
