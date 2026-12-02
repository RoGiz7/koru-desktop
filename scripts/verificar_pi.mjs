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
 * - y sin contar lo guardado («ahora» = «sostenido»), y TIENEN que fallar los casos A que tiran de
 *   lo guardado (A3 pide justo que NO se tire, así que ese pasa igual);
 * - el caso del resto de coma flotante comprueba que el resto EXISTE antes de exigir que no salga.
 * Un comprobador que no puede fallar no comprueba.
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { calcularPiFlujo, cicloExtractor, mediaExtractor, tiersPi } from "../src/piFlujo.ts";
import { descodificarIndicePlanetas, nombrePlaneta, romano } from "../src/planetas.ts";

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
  // Los dos nodos cruzados del brief (sección 9), con P0 inventados X = 110 e Y = 111:
  // F1 pide 40/h de X y 40/h de Y · F2 pide 80/h de X · F3 pide 40/h de Y.
  9: { n: n("F1"), t: 3600, in: [[110, 40], [111, 40]], out: [600, 1], pins: [] },
  10: { n: n("F2"), t: 3600, in: [[110, 80]], out: [601, 1], pins: [] },
  11: { n: n("F3"), t: 3600, in: [[111, 40]], out: [602, 1], pins: [] },
};
const PRECIOS = new Map([
  [100, 1], [101, 1], [102, 1], [200, 400], [201, 400], [202, 400],
  [300, 9000], [301, 9000], [400, 70000], [500, 1_200_000], [203, 5],
]);
const AHORA = Date.parse("2026-01-01T00:00:00Z");
const VIVO = "2026-01-03T00:00:00Z";
const CADUCADO = "2025-12-31T12:00:00Z";
/** «Caducan pronto» a menos de 8 h: la mayor de las horas de aviso por defecto (8, 1). */
const UMBRAL = 8;

// ---------- Constructor de colonias ----------
/**
 * col(personaje, planeta, { ext: [[tipo, qty, ciclo, caducidad]], fab: [[esquema, n, sinRutaDe?]],
 *                           guardado: [[tipo, cantidad]], visto: horas })
 * `visto` = hace cuántas horas se abrió la colonia en el juego (`last_update`); sin él, null.
 * Cada fábrica recibe una ruta desde el almacén por cada insumo, salvo los de `sinRutaDe`
 * ("todos" = ninguna ruta).
 */
function col(personaje, planeta, { ext = [], fab = [], guardado = [], visto } = {}) {
  let pid = 1;
  const ALM = pid++;
  const pins = [{ pin_id: ALM, type_id: 1, schematic_id: null, expiry_time: null, install_time: null,
    last_cycle_start: null, extractor: null, contents: guardado.map(([type_id, amount]) => ({ type_id, amount })) }];
  const routes = [];
  // El quinto, opcional, es `install_time`: sin él el ritmo es la base de ESI («≈»), que es lo que
  // usan casi todos los casos de abajo para que sus cuentas sigan siendo de cabeza.
  for (const [tipo, qty, ciclo, cad, inst = null] of ext) {
    const id = pid++;
    pins.push({ pin_id: id, type_id: 2, schematic_id: null, expiry_time: cad, install_time: inst,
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
      planet_type: "barren", upgrade_level: 4, num_pins: pins.length,
      last_update: visto == null ? null : new Date(AHORA - visto * 3_600_000).toISOString() },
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
function p0EnTodaLaRed(entrada, esquemas, precios, ahora, umbral) {
  const pins = [];
  const routes = [];
  entrada.forEach(({ detalle }, j) => {
    const off = (j + 1) * 1000;
    for (const p of detalle.pins) pins.push({ ...p, pin_id: p.pin_id + off });
    for (const r of detalle.routes)
      routes.push({ ...r, source_pin_id: r.source_pin_id + off, destination_pin_id: r.destination_pin_id + off });
  });
  return calcularPiFlujo([{ planet: entrada[0].planet, detalle: { pins, routes } }], esquemas, precios, ahora, umbral);
}

// ---------- Sin lo guardado («ahora» = «sostenido», la cuenta antes del 02-12, 11:55) ----------
// Se vacían los `contents` de todos los pines y se pasa a la cuenta de verdad: sin nada guardado no
// hay nada de lo que tirar. Los casos A TIENEN que fallar así.
function sinGuardado(entrada, esquemas, precios, ahora, umbral) {
  const vacia = entrada.map(({ planet, detalle }) => ({
    planet,
    detalle: { ...detalle, pins: detalle.pins.map((p) => ({ ...p, contents: [] })) },
  }));
  return calcularPiFlujo(vacia, esquemas, precios, ahora, umbral);
}

// ---------- «Te falta» como antes del 02-12, 14:00: toda la falta de raíz cuenta ----------
// La cuenta de verdad, pero con la falta de fuera igual a la falta entera: el P0 de una colonia con
// extractor vuelve a encender «Te falta». Los casos TF1, TF3 y TF5 TIENEN que fallar así.
function todaFaltaDeFuera(entrada, esquemas, precios, ahora, umbral) {
  const r = calcularPiFlujo(entrada, esquemas, precios, ahora, umbral);
  for (const p of r.productos) {
    p.faltaFueraHora = p.faltaHora;
    p.faltaFueraArrastrada = p.faltaArrastrada;
    p.valorFaltaFueraDia = p.valorFaltaDia;
    p.guardadoFueraFalta = p.guardado;
  }
  r.totales.productosQueFaltanFuera = r.totales.productosQueFaltanRaiz;
  r.totales.faltaFueraValorDia = r.totales.faltaValorDia;
  return r;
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
  const run = (colonias, precios = PRECIOS, umbral = UMBRAL) => calc(colonias, ESQ, precios, AHORA, umbral);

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
    chk(P(r2, 202).gastadoHora === 0, "9. sin P3, el P4 no se lleva NADA de ese P1");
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

  // ---- «Ahora»: lo guardado EN la colonia cuenta mientras dure (brief, sección 7) ----
  // La fábrica avanzada pide 80/h de un P1 (200) que la red no produce; hay 800 guardados → da
  // para 10 h.
  const avanzada = (o) => col(1, 20, { fab: [[5, 1]], guardado: [[200, 800]], ...o });

  // A1. P1 que la red no produce, guardado en SU colonia, vista hace una hora.
  {
    const r = run([avanzada({ visto: 1 })]);
    const g = G(r, 0, 301);
    chk(g && g.ritmoHora === 0, "A1. sostenido: 0 (la red no produce el 200)");
    chk(g && g.rendimientoAhora === 1 && cerca(g.ritmoAhoraHora, 5), "A1. ahora: al 100 %, 5/h");
    const t = g?.tiraDeGuardado?.find((x) => x.insumo === 200);
    chk(t && cerca(t.dabaParaHoras, 10) && cerca(t.quedanHoras, 9) && !t.sinFecha, "A1. tira del 200 guardado: daba para 10 h, quedan 9");
    chk(P(r, 301).netoHora === 0 && cerca(P(r, 301).netoAhoraHora, 5), "A1. sale 0 sostenido y 5/h ahora");
    chk(cerca(r.totales.ahoraValorDia, 5 * 24 * 9000) && r.totales.saleValorDia === 0, "A1. el valor de ahora es 1,08 M/día; el sostenido, 0");
    chk(r.totales.ahoraIgualQueSostenido === false && cerca(r.totales.ahoraDuracionMinHoras ?? -1, 9), "A1. los totales dicen que ahora da otra cosa, y que dura 9 h");
    chk(cerca(P(r, 200).faltaHora, 80), "A1. «te falta» no cambia: sale del sostenido (80/h)");
  }

  // A2. Lo mismo, vista hace más horas de las que daba: agotado.
  {
    const r = run([avanzada({ visto: 12 })]);
    const g = G(r, 0, 301);
    chk(g && g.ritmoAhoraHora === 0 && g.tiraDeGuardado?.length === 0, "A2. vista hace 12 h y daba para 10: ahora = sostenido = 0");
    chk(g && g.guardadoAgotado?.length === 1 && g.guardadoAgotado[0].insumo === 200 && cerca(g.guardadoAgotado[0].dabaParaHoras, 10), "A2. y anota que el 200 guardado ya se habrá acabado");
    chk(r.totales.ahoraIgualQueSostenido === true && r.totales.ahoraDuracionMinHoras === null, "A2. los totales: ahora igual que sostenido");
  }

  // A3. El P1 guardado está en OTRA colonia: no cuenta.
  {
    const r = run([col(1, 21, { fab: [[5, 1]], visto: 1 }), col(1, 22, { guardado: [[200, 800]], visto: 1 })]);
    const g = G(r, 0, 301);
    chk(g && g.ritmoAhoraHora === 0 && g.tiraDeGuardado?.length === 0, "A3. lo guardado en otra colonia no la alimenta: ahora 0");
    chk(P(r, 301).netoAhoraHora === 0, "A3. y no sale nada");
  }

  // A4. P0 corto con P0 guardado en la colonia.
  {
    const r = run([col(1, 23, { ext: [[100, 1500, 900, VIVO]], fab: [[1, 2]], guardado: [[100, 60000]], visto: 1 })]);
    const g = G(r, 0, 200);
    chk(g && cerca(g.rendimiento, 0.5) && cerca(g.ritmoHora, 40), "A4. sostenido: proporcional, al 50 % (40/h)");
    chk(g && g.rendimientoAhora === 1 && cerca(g.ritmoAhoraHora, 80), "A4. ahora: entero (80/h)");
    const t = g?.tiraDeGuardado?.find((x) => x.insumo === 100);
    chk(t && cerca(t.dabaParaHoras, 10) && cerca(t.quedanHoras, 9), "A4. 60.000 al gasto de más (6.000/h): daba 10 h, quedan 9");
  }

  // A5. Colonia sin last_update.
  {
    const r = run([avanzada({})]);
    const t = G(r, 0, 301)?.tiraDeGuardado?.find((x) => x.insumo === 200);
    chk(t && t.sinFecha && cerca(t.quedanHoras, 10), "A5. sin last_update: no descuenta (quedan 10 h) y lo marca");
    chk(r.totales.ahoraSinFecha === true, "A5. los totales también lo dicen");
  }

  // A6. En «ahora» va más deprisa y gasta más de su otro insumo.
  {
    const r = run([col(1, 24, { ext: [[101, 3000, 900, VIVO]], fab: [[2, 2], [4, 1]], guardado: [[200, 400]], visto: 1 })]);
    chk(cerca(P(r, 201).netoHora, 80), "A6. sostenido: el P2 no trabaja y el 201 sale entero (80/h)");
    chk(cerca(P(r, 300).netoAhoraHora, 5), "A6. ahora: el P2 trabaja con el 200 guardado (5/h)");
    chk(cerca(P(r, 201).netoAhoraHora, 40), "A6. y gasta 40/h del 201: su sobrante baja a 40/h en ahora, no en sostenido");
  }

  // A7. La que tira de lo guardado toma del FLUJO lo mismo que en el sostenido, y el resto de lo
  //     guardado: no le quita su parte a otra colonia que gasta lo mismo. Una colonia hace 40/h de
  //     200; lo piden dos P2 de un insumo (80/h cada uno), en colonias distintas, y solo una tiene
  //     200 guardado.
  {
    const r = run([
      col(1, 40, { ext: [[100, 1500, 900, VIVO]], fab: [[1, 1]] }),
      col(1, 41, { fab: [[5, 1]], guardado: [[200, 6000]], visto: 1 }),
      col(1, 42, { fab: [[5, 1]] }),
    ]);
    chk(cerca(G(r, 1, 301)?.rendimiento ?? -1, 0.25) && cerca(G(r, 2, 301)?.rendimiento ?? -1, 0.25), "A7. sostenido: las dos al 25 % (40 de 160)");
    chk(G(r, 1, 301)?.rendimientoAhora === 1, "A7. ahora: la que tiene guardado, a pleno");
    chk(cerca(G(r, 2, 301)?.rendimientoAhora ?? -1, 0.25), "A7. y la otra sigue al 25 %: la primera no le quita su parte del flujo");
  }

  // M. Las migajas de lo guardado no cuentan (12.4): lo que no llega a UN ciclo de una fábrica de
  //    esa colonia (aquí 3.000) ni tira ni deja nota. Extractor de 2.000/h para una fábrica que pide
  //    6.000/h: sostenido a 1/3.
  {
    const conGuardado = (n) => run([col(1, 80, { ext: [[100, 500, 900, VIVO]], fab: [[1, 1]], guardado: [[100, n]], visto: 0 })]);
    const r1 = conGuardado(928);
    const g1 = G(r1, 0, 200);
    chk(g1?.tiraDeGuardado?.length === 0 && g1?.guardadoAgotado?.length === 0, "M1. 928 guardadas y ciclos de 3.000: sin nota");
    chk(r1.totales?.ahoraIgualQueSostenido === true && g1 && cerca(g1.rendimientoAhora, g1.rendimiento), "M1. y «ahora» igual que «sostenido»");
    const r2 = conGuardado(3000);
    const g2 = G(r2, 0, 200);
    chk(g2?.tiraDeGuardado?.length === 1 && g2.rendimientoAhora > g2.rendimiento, "M2. con 3.000 justas, cuenta: tira de lo guardado");
  }

  // U. «Caducan pronto» usa el umbral que se le pasa (la mayor hora de aviso), no 24 h fijas (12.3).
  {
    const en = (h) => new Date(AHORA + h * 3_600_000).toISOString();
    const red = [col(1, 70, { ext: [[100, 1000, 900, en(20)], [101, 1000, 900, en(6)], [102, 1000, 900, en(0.5)]] })];
    const r8 = run(red);
    chk(r8.totales?.caducanPronto === 2 && r8.colonias?.[0]?.caducanPronto === 2, "U. con umbral 8 h: caducan pronto 2 de 3 (6 h y 0,5 h; no la de 20 h)");
    chk(r8.totales?.umbralCaducaHoras === 8, "U. el umbral sale en los totales, para el rótulo");
    const r24 = run(red, PRECIOS, 24);
    chk(r24.totales?.caducanPronto === 3, "U. con umbral 24 h: las tres");
  }

  // TF. «Te falta» es lo que hay que traer de fuera (brief, 12.2). El P0 que le falta a una
  //     colonia CON extractor no cuenta (lo explica su extractor); el motor lo sigue calculando igual.
  {
    // TF1. Extractor en marcha (4.000/h) y dos fábricas que piden 12.000/h: lo habitual.
    const r = run([col(1, 60, { ext: [[100, 1000, 900, VIVO]], fab: [[1, 2]] })]);
    const p = P(r, 100);
    chk(p && cerca(p.faltaHora, 8000) && p.faltaFueraHora === 0, "TF1. con extractor: la falta sigue (8.000/h) pero no es de fuera");
    chk(r.totales.productosQueFaltanFuera === 0 && r.totales.productosQueFaltanRaiz === 1, "TF1. «Te falta» a 0; el total viejo sigue contándola");
    chk(p && p.valorFaltaFueraDia === 0 && r.totales.faltaFueraValorDia === 0, "TF1. y no se valora");
    const e = r.colonias?.[0]?.extraccion?.find((x) => x.tipo === 100);
    chk(e && cerca(e.pideHora, 12000) && cerca(e.porHora, 4000), "TF1. el extractor sabe lo que piden sus fábricas: 4.000 de 12.000/h");
    // TF2. Planeta de fábricas, sin ningún extractor: el P0 que le falta sí es de fuera.
    const r2 = run([col(1, 61, { fab: [[1, 1]] })]);
    const p2 = P(r2, 100);
    chk(p2 && cerca(p2.faltaFueraHora, 6000) && r2.totales.productosQueFaltanFuera === 1, "TF2. sin extractor: falta de fuera, 6.000/h, y cuenta");
    chk(p2 && cerca(p2.valorFaltaFueraDia, 6000 * 24), "TF2. y se valora");
    // TF3. Extractor parado: tampoco es de fuera (basta reprogramarlo).
    const r3 = run([col(1, 62, { ext: [[100, 1000, 900, CADUCADO]], fab: [[1, 1]] })]);
    chk(P(r3, 100)?.faltaFueraHora === 0 && r3.totales.productosQueFaltanFuera === 0, "TF3. extractor parado: no es de fuera");
    // TF4. Del P1 en adelante no cambia nada, aunque la colonia tenga extractor (de otra cosa).
    const r4 = run([col(1, 63, { ext: [[101, 1000, 900, VIVO]], fab: [[5, 1]] })]);
    const p4 = P(r4, 200);
    chk(p4 && cerca(p4.faltaHora, 80) && cerca(p4.faltaFueraHora, 80) && r4.totales.productosQueFaltanFuera === 1, "TF4. el P1 que falta es de fuera, con extractor o sin él");
    // TF5. El mismo P0 en dos colonias: una con extractor corto y otra sin extractor. Solo la segunda.
    const r5 = run([col(1, 64, { ext: [[100, 1000, 900, VIVO]], fab: [[1, 2]], guardado: [[100, 500]] }), col(1, 65, { fab: [[1, 1]], guardado: [[100, 700]] })]);
    const p5 = P(r5, 100);
    chk(p5 && cerca(p5.faltaHora, 8000 + 6000) && cerca(p5.faltaFueraHora, 6000), "TF5. dos colonias: falta 14.000/h, de fuera solo los 6.000 de la que no extrae");
    chk(p5 && p5.guardadoFueraFalta === 700 && p5.guardado === 1200, "TF5. lo guardado de fuera es solo el de esa colonia (700)");
  }

  // E1. El extractor con su programa entero: la media de la fórmula del juego, no la base × 4.
  //     Base 7211, ciclos de 900 s, 24 h → 538.693 en total (caso fijo de abajo) → 22.445,54/h.
  {
    const ini = "2025-12-31T12:00:00Z";
    const fin = "2026-01-01T12:00:00Z";
    const r = run([col(1, 50, { ext: [[100, 7211, 900, fin, ini]] })]);
    const e = r.colonias?.[0]?.extraccion?.[0];
    chk(e && cerca(e.porHora, 538693 / 24) && e.ritmoAprox === false, "E1. con install_time, la media del programa: 22.445,54/h");
    const r2 = run([col(1, 51, { ext: [[100, 7211, 900, fin]] })]);
    const e2 = r2.colonias?.[0]?.extraccion?.[0];
    chk(e2 && cerca(e2.porHora, 7211 * 4) && e2.ritmoAprox === true, "E1. sin install_time, la base por hora y marcado «≈» (ritmoAprox)");
  }

  // ---- El reparto: el llenado progresivo (brief, sección 9) ----

  // R1. El de la sección 8: una fábrica frenada por un insumo que nadie produce no se lleva el P1
  //     compartido; la que sí puede trabajar se lo queda.
  {
    const r = run([col(1, 30, { ext: [[100, 1500, 900, VIVO]], fab: [[1, 1], [4, 1], [5, 1]] })]);
    chk(cerca(G(r, 0, 301)?.rendimiento ?? -1, 0.5), "R1. la que puede trabajar, al 50 %");
    chk(G(r, 0, 300)?.rendimiento === 0, "R1. la que no puede (no hay 201), a 0");
    chk(P(r, 200).netoHora === 0, "R1. del P1 compartido no sale nada");
    chk(cerca(P(r, 200).faltaHora, 40), "R1. del P1 compartido faltan 40/h (no 80)");
    chk(cerca(P(r, 201).faltaHora, 40) && P(r, 201).faltaArrastrada === false, "R1. la falta de la parada está en el 201, que nadie le da (40/h, de raíz)");
    const g = G(r, 0, 300);
    chk(g && g.frenadoPor === 201 && g.frenadoSinOferta === true, "R1. la frena el 201, y «no lo produce tu red»");
  }

  // R2. Un P2 con sus dos P1 a medias (el caso que hacía oscilar la sección 8).
  {
    const r = run([col(1, 31, { ext: [[100, 1500, 900, VIVO], [101, 1500, 900, VIVO]], fab: [[1, 1], [2, 1], [4, 2]] })]);
    chk(cerca(G(r, 0, 300)?.rendimiento ?? -1, 0.5), "R2. los dos P1 a medias: el P2, al 50 %");
    chk(cerca(P(r, 200).faltaHora, 40) && cerca(P(r, 201).faltaHora, 40), "R2. faltan 40/h de cada uno");
    chk(P(r, 200).netoHora === 0 && P(r, 201).netoHora === 0, "R2. y no sale ninguno");
  }

  // R3. Dos nodos cruzados, calculado a mano: X da 40/h (F1 40, F2 80); Y da 10/h (F1 40, F3 40).
  //     Y se agota primero, a 1/8: F1 y F3 se quedan ahí. X: F1 gasta 5 y F2 se queda los 35
  //     restantes de sus 80: 35/80 = 0,4375.
  {
    const r = run([col(1, 32, { ext: [[110, 10, 900, VIVO], [111, 10, 3600, VIVO]], fab: [[9, 1], [10, 1], [11, 1]] })]);
    chk(cerca(G(r, 0, 600)?.rendimiento ?? -1, 1 / 8), "R3. F1 = 1/8");
    chk(cerca(G(r, 0, 602)?.rendimiento ?? -1, 1 / 8), "R3. F3 = 1/8");
    chk(cerca(G(r, 0, 601)?.rendimiento ?? -1, 0.4375), "R3. F2 = 0,4375");
    chk(cerca(P(r, 110).gastadoHora, 40) && P(r, 110).netoHora === 0, "R3. X se gasta entero (5 + 35)");
    chk(cerca(P(r, 111).gastadoHora, 10) && P(r, 111).netoHora === 0, "R3. Y se gasta entero (5 + 5)");
  }

  // R4. Cadena con el productor frenado: el P0 da para el 50 % de las básicas, y el P2 que gasta
  //     su P1 sigue al que produce.
  {
    const r = run([col(1, 33, { ext: [[100, 1500, 900, VIVO]], fab: [[1, 2], [5, 1]] })]);
    chk(cerca(G(r, 0, 200)?.rendimiento ?? -1, 0.5), "R4. las básicas, al 50 % (les falta P0)");
    chk(cerca(G(r, 0, 301)?.rendimiento ?? -1, 0.5) && cerca(G(r, 0, 301)?.ritmoHora ?? -1, 2.5), "R4. el que gasta su P1 sigue al que produce: 50 %, 2,5/h");
    chk(cerca(P(r, 100).faltaHora, 6000) && P(r, 100).faltaArrastrada === false, "R4. falta P0 (6.000/h), de raíz");
    chk(cerca(P(r, 200).faltaHora, 40) && P(r, 200).faltaArrastrada === true, "R4. falta P1 (40/h), ARRASTRADA: falta porque falta el P0");
    chk(r.totales.productosQueFaltanRaiz === 1 && r.totales.productosQueFaltan === 2, "R4. en los totales: 2 que faltan, 1 de raíz");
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

console.log("El comprobador salta con la regla vieja, con el P0 repartido en toda la red y sin lo guardado");
const malViejo = bateria(reglaVieja, false);
ok(malViejo.length > 0, `la regla vieja (salida de todas las fábricas) falla ${malViejo.length} caso(s) de la batería`);
const malRed = bateria(p0EnTodaLaRed, false);
ok(
  malRed.some((m) => m.startsWith("11.")),
  `con el P0 repartido en toda la red falla el caso 11 (${malRed.filter((m) => m.startsWith("11.")).length} de sus comprobaciones)`,
);
const malSinG = bateria(sinGuardado, false);
const casosA = new Set(malSinG.filter((m) => m.startsWith("A")).map((m) => m.slice(0, 2)));
ok(
  ["A1", "A4", "A5", "A6"].every((c) => casosA.has(c)),
  `sin contar lo guardado fallan los casos que tiran de él: ${[...casosA].sort().join(", ")}`,
);

const malTF = bateria(todaFaltaDeFuera, false);
const casosTF = new Set(malTF.filter((m) => m.startsWith("TF")).map((m) => m.slice(0, 3)));
ok(
  ["TF1", "TF3", "TF5"].every((c) => casosTF.has(c)) && !casosTF.has("TF2") && !casosTF.has("TF4"),
  `con toda la falta como de fuera fallan los casos del P0 con extractor: ${[...casosTF].sort().join(", ")}`,
);

// ---------- El reparto a pleno ritmo de 4e165df ----------
// La versión del commit 4e165df, sacada de git tal cual (no una copia a mano): repartía cada insumo
// entre todas las fábricas que lo piden A PLENO RITMO. R1, R3 y R4 TIENEN que fallar con ella. R2 no:
// un P2 con sus dos P1 a medias ya salía bien repartiendo a pleno ritmo; ese caso es el que hacía
// OSCILAR la «demanda útil» de la sección 8, que nunca llegó a un commit.
// Si git no la encuentra (un clon sin historia), esto revienta: mejor que saltárselo callando.
{
  const dir = mkdtempSync(join(tmpdir(), "koru-verificar-pi-"));
  const ruta = join(dir, "piFlujo_4e165df.ts");
  writeFileSync(ruta, execFileSync("git", ["show", "4e165df:src/piFlujo.ts"], { encoding: "utf8" }));
  const viejo = await import(pathToFileURL(ruta).href);
  const malPleno = bateria(viejo.calcularPiFlujo, false);
  const casosR = [...new Set(malPleno.filter((m) => m.startsWith("R")).map((m) => m.slice(0, 2)))].sort();
  ok(
    ["R1", "R3", "R4"].every((c) => casosR.includes(c)),
    `con el reparto a pleno ritmo de 4e165df fallan los casos del llenado: ${casosR.join(", ")}`,
  );
}

// ---------- Las migajas, con la cuenta de df14163 (antes del 12.4) ----------
// Sacada de git, como la de 4e165df: con ella lo guardado cuenta desde 1 unidad y M1 TIENE que
// fallar; M2 no (3.000 justas ya contaban).
{
  const dir = mkdtempSync(join(tmpdir(), "koru-verificar-pi-"));
  const ruta = join(dir, "piFlujo_df14163.ts");
  writeFileSync(ruta, execFileSync("git", ["show", "df14163:src/piFlujo.ts"], { encoding: "utf8" }));
  const previo = await import(pathToFileURL(ruta).href);
  const casosM = [...new Set(bateria(previo.calcularPiFlujo, false).filter((m) => m.startsWith("M")).map((m) => m.slice(0, 2)))].sort();
  ok(
    casosM.includes("M1") && !casosM.includes("M2"),
    `con lo guardado contando desde 1 unidad (df14163) falla M1 y no M2: ${casosM.join(", ") || "ninguno"}`,
  );
}

// ---------- El ritmo del extractor: los cuatro casos fijos (brief, 12.1) ----------
// Cuatro programas de 24 h con ciclos de 900 s (96 ciclos): base → total → media por hora, tal como
// los da la ventana del juego. Solo números. La cuenta vieja (base × 3600 / cycle_time) TIENE que
// fallarlos los cuatro: si no, estos casos no distinguen nada.
console.log("El ritmo del extractor: la fórmula del juego (ciclos de 15 min)");
{
  const CASOS = [
    [7211, 538693, 22446],
    [6884, 489725, 20405],
    [9976, 708894, 29537],
    [7510, 534327, 22264],
  ];
  const INI = "2026-01-01T00:00:00Z";
  const FIN = "2026-01-02T00:00:00Z";
  const casos = (f) =>
    CASOS.filter(([base, total, media]) => {
      const r = f(base, 900, INI, FIN);
      return !(r.total === total && Math.round(r.mediaHora) === media && r.ciclos === 96 && r.aprox === false);
    }).map(([b]) => b);
  const mal = casos(mediaExtractor);
  ok(mal.length === 0, `los cuatro casos, a la unidad (total y media por hora)${mal.length ? `; fallan ${mal.join(", ")}` : ""}`);
  const vieja = (base, ct) => ({ mediaHora: (base * 3600) / ct, total: ((base * 3600) / ct) * 24, ciclos: 96, aprox: false });
  ok(casos(vieja).length === 4, "la cuenta vieja (base × 3600 / cycle_time) falla los cuatro");
  // Los cinco de CICLO (02-12, programas ya en marcha): base → lo que da el ciclo de índice 5, la
  // «Producción del ciclo actual» de la ventana del juego a 1 h 34 min de iniciar (el juego enseña
  // el ciclo floor(transcurrido / cycle_time) − 1). Una segunda cifra, independiente de la media.
  const CICLOS = [
    [6772, 6352],
    [7142, 6699],
    [9138, 8572],
    [7152, 6709],
    [7280, 6829],
  ];
  const malCiclo = CICLOS.filter(([base, v]) => cicloExtractor(base, 900, 5) !== v).map(([b]) => b);
  ok(malCiclo.length === 0, `los cinco ciclos de índice 5, a la unidad${malCiclo.length ? `; fallan ${malCiclo.join(", ")}` : ""}`);
  // Controles: la base sola (lo que se creía que salía por ciclo) y el ciclo de índice 6 (sin el
  // «− 1» del juego) TIENEN que fallarlos los cinco.
  ok(CICLOS.every(([base, v]) => base !== v), "la base sola (qty_per_cycle) falla los cinco");
  ok(CICLOS.every(([base, v]) => cicloExtractor(base, 900, 6) !== v), "el ciclo de índice 6 falla los cinco");
  // Una sola fórmula: la media es la suma de los ciclos.
  ok(
    CASOS.every(([base, total]) => Array.from({ length: 96 }, (_, i) => cicloExtractor(base, 900, i)).reduce((a, b) => a + b, 0) === total),
    "la suma de los 96 ciclos es el total de cada caso fijo",
  );
  const sin = mediaExtractor(7211, 900, null, FIN);
  const sinFin = mediaExtractor(7211, 900, INI, null);
  ok(sin.aprox && sinFin.aprox && sin.mediaHora === 7211 * 4 && sin.total === null, "sin install_time o sin caducidad: la base por hora, marcada aprox");
}

// ---------- El nombre del planeta (src/planetas.ts + public/planet_index.json) ----------
// Lo conocido sale del SDE 3766037 (mapPlanets.jsonl), mirado a mano al escribir esto: los ocho
// planetas de Jita, el de índice más alto y el último id. Si el fichero se regenera corrido una
// posición, a cada colonia le tocaría el nombre de su vecina: esto lo caza.
console.log("El nombre del planeta (public/planet_index.json)");
{
  const crudo = JSON.parse(readFileSync(new URL("../public/planet_index.json", import.meta.url), "utf8"));
  const idx = descodificarIndicePlanetas(crudo);
  ok(idx.size === 68407, `68.407 planetas en el índice (salen ${idx.size})`);
  const jita = [40009077, 40009078, 40009080, 40009082, 40009098, 40009116, 40009119, 40009123];
  ok(jita.every((id, k) => idx.get(id) === k + 1), "los ocho planetas de Jita, del I al VIII");
  ok(idx.get(40174077) === 18 && idx.get(40509884) === 7, "el de índice más alto (18) y el último id (7)");
  ok(
    romano(1) === "I" && romano(4) === "IV" && romano(9) === "IX" && romano(14) === "XIV" && romano(18) === "XVIII",
    "romanos: I, IV, IX, XIV, XVIII",
  );
  ok(nombrePlaneta("Jita", 40009082, idx) === "Jita IV", "40009082 se llama «Jita IV»");
  ok(
    nombrePlaneta("Jita", 1, idx) === null && nombrePlaneta(null, 40009082, idx) === null && nombrePlaneta("Jita", 40009082, null) === null,
    "sin planeta en el índice, sin sistema o sin índice: null, nunca un nombre inventado",
  );
  let lanza = 0;
  for (const roto of [{ d: crudo.d, i: crudo.i.slice(1) }, { d: "1,x!,3", i: "123" }]) {
    try {
      descodificarIndicePlanetas(roto);
    } catch {
      lanza++;
    }
  }
  ok(lanza === 2, "un índice roto (uno de menos, o ilegible) LANZA, no corre los nombres");
}

// ---------- Estrés: las propiedades 1 y 2 sobre redes al azar, con semilla FIJA ----------
// Redes inventadas con los 68 esquemas de verdad: cadenas armadas hacia abajo desde un producto al
// azar, con P0 en la colonia de sus básicas, P1 o más en otras colonias, rutas que a veces faltan,
// extractores caducados, cosas guardadas y fechas. Nada de datos reales.
// Las propiedades se comprueban RECALCULANDO cada nodo desde lo que devuelve la cuenta (extracción
// y ritmo de cada grupo), no fiándose de sus sumas.
console.log("Estrés: las propiedades 1 y 2 del llenado, sobre redes al azar con semilla fija");
{
  const ESQV = JSON.parse(readFileSync(new URL("../public/pi_schematics.json", import.meta.url), "utf8"));
  const tierV = tiersPi(ESQV);
  const tierDe = (t) => tierV.get(t) ?? 0;
  const fabrica = new Map(Object.entries(ESQV).map(([id, e]) => [e.out[0], Number(id)]));
  const ids = Object.keys(ESQV).map(Number);
  let semilla = 20261202;
  const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
  const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
  const REDES = 1500;
  let cumplen = 0;
  let mal1 = 0;
  let mal2 = 0;
  let revientan = 0;
  let maxGrupos = 0;
  let aMedias = 0;
  for (let k = 0; k < REDES; k++) {
    const nCol = entre(1, 5);
    const cols = Array.from({ length: nCol }, () => ({ ext: [], fab: new Map(), guardado: [] }));
    // Arma hacia abajo: cada insumo, con probabilidad, tiene quien lo haga (un P0, su extractor en
    // la MISMA colonia; lo demás, en una colonia cualquiera).
    const armar = (tipo, c, prof) => {
      const e = fabrica.get(tipo);
      if (e == null) {
        if (azar() < 0.8) cols[c].ext.push([tipo, entre(200, 12000), 900, azar() < 0.15 ? CADUCADO : VIVO]);
        return;
      }
      cols[c].fab.set(e, (cols[c].fab.get(e) ?? 0) + entre(1, 4));
      for (const [i] of ESQV[e].in) {
        if (azar() < 0.8) armar(i, fabrica.has(i) ? entre(0, nCol - 1) : c, prof + 1);
      }
      if (azar() < 0.2) cols[c].guardado.push([ESQV[e].in[0][0], entre(100, 50000)]);
    };
    for (let j = entre(1, 3); j > 0; j--) armar(ESQV[ids[entre(0, ids.length - 1)]].out[0], entre(0, nCol - 1), 0);
    const entrada = cols.map((c, ci) => {
      const fab = [...c.fab].map(([e, nf]) => [e, nf, azar() < 0.1 ? [ESQV[e].in[0][0]] : []]);
      const visto = azar() < 0.3 ? undefined : entre(0, 72);
      const x = col(1, 100 + ci, { ext: c.ext, fab: [], guardado: c.guardado, visto });
      // `col` arma los pines con ESQ (los inventados); aquí hacen falta los de verdad.
      let pid = x.detalle.pins.length + 1;
      for (const [e, nf, sinRutaDe] of fab) {
        for (let q = 0; q < nf; q++) {
          const id = pid++;
          x.detalle.pins.push({ pin_id: id, type_id: 3, schematic_id: e, expiry_time: null, install_time: null,
            last_cycle_start: null, extractor: null, contents: [] });
          for (const [i] of ESQV[e].in)
            if (!sinRutaDe.includes(i)) x.detalle.routes.push({ source_pin_id: 1, destination_pin_id: id, content_type_id: i, quantity: 1 });
        }
      }
      return x;
    });
    let r;
    try {
      r = calcularPiFlujo(entrada, ESQV, new Map(), AHORA, UMBRAL);
    } catch (e) {
      revientan++;
      if (revientan <= 3) console.log("  ✗ red", k, "revienta:", e.message);
      continue;
    }
    // Recalcula cada nodo: P0 por colonia, lo demás en toda la red.
    const nodoDe = (ci, t) => (tierDe(t) === 0 ? `${ci}|${t}` : `R|${t}`);
    const of = new Map();
    const ga = new Map();
    const sumar = (m, k2, v) => m.set(k2, (m.get(k2) ?? 0) + v);
    const grupos = [];
    r.colonias.forEach((c, ci) => {
      for (const e of c.extraccion) if (e.tipo != null) sumar(of, nodoDe(ci, e.tipo), e.porHora);
      for (const g of c.grupos) {
        if (g.conRuta === 0) continue;
        const e = ESQV[g.esquemaId];
        const ins = e.in.map(([i, q]) => ({ nodo: nodoDe(ci, i), pide: (q * 3600 / e.t) * g.conRuta }));
        sumar(of, nodoDe(ci, g.producto), (e.out[1] * 3600 / e.t) * g.conRuta * g.rendimiento);
        for (const c2 of ins) sumar(ga, c2.nodo, c2.pide * g.rendimiento);
        grupos.push({ g, ins });
      }
    });
    maxGrupos = Math.max(maxGrupos, grupos.length);
    if (grupos.some(({ g }) => g.rendimiento > 1e-9 && g.rendimiento < 1 - 1e-9)) aMedias++;
    const tol = (n) => 1e-6 * Math.max(1, of.get(n) ?? 0);
    let bien = true;
    for (const [n, gasto] of ga) {
      if (gasto > (of.get(n) ?? 0) + tol(n)) {
        bien = false;
        mal1++;
        if (mal1 <= 3) console.log("  ✗ propiedad 1, red", k, "nodo", n, "gasta", gasto, "de", of.get(n) ?? 0);
        break;
      }
    }
    for (const { g, ins } of grupos) {
      if (g.rendimiento >= 1 - 1e-9) continue;
      if (!ins.some((c2) => (of.get(c2.nodo) ?? 0) - (ga.get(c2.nodo) ?? 0) <= tol(c2.nodo))) {
        bien = false;
        mal2++;
        if (mal2 <= 3) console.log("  ✗ propiedad 2, red", k, "grupo", g.esquemaId, "al", g.rendimiento, "sin insumo agotado");
        break;
      }
    }
    if (bien) cumplen++;
  }
  ok(revientan === 0, `ninguna red revienta (${revientan} de ${REDES})`);
  ok(mal1 === 0, `propiedad 1, cabe: en ningún nodo se gasta más de lo que hay (fallan ${mal1} de ${REDES})`);
  ok(mal2 === 0, `propiedad 2, nadie parado pudiendo trabajar (fallan ${mal2} de ${REDES})`);
  ok(cumplen === REDES, `cumplen las dos ${cumplen} de ${REDES} redes (la más grande, ${maxGrupos} grupos de fábricas)`);
  // Que el estrés no sea de adorno: buena parte de las redes tienen que tener fábricas frenadas a
  // medias (ni a 0 ni a pleno), que es donde las propiedades se juegan algo.
  ok(aMedias >= REDES / 4, `el estrés no es de adorno: ${aMedias} de ${REDES} redes tienen fábricas a medias`);
}

console.log(fallos === 0 ? `\n${cuenta}/${cuenta} bien` : `\n${fallos} de ${cuenta} MAL`);
process.exit(fallos === 0 ? 0 : 1);
