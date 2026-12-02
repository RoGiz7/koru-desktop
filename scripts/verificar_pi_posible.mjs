// Comprobador de src/piPosible.ts: Planetología · Posible (brief de la fase 2, reglas A y B).
//
//   node scripts/verificar_pi_posible.mjs
//
// Datos inventados, sin sistemas ni personajes reales (los planetas de prueba son de Jita, como
// en verificar_pi.mjs). Más el caso de los cinco excedentes de RoGiz7 con los esquemas de verdad
// (public/pi_schematics.json): solo números y nombres de producto.
//
// ⚠️ La batería se pasa también a dos cuentas equivocadas que TIENEN que fallar sus casos: una que
//   reparte el excedente entre los candidatos que lo comparten (A4) y otra que cuenta lo guardado
//   por debajo de un ciclo (B2). Si no fallan, los casos no distinguen nada.
import { readFileSync } from "node:fs";
import { calcularPosible } from "../src/piPosible.ts";
import { tiposPiConPrecio } from "../src/piPrecios.ts";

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

// ---------- Esquemas inventados ----------
// P0: 100 · 101 · 102 · 103          P1: 200 ← 100 · 201 ← 101 · 202 ← 102 · 203 ← 103
// P2: 300 ← 200 + 201 (40 + 40 por hora → 5/h; un ciclo de 1 h: 40 + 40 → 5)
//     301 ← 200 + 201 (otro que comparte lo mismo: 20 + 20 → 2)
//     310, 311, 312 ← 200 + 202 · 313 ← 200 + 203 (a falta de uno)
//     320 ← 202 + 203 (a falta de dos)
//     330 ← 200 + 201, 10 + 10 por ciclo → 3 (el de B; ciclo de 1 h)
const n = (x) => ({ es: x, en: x });
const ESQ = {
  1: { n: n("A"), t: 1800, in: [[100, 3000]], out: [200, 20], pins: [] },
  2: { n: n("B"), t: 1800, in: [[101, 3000]], out: [201, 20], pins: [] },
  3: { n: n("C"), t: 1800, in: [[102, 3000]], out: [202, 20], pins: [] },
  4: { n: n("D"), t: 1800, in: [[103, 3000]], out: [203, 20], pins: [] },
  10: { n: n("P2a"), t: 3600, in: [[200, 40], [201, 40]], out: [300, 5], pins: [] },
};
const ESQ_A3 = { ...ESQ, 11: { n: n("P2b"), t: 3600, in: [[200, 20], [201, 20]], out: [301, 2], pins: [] } };
const ESQ_A4 = {
  ...ESQ,
  20: { n: n("X1"), t: 3600, in: [[200, 40], [202, 40]], out: [310, 5], pins: [] },
  21: { n: n("X2"), t: 3600, in: [[200, 40], [202, 40]], out: [311, 5], pins: [] },
  22: { n: n("X3"), t: 3600, in: [[200, 40], [202, 40]], out: [312, 5], pins: [] },
  23: { n: n("Y1"), t: 3600, in: [[200, 40], [203, 40]], out: [313, 5], pins: [] },
  24: { n: n("Z1"), t: 3600, in: [[202, 40], [203, 40], [200, 40]], out: [320, 5], pins: [] },
  25: { n: n("Z2"), t: 3600, in: [[202, 40], [203, 40], [201, 40]], out: [321, 5], pins: [] },
};
const ESQ_B = { ...ESQ, 30: { n: n("PB"), t: 3600, in: [[200, 10], [201, 10]], out: [330, 3], pins: [] } };
const P0TABLE = { p0: { 100: { planets: ["barren"] }, 101: { planets: ["gas"] }, 102: { planets: ["lava", "plasma"] }, 103: { planets: ["ice"] } } };
const PRECIOS = new Map([[200, 400], [201, 500], [202, 600], [203, 700], [300, 9000], [301, 8000], [330, 10000]]);

const prod = (tipo, { neto = 0, producido = 0, demanda = 0, seGastaEn = [] } = {}) => ({
  tipo, tier: 0, producidoHora: producido, gastadoHora: 0, demandaHora: demanda, netoHora: neto, faltaHora: 0,
  faltaArrastrada: false, faltaFueraHora: 0, faltaFueraArrastrada: false, valorFaltaFueraDia: 0, guardadoFueraFalta: 0,
  guardado: 0, seGastaEn, fabricasSinRuta: 0, precio: null, valorDia: 0, valorFaltaDia: 0, netoAhoraHora: 0, valorAhoraDia: 0,
});
const planeta = (pj, id, tipo) => ({ system_id: 30000142, system_name: "Jita", planet_id: id, character_id: pj, planet_type: tipo,
  upgrade_level: 4, num_pins: 1, last_update: null });
const colonia = (pj, id, tipo, guardado = []) => ({
  planet: planeta(pj, id, tipo),
  detalle: { pins: [{ pin_id: 1, type_id: 1, schematic_id: null, expiry_time: null, install_time: null, last_cycle_start: null,
    extractor: null, contents: guardado.map(([type_id, amount]) => ({ type_id, amount })) }], routes: [] },
});
const entrada = (o) => ({
  productos: [], colonias: [], esquemas: ESQ, p0table: P0TABLE, precios: PRECIOS, personajesVista: [1],
  hangares: { porPersonaje: new Map(), fallos: [], cargando: false }, nombre: (t) => String(t), ...o,
});

/** La batería, sobre cualquier implementación. Devuelve los casos que fallan. */
function bateria(calc, informar) {
  const mal = [];
  const chk = (c, m) => {
    if (!c) mal.push(m);
    if (informar) ok(c, m);
  };
  const run = (o) => calc(entrada(o));

  // A1/A3. Sobra 80/h y 144/h; el esquema pide 40 + 40 por hora y da 5 → 2,0 fábricas, 10/h, manda el de 80.
  {
    const r = run({ productos: [prod(200, { neto: 80, producido: 80 }), prod(201, { neto: 144, producido: 144 })] });
    const c = r.completos.find((x) => x.producto === 300);
    chk(c && c.fabricas === 2 && cerca(c.productoHora, 10) && c.manda === 200, "A3. 80/h y 144/h, pide 40 + 40 → 2,0 fábricas, 10/h, manda el de 80");
    chk(c && c.insumos.every((i) => i.estado === "sobra") && cerca(c.insumos[1].sobraHora, 144), "A2. los dos insumos, «te sobran N/h»");
    chk(c && cerca(c.valorDia, 10 * 24 * 9000) && cerca(c.valorInsumosDia, 2 * 24 * (40 * 400 + 40 * 500)), "A5. valor del producto y de los insumos, por separado");
  }
  // A3. Un decimal hacia abajo: 3,6 sale 3,6 (no 3,5 por coma flotante) y 3,69 sale 3,6.
  {
    const r1 = run({ productos: [prod(200, { neto: 144 }), prod(201, { neto: 180 })] });
    const r2 = run({ productos: [prod(200, { neto: 147.6 }), prod(201, { neto: 180 })] });
    chk(r1.completos[0]?.fabricas === 3.6 && r2.completos[0]?.fabricas === 3.6, "A3. fábricas con un decimal, hacia abajo (144/40 = 3,6; 147,6/40 = 3,69 → 3,6)");
  }
  // A2. Un insumo producido y gastado entero → «lo gastas todo», no completo.
  {
    const r = run({ productos: [prod(200, { neto: 80, producido: 80 }), prod(201, { neto: 0, producido: 60, seGastaEn: [999] })] });
    const g = r.faltaUno.find((x) => x.insumo === 201);
    chk(r.completos.length === 0 && g && g.motivo === "gastasTodo", "A2. producido y gastado entero: «lo gastas todo», no completo");
    chk(g && g.pista.clase === "gastas" && g.pista.en.includes(999), "A7. su pista es en qué lo gastas");
  }
  // A4. Dos productos que comparten excedente: los dos completos y cada uno con TODO.
  {
    const r = run({ esquemas: ESQ_A3, productos: [prod(200, { neto: 80 }), prod(201, { neto: 80 })] });
    const a = r.completos.find((x) => x.producto === 300);
    const b = r.completos.find((x) => x.producto === 301);
    chk(a && b && a.fabricas === 2 && b.fabricas === 4, "A4. dos que comparten: 2,0 y 4,0 fábricas, cada uno con todo el excedente");
  }
  // A6/A8. Tres a falta del mismo insumo y uno a falta de otro → dos grupos, el de tres primero; a falta de dos → no sale, cuenta.
  {
    const r = run({ esquemas: ESQ_A4, productos: [prod(200, { neto: 80 }), prod(201, { neto: 80 })] });
    chk(r.faltaUno.length === 2 && r.faltaUno[0].insumo === 202 && r.faltaUno[0].productos.length === 3 && r.faltaUno[1].insumo === 203,
      "A6. dos grupos por el insumo que falta: el de tres (202) primero, luego 203");
    chk(r.faltaUno[0]?.productos.every((p) => p.yaSobran.length === 1 && p.yaSobran[0] === 200), "A6. cada producto con el insumo que ya te sobra");
    chk(r.faltaDosOMas === 2 && !r.faltaUno.some((g) => g.productos.some((p) => p.producto === 320 || p.producto === 321)), "A8. a falta de dos: no salen, cuentan 2");
  }
  // A7. La pista de un P1 que no produces: su P0, los tipos de planeta, y las colonias de la vista en uno de ellos.
  {
    const r = run({
      esquemas: ESQ_A4,
      productos: [prod(200, { neto: 80 })],
      colonias: [colonia(1, 40009077, "lava"), colonia(1, 40009078, "barren")],
    });
    const g = r.faltaUno.find((x) => x.insumo === 202);
    chk(g && g.motivo === "noProduces" && g.pista.clase === "p0" && g.pista.p0 === 102 &&
      g.pista.tiposPlaneta.join() === "lava,plasma" && g.pista.colonias.map((p) => p.planet_id).join() === "40009077",
      "A7. P1 que falta: sale de 102, en lava o plasma, y ya tienes una colonia en lava");
  }
  // A5. Sin precio de un insumo → valor de los insumos null, no 0.
  {
    const r = run({ precios: new Map([[300, 9000], [200, 400]]), productos: [prod(200, { neto: 80 }), prod(201, { neto: 80 })] });
    chk(r.completos[0] && r.completos[0].valorInsumosDia === null && r.completos[0].valorDia != null, "A5. sin precio de un insumo: null, nunca 0");
  }
  // A1. Un P0 que sobra no abre nada.
  {
    const r = run({ productos: [prod(100, { neto: 5000 }), prod(101, { neto: 5000 })] });
    chk(r.completos.length === 0 && r.faltaUno.length === 0 && r.faltaDosOMas === 0 && r.sobran.length === 0, "A1. un P0 que sobra no abre nada ni cuenta como excedente");
  }

  // B1/B3. 620 (500 en planetas + 120 en hangar) y 410; pide 10 + 10 por ciclo y da 3 → 41 ciclos, 123 unidades, manda el de 410.
  const hang = (m) => ({ porPersonaje: new Map(Object.entries(m).map(([pj, t]) => [Number(pj), new Map(t)])), fallos: [], cargando: false });
  {
    const r = run({ esquemas: ESQ_B, colonias: [colonia(1, 1, "barren", [[200, 500], [201, 410]])], hangares: hang({ 1: [[200, 120]] }) });
    const c = r.guardado.candidatos.find((x) => x.producto === 330);
    const i200 = c?.insumos.find((i) => i.tipo === 200);
    chk(c && c.ciclos === 41 && c.unidades === 123 && c.manda === 201 && cerca(c.horasUnaFabrica, 41), "B3. 620 y 410, pide 10 + 10 → 41 ciclos, 123 unidades, manda el de 410, 41 h de una fábrica");
    chk(i200 && i200.enPlanetas === 500 && i200.enHangares === 120, "B1. el guardado, partido: 500 en planetas · 120 en hangares");
    chk(c && cerca(c.valor, 123 * 10000) && cerca(c.valorInsumos, 41 * 10 * 400 + 41 * 10 * 500), "B5. valor de lo fabricado y de lo gastado");
    chk(r.guardado.todoConPrecio && cerca(r.guardado.valor, 620 * 400 + 410 * 500), "B. «Guardado» en ISK: 620 × 400 + 410 × 500");
  }
  // B2. Un insumo con menos de un ciclo → no es candidato.
  {
    const r = run({ esquemas: ESQ_B, colonias: [colonia(1, 1, "barren", [[200, 500], [201, 9]])] });
    chk(!r.guardado.candidatos.some((x) => x.producto === 330), "B2. 9 guardadas con ciclos de 10: no es candidato");
  }
  // B. El hangar de un personaje fuera de la vista no cuenta.
  {
    const r = run({ esquemas: ESQ_B, colonias: [colonia(1, 1, "barren", [[200, 500]])], hangares: hang({ 2: [[201, 410]] }) });
    chk(!r.guardado.candidatos.some((x) => x.producto === 330) && !r.guardado.porTipo.some((t) => t.tipo === 201),
      "B. el hangar de un personaje fuera de la vista no cuenta");
  }
  // B6. Aviso: alguna fábrica de la vista gasta ese insumo.
  {
    const r = run({ esquemas: ESQ_B, productos: [prod(200, { demanda: 40 })], colonias: [colonia(1, 1, "barren", [[200, 500], [201, 410]])] });
    const c = r.guardado.candidatos.find((x) => x.producto === 330);
    chk(c && c.usaGuardadoQueAlimenta.join() === "200", "B6. usaría guardado que hoy alimenta a tus fábricas (el 200)");
  }
  // B7. Hangares ilegibles: se marcan (solo los de la vista), y lo de planetas sigue contando.
  {
    const r = run({
      esquemas: ESQ_B,
      personajesVista: [1, 3],
      colonias: [colonia(1, 1, "barren", [[200, 500], [201, 410]])],
      hangares: { porPersonaje: new Map(), fallos: [{ personaje: 1, motivo: "error" }, { personaje: 3, motivo: "permiso" }, { personaje: 9, motivo: "error" }], cargando: false },
    });
    chk(r.guardado.fallos.length === 2 && r.guardado.fallos.every((f) => f.personaje !== 9), "B7. hangares ilegibles: marcados, los de la vista");
    chk(r.guardado.candidatos.some((x) => x.producto === 330 && x.insumos.every((i) => i.enHangares === 0)), "B7. lo de planetas sigue contando");
  }
  // B. Un P1 hecho de P0 no sale en B: el P0 guardado no cuenta.
  {
    const r = run({ colonias: [colonia(1, 1, "barren", [[100, 90000]])] });
    chk(r.guardado.candidatos.length === 0 && r.guardado.porTipo.length === 0, "B. el P0 guardado no cuenta (ni abre el P1)");
  }
  return mal;
}

console.log("Posible: la batería con datos inventados");
bateria(calcularPosible, true);

// ---------- Los cinco excedentes de RoGiz7, con los esquemas de verdad ----------
console.log("Posible: los cinco excedentes de RoGiz7 (brief, «Lo que verá RoGiz7»)");
{
  const esq = JSON.parse(readFileSync(new URL("../public/pi_schematics.json", import.meta.url), "utf8"));
  const p0 = JSON.parse(readFileSync(new URL("../public/pi_p0_planets.json", import.meta.url), "utf8"));
  const nombre = new Map(Object.values(esq).map((s) => [s.out[0], s.n.es]));
  for (const [k, v] of Object.entries(p0.p0)) nombre.set(Number(k), v.es);
  const id = (es) => [...nombre].find(([, n]) => n === es)?.[0];
  const SOBRA = [["Agua", 180], ["Bacteria", 144], ["Oxígeno", 141], ["Metales tóxicos", 141], ["Biocombustible", 134]];
  ok(SOBRA.every(([n]) => id(n) != null), "los cinco P1 existen en los esquemas");
  const r = calcularPosible(entrada({
    esquemas: esq, p0table: p0, precios: new Map(),
    productos: SOBRA.map(([nm, h]) => prod(id(nm), { neto: h, producido: h })),
    nombre: (t) => nombre.get(t) ?? String(t),
  }));
  const c = r.completos;
  ok(c.length === 1 && nombre.get(c[0].producto) === "Cultivos de prueba" && c[0].fabricas === 3.6 && cerca(c[0].productoHora, 18) && nombre.get(c[0].manda) === "Bacteria",
    `un completo: Cultivos de prueba, 3,6 fábricas, 18/h, manda la Bacteria (${c.map((x) => `${nombre.get(x.producto)} ${x.fabricas}`).join("; ")})`);
  const grupos = r.faltaUno.map((g) => `${nombre.get(g.insumo)} ${g.productos.length}`);
  const esperado = ["Metales reactivos 3", "Biomasa 2", "Electrolitos 2", "Metales preciosos 2", "Proteínas 2", "Compuesto oxidante 1", "Estructuras quirales 1", "Fibras industriales 1", "Plasmoide 1"];
  ok(grupos.join("|") === esperado.join("|"), `a falta de uno: nueve grupos en orden (${grupos.join(", ")})`);
  ok(r.faltaUno.reduce((s, g) => s + g.productos.length, 0) === 15, "quince productos a falta de uno");
  const mr = r.faltaUno[0]?.productos.map((p) => nombre.get(p.producto)).sort().join(", ");
  ok(mr === "Bloques de construcción, CPU refrigerada por agua, Nanobots", `Metales reactivos abre: ${mr}`);
  ok(r.faltaDosOMas === 2, `y 2 más a los que les faltan dos insumos (salen ${r.faltaDosOMas})`);
  ok(r.sobran.length === 5, "te sobran cinco P1");
}

// ---------- De qué tipos se piden precios (src/piPrecios.ts) ----------
// El fallo visto en pantalla el 02-12: los precios se pedían solo de lo que había en los pines, y
// Posible —que enseña lo que aún NO fabricas— salía casi entero «sin precio».
console.log("Precios: se piden de todos los tipos de PI, no de los de tus pines");
{
  const esq = JSON.parse(readFileSync(new URL("../public/pi_schematics.json", import.meta.url), "utf8"));
  const p0 = JSON.parse(readFileSync(new URL("../public/pi_p0_planets.json", import.meta.url), "utf8"));
  const ids = new Set(tiposPiConPrecio(esq, p0));
  const salidas = Object.values(esq).map((s) => s.out[0]);
  const p0ids = Object.keys(p0.p0).map(Number);
  ok(p0ids.length === 15 && p0ids.every((t) => ids.has(t)), "los 15 P0");
  ok(salidas.every((t) => ids.has(t)) && Object.values(esq).every((s) => s.in.every(([t]) => ids.has(t))), `la entrada y la salida de los ${salidas.length} esquemas`);
  ok(ids.size === new Set([...p0ids, ...salidas]).size, `${ids.size} tipos, ni uno de más`);
  // Lo que nadie fabrica en un caso de prueba (una colonia con un extractor y una fábrica de P1)
  // tiene que estar: es justo lo que enseña Posible.
  const nombre = new Map(Object.values(esq).map((s) => [s.n.es, s.out[0]]));
  ok(["Cultivos de prueba", "Bloques de construcción", "Nanobots"].every((n) => ids.has(nombre.get(n))), "productos que nadie fabrica (Cultivos de prueba, Bloques de construcción, Nanobots)");
  ok(tiposPiConPrecio(esq, null).length === ids.size, "sin la tabla de P0 sale lo mismo: los P0 entran por los esquemas de P1");
  // Control: la regla vieja (solo lo de tus pines) se deja fuera a los candidatos de Posible.
  const pines = [{ extractor: { product_type_id: p0ids[0] }, schematic_id: null }, { extractor: null, schematic_id: Number(Object.keys(esq)[0]) }];
  const vieja = new Set();
  for (const pin of pines) {
    if (pin.extractor?.product_type_id) vieja.add(pin.extractor.product_type_id);
    const s = pin.schematic_id != null ? esq[String(pin.schematic_id)] : undefined;
    if (s) { vieja.add(s.out[0]); for (const [t] of s.in) vieja.add(t); }
  }
  ok(!vieja.has(nombre.get("Cultivos de prueba")), "control: con la regla vieja, Cultivos de prueba se queda sin precio");
}

// ---------- Las cuentas equivocadas, que TIENEN que fallar ----------
console.log("El comprobador salta con el excedente repartido y con lo guardado por debajo de un ciclo");
{
  // A4 al revés: el excedente de un insumo se reparte entre los completos que lo comparten.
  const repartido = (e) => {
    const r = calcularPosible(e);
    const usos = new Map();
    for (const c of r.completos) for (const i of c.insumos) usos.set(i.tipo, (usos.get(i.tipo) ?? 0) + 1);
    for (const c of r.completos) {
      const k = Math.max(...c.insumos.map((i) => usos.get(i.tipo)));
      c.fabricas = Math.floor((c.fabricas / k) * 10) / 10;
      c.productoHora = (c.fabricas * c.salidaCiclo * 3600) / c.cicloSeg;
    }
    return r;
  };
  const malA = bateria(repartido, false);
  ok(malA.some((m) => m.startsWith("A4.")), `repartiendo el excedente falla A4 (${malA.filter((m) => m.startsWith("A4.")).length} comprobación)`);
  // B2 al revés: basta con tener algo guardado de cada insumo (> 0), aunque no llegue a un ciclo.
  const conMigajas = (e) => {
    const r = calcularPosible(e);
    for (const [id, s] of Object.entries(e.esquemas)) {
      if (r.guardado.candidatos.some((c) => c.esquemaId === Number(id))) continue;
      const g = (t) => r.guardado.porTipo.find((x) => x.tipo === t);
      if (s.in.length > 0 && s.in.every(([t]) => g(t) && g(t).enPlanetas + g(t).enHangares > 0))
        r.guardado.candidatos.push({ esquemaId: Number(id), producto: s.out[0], insumos: [], ciclos: 0, unidades: 0 });
    }
    return r;
  };
  const malB = bateria(conMigajas, false);
  ok(malB.some((m) => m.startsWith("B2.")), "contando lo guardado por debajo de un ciclo falla B2");
}

console.log(`\n${cuenta - fallos}/${cuenta} ${fallos === 0 ? "bien" : "MAL"}`);
process.exit(fallos === 0 ? 0 : 1);
