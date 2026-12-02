// Comprobador de src/piPlanificador.ts: Planetología · Planificador (brief de la fase 3A).
//
//   node scripts/verificar_pi_planificador.mjs
//
// Con los esquemas REALES (public/pi_schematics.json) y guardado inventado; las colonias de prueba
// son de Jita. Solo números y nombres de producto.
//
// ⚠️ S se prueba sobre redes contadas con la calcularPiFlujo de verdad, y su control (contar como
//   «tienes» lo que gasta otra cadena) TIENE que fallar el caso (a). La invariante de S4 se mira en
//   400 redes al azar con semilla fija.
// ⚠️ La batería de L se pasa también a dos pasadas equivocadas que TIENEN que fallar: una que no
//   suma la demanda compartida antes de mirar el almacén (cada consumidor redondea sus ciclos por
//   su cuenta) y otra que fabrica sin gastar primero lo guardado del intermedio. Si no fallan, los
//   casos no distinguen nada.
import { readFileSync } from "node:fs";
import { calcularLotes, calcularSostenido, clasesFabrica, pasadaLotes } from "../src/piPlanificador.ts";
import { calcularPosible } from "../src/piPosible.ts";
import { calcularPiFlujo, tiersPi } from "../src/piFlujo.ts";
import { enteroCasilla } from "../src/piCasilla.ts";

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

const ESQ = JSON.parse(readFileSync(new URL("../public/pi_schematics.json", import.meta.url), "utf8"));
const P0 = JSON.parse(readFileSync(new URL("../public/pi_p0_planets.json", import.meta.url), "utf8"));
const NOMBRE = new Map(Object.values(ESQ).map((s) => [s.out[0], s.n.es]));
const id = (es) => {
  const t = [...NOMBRE].find(([, n]) => n === es)?.[0];
  if (t == null) throw new Error(`no hay ningún producto «${es}» en pi_schematics.json`);
  return t;
};
const UKOMI = id("Superconductor Ukomi");
const COMB = id("Combustible sintético");
const SUPER = id("Superconductores");
const ELEC = id("Electrolitos");
const OXI = id("Oxígeno");
const AGUA = id("Agua");
const PLASM = id("Plasmoide");

/** El guardado como lo da Posible (porTipo), todo en planetas salvo lo que se diga. */
const guardado = (m, hangares = {}) => ({
  porTipo: [...new Set([...Object.keys(m), ...Object.keys(hangares)])].map((t) => ({
    tipo: Number(t),
    enPlanetas: m[t] ?? 0,
    enHangares: hangares[t] ?? 0,
  })),
  fallos: [],
  hangaresCargando: false,
});
const prod = (tipo, neto) => ({ tipo, netoHora: neto, producidoHora: neto });
const entrada = (o) => ({
  objetivo: UKOMI,
  cantidad: null,
  esquemas: ESQ,
  guardado: guardado({}),
  productos: [],
  colonias: [],
  p0table: P0,
  precios: new Map(),
  fabricas: { avanzada: null, alta: null },
  ...o,
});
const CASO = { [UKOMI]: 7, [SUPER]: 100, [AGUA]: 5000, [PLASM]: 5000, [ELEC]: 800, [OXI]: 2000 };

// ---------- Las clases de fábrica ----------
console.log("Las clases de fábrica, de los pins de cada esquema");
{
  const c = clasesFabrica(ESQ);
  const n = (k) => [...c.values()].filter((x) => x === k).length;
  ok(n("basica") === 15 && n("avanzada") === 45 && n("alta") === 8, `15 básicas, 45 avanzadas, 8 de alta tecnología (${n("basica")}, ${n("avanzada")}, ${n("alta")})`);
  const tiers = tiersPi(ESQ);
  ok([...c].every(([t, k]) => (k === "basica") === (tiers.get(t) === 1) && (k === "alta") === (tiers.get(t) === 4)), "básica = P1, alta = P4, avanzada = P2 y P3");
  // Que salte: un P3 movido a los edificios de alta tecnología.
  const mal = structuredClone(ESQ);
  const k3 = Object.keys(mal).find((k) => tiers.get(mal[k].out[0]) === 3);
  mal[k3].pins = [...Object.values(ESQ).find((s) => tiers.get(s.out[0]) === 4).pins];
  let lanza = false;
  try {
    clasesFabrica(mal);
  } catch {
    lanza = true;
  }
  ok(lanza, "si un día un P3 va en alta tecnología, lanza");
  const mal2 = structuredClone(ESQ);
  mal2[k3].pins = [99999];
  lanza = false;
  try {
    clasesFabrica(mal2);
  } catch {
    lanza = true;
  }
  ok(lanza, "si un día hay un cuarto juego de fábricas, lanza");
}

/** La batería de L, sobre cualquier pasada. Devuelve los casos que fallan. */
function bateria(pasada, informar) {
  const mal = [];
  const chk = (c, m) => {
    if (!c) mal.push(m);
    if (informar) ok(c, m);
  };
  const run = (o) => calcularLotes(entrada(o), pasada);
  const fila = (r, t) => r.filas.find((f) => f.tipo === t);

  // El caso fijo del brief.
  {
    const r = run({ guardado: guardado(CASO), fabricas: { avanzada: 10, alta: null } });
    chk(r.maximo.total === 37 && r.maximo.yaTienes === 7 && r.maximo.porFabricar === 30, `L3. máximo 37 = 7 + 30 (${r.maximo.total} = ${r.maximo.yaTienes} + ${r.maximo.porFabricar})`);
    chk(fila(r, UKOMI)?.ciclos === 10, "L1. en el máximo: Ukomi 10 ciclos");
    chk(fila(r, COMB)?.pide === 100 && fila(r, COMB)?.ciclos === 20, "L1. Combustible sintético pide 100, 20 ciclos");
    chk(fila(r, SUPER)?.pide === 100 && fila(r, SUPER)?.deGuardado === 100 && fila(r, SUPER)?.ciclos === 0, "L1. Superconductores pide 100, todo de lo guardado, 0 ciclos");
    chk(fila(r, ELEC)?.pide === 800 && fila(r, ELEC)?.deGuardado === 800 && fila(r, ELEC)?.falta === 0 && fila(r, ELEC)?.queda === 0, "L2. Electrolitos pide 800 y gasta 800");
    chk(fila(r, OXI)?.pide === 800 && fila(r, OXI)?.queda === 1200, "L6. Oxígeno 800 de 2.000 (quedan 1.200)");
    chk(r.manda.length === 1 && r.manda[0] === ELEC, "L5. manda Electrolitos");
    chk(cerca(r.trabajo.avanzada, 30) && r.trabajo.alta === 0 && r.tiempoHoras === 3, "L8. 30 h de fábrica avanzada; con 10 fábricas, como mínimo 3 h");
    chk(r.faltan.length === 0 && r.cantidad === 37 && r.pedida === null, "L4. vacía = lo máximo, sin faltas");
  }
  {
    const r = run({ guardado: guardado(CASO), cantidad: 38 });
    chk(fila(r, UKOMI)?.ciclos === 11 && fila(r, COMB)?.pide === 110 && fila(r, COMB)?.ciclos === 22, "L4. Q = 38: Ukomi 11 ciclos; Combustible sintético 110, 22 ciclos");
    chk(fila(r, SUPER)?.pide === 110 && fila(r, SUPER)?.deGuardado === 100 && fila(r, SUPER)?.ciclos === 2, "L4. Q = 38: Superconductores 110, 100 guardadas y 2 ciclos");
    chk(fila(r, AGUA)?.pide === 80 && fila(r, PLASM)?.pide === 80, "L4. Q = 38: Agua 80 y Plasmoide 80");
    chk(fila(r, ELEC)?.pide === 880 && fila(r, ELEC)?.falta === 80 && fila(r, OXI)?.pide === 880 && fila(r, OXI)?.falta === 0, "L4. Q = 38: Electrolitos pide 880, falta 80; Oxígeno 880");
    chk(r.faltan.length === 1 && r.faltan[0].tipo === ELEC && r.faltan[0].falta === 80, "L4. dice qué P1 falta y cuánto");
    chk(r.tiempoHoras === null && cerca(r.trabajo.avanzada, 35), "L8. sin F escrita: solo el trabajo (11 + 22 + 2 = 35 h), sin tiempo");
  }
  {
    const r = run({ guardado: guardado(CASO), cantidad: 200 });
    chk(fila(r, UKOMI)?.ciclos === 65 && fila(r, COMB)?.pide === 650 && fila(r, COMB)?.ciclos === 130, "L4. Q = 200: Ukomi 65 ciclos; Combustible sintético 650, 130 ciclos");
    chk(fila(r, SUPER)?.pide === 650 && fila(r, SUPER)?.ciclos === 110, "L4. Q = 200: Superconductores 650, 110 ciclos");
    chk(fila(r, AGUA)?.pide === 4400 && fila(r, PLASM)?.pide === 4400 && fila(r, AGUA)?.falta === 0, "L4. Q = 200: Agua y Plasmoide 4.400");
    chk(fila(r, ELEC)?.falta === 4400 && fila(r, OXI)?.pide === 5200 && fila(r, OXI)?.falta === 3200, "L4. Q = 200: Electrolitos falta 4.400; Oxígeno pide 5.200, falta 3.200");
  }
  {
    const r = run({ guardado: guardado(CASO), cantidad: 20 });
    chk(fila(r, UKOMI)?.ciclos === 5 && r.faltan.length === 0 && r.cantidad === 20, "L4. Q = 20 (menor que el máximo): sale para 20, sin faltas");
  }
  // La demanda compartida (L1) no sale en este caso (nada se comparte): la prueba es `compartida`,
  // más abajo, con los controles.
  return mal;
}

console.log("Por lotes: el caso fijo del brief (Superconductor Ukomi)");
bateria(pasadaLotes, true);

console.log("Por lotes: más casos");
const fila = (r, t) => r.filas.find((f) => f.tipo === t);
{
  // Un P4 con un P1 entre sus insumos: Nanofábrica (6 Explosivos industriales + 40 Metales
  // reactivos + 6 Superconductor Ukomi → 1).
  const NANO = id("Nanofábrica");
  const EXPL = id("Explosivos industriales");
  const MR = id("Metales reactivos");
  const r = calcularLotes(entrada({ objetivo: NANO, guardado: guardado({ [EXPL]: 12, [UKOMI]: 12, [MR]: 100 }), fabricas: { avanzada: 4, alta: null } }));
  // Un ciclo más pide 6 Explosivos y 6 Ukomi que ya no están guardados: fabricarlos pide P1 que
  // tampoco están. Faltan varios a la vez, y salen todos (L5); Metales reactivos, entre ellos.
  ok(r.maximo.total === 2 && r.manda.includes(MR) && r.manda.length > 1, `P4 con un P1: máximo 2 (100 Metales reactivos dan para 2 ciclos de 40); en el siguiente faltan varios, y salen todos (${r.manda.length})`);
  ok(fila(r, MR)?.pide === 80 && r.filas.at(-1).tier === 1 && r.filas[0].tipo === NANO, "el P1 del P4 pide 80, y los P1 van al final");
  const tNano = Object.values(ESQ).find((s) => s.out[0] === NANO).t / 3600;
  ok(cerca(r.trabajo.alta, 2 * tNano) && r.trabajo.avanzada === 0 && r.tiempoHoras === null, "trabajo de alta tecnología; sin F de alta, sin tiempo");
  const r2 = calcularLotes(entrada({ objetivo: NANO, guardado: guardado({ [EXPL]: 12, [UKOMI]: 12, [MR]: 100 }), fabricas: { avanzada: null, alta: 1 } }));
  ok(r2.tiempoHoras === Math.ceil(2 * tNano), "con F de alta: ceil(horas / F)");
}
{
  const r = calcularLotes(entrada({ guardado: guardado({ [UKOMI]: 50 }), cantidad: 30 }));
  ok(fila(r, UKOMI)?.deGuardado === 30 && r.filas.every((f) => f.ciclos === 0) && fila(r, UKOMI)?.queda === 20 && r.valorFabricado === 0, "objetivo ya entero en el almacén: 0 ciclos, quedan 20, valor fabricado 0");
}
{
  const r = calcularLotes(entrada({ guardado: guardado({}) }));
  ok(r.maximo.total === 0 && r.cantidad === 0, "sin nada guardado: máximo 0");
  ok([ELEC, OXI, PLASM, AGUA].every((t) => r.manda.includes(t)) && r.manda.length === 4, "y dice qué P1 hacen falta para un ciclo: los cuatro");
}
{
  const r = calcularLotes(entrada({ objetivo: AGUA, guardado: guardado({ [AGUA]: 5000 }) }));
  ok(r.maximo.total === 5000 && r.maximo.porFabricar === 0 && r.filas.length === 1 && r.manda[0] === AGUA, "objetivo P1: el máximo es lo guardado, no se fabrica");
  const r2 = calcularLotes(entrada({ objetivo: AGUA, guardado: guardado({ [AGUA]: 5000 }), cantidad: 5200 }));
  ok(r2.faltan.length === 1 && r2.faltan[0].falta === 200, "objetivo P1 con Q mayor: falta la diferencia");
}
{
  // L6: el guardado partido. L7: con lo que te sobra, N días; si no, la pista de Posible.
  const colonias = [{ planet: { system_id: 30000142, system_name: "Jita", planet_id: 40009077, character_id: 1, planet_type: "gas", upgrade_level: 4, num_pins: 1, last_update: null }, detalle: null }];
  const r = calcularLotes(entrada({ guardado: guardado({ [SUPER]: 60, [AGUA]: 5000, [PLASM]: 5000, [ELEC]: 800, [OXI]: 2000 }, { [SUPER]: 40 }), cantidad: 200, productos: [prod(OXI, 100)], colonias }));
  ok(fila(r, SUPER)?.enPlanetas === 60 && fila(r, SUPER)?.enHangares === 40, "L6. el guardado partido: 60 en planetas · 40 en hangares");
  const fo = r.faltan.find((f) => f.tipo === OXI);
  const fe = r.faltan.find((f) => f.tipo === ELEC);
  ok(fo && cerca(fo.diasConSobra, fo.falta / 2400) && fo.pista === null, "L7. Oxígeno: te sobran 100/h, días = falta / 2.400");
  ok(fe && fe.diasConSobra === null && fe.pista?.clase === "p0" && fe.pista.tiposPlaneta.join() === "gas,storm" && fe.pista.colonias.length === 1, "L7. Electrolitos: la pista de Posible (gas, tormentoso, tu colonia en gas)");
}
{
  // L9: las dos cifras; sin precio, null (nunca 0).
  const precios = new Map([[UKOMI, 100000], [SUPER, 5000], [AGUA, 500], [PLASM, 500], [ELEC, 600], [OXI, 400]]);
  const r = calcularLotes(entrada({ guardado: guardado(CASO), precios }));
  ok(r.valorFabricado === 30 * 100000, "L9. valdría lo fabricado: 30 × precio");
  ok(r.valorGastado === 100 * 5000 + 800 * 600 + 800 * 400, "L9. lo guardado que gasta: 100 Superconductores + 800 Electrolitos + 800 Oxígeno");
  const r2 = calcularLotes(entrada({ guardado: guardado(CASO), precios: new Map([[UKOMI, 100000]]) }));
  ok(r2.valorFabricado != null && r2.valorGastado === null, "L9. sin precio de algo que gasta: null, no 0");
  const r3 = calcularLotes(entrada({ guardado: guardado(CASO) }));
  ok(r3.valorFabricado === null, "L9. sin precio del objetivo: null");
}
{
  const g = { ...guardado(CASO), fallos: [{ personaje: 2, motivo: "error" }], hangaresCargando: true };
  const r = calcularLotes(entrada({ guardado: g }));
  ok(r.fallos.length === 1 && r.hangaresCargando, "L10. los hangares ilegibles pasan tal cual (la franja de Posible)");
}

// ---------- L11: casa con Posible ----------
console.log("L11. Casa con Posible: máximo por lotes ≥ guardado + unidades de Posible B");
{
  // Un almacén inventado, el mismo para las dos cuentas, con un poco de todo del P1 al P3.
  const tiers = tiersPi(ESQ);
  const tipos = [...tiers.keys()].sort((a, b) => a - b);
  const contents = tipos.filter((t) => tiers.get(t) <= 3).map((t, i) => ({ type_id: t, amount: (tiers.get(t) === 1 ? 900 : 25) * ((i % 5) + 1) }));
  const colonias = [{ planet: { system_id: 30000142, system_name: "Jita", planet_id: 1, character_id: 1, planet_type: "gas", upgrade_level: 4, num_pins: 1, last_update: null },
    detalle: { pins: [{ pin_id: 1, type_id: 1, schematic_id: null, expiry_time: null, install_time: null, last_cycle_start: null, extractor: null, contents }], routes: [] } }];
  const pos = calcularPosible({ productos: [], colonias, esquemas: ESQ, p0table: P0, precios: new Map(), personajesVista: [1],
    hangares: { porPersonaje: new Map(), fallos: [], cargando: false }, nombre: String });
  const g = pos.guardado;
  const hay = new Map(g.porTipo.map((x) => [x.tipo, x.enPlanetas + x.enHangares]));
  const maxDe = (t) => calcularLotes(entrada({ objetivo: t, guardado: g })).maximo.total;
  let mayorIgual = 0;
  let iguales = 0;
  let deberianSerIguales = 0;
  const malos = [];
  for (const s of Object.values(ESQ)) {
    const t = s.out[0];
    if (tiers.get(t) < 2) continue;
    const b = pos.guardado.candidatos.find((c) => c.producto === t)?.unidades ?? 0;
    const m = maxDe(t);
    const base = (hay.get(t) ?? 0) + b;
    if (m >= base) mayorIgual++;
    else malos.push(`${NOMBRE.get(t)} ${m} < ${base}`);
    // «Ninguno de sus insumos se puede fabricar con lo guardado»: P1, o su máximo es lo guardado.
    if (s.in.every(([i]) => tiers.get(i) === 1 || maxDe(i) === (hay.get(i) ?? 0))) {
      deberianSerIguales++;
      if (m === base) iguales++;
      else malos.push(`${NOMBRE.get(t)} ${m} ≠ ${base}`);
    }
  }
  ok(malos.length === 0 && mayorIgual === 53, `los 53 productos P2+: máximo ≥ guardado + Posible B ${malos.length ? `(${malos.join("; ")})` : ""}`);
  ok(iguales === deberianSerIguales && deberianSerIguales >= 20, `e igual en los ${deberianSerIguales} cuyos insumos no se pueden fabricar con lo guardado`);
  ok(mayorIgual - iguales > 0, `y en ${53 - deberianSerIguales} hay más que en Posible (fabrica el intermedio): la prueba no es trivial`);
}

// ---------- Los controles, que TIENEN que fallar ----------
console.log("El comprobador salta sin sumar la demanda compartida y sin gastar lo guardado del intermedio");
{
  // (a) Cada consumidor pide por su cuenta (de arriba abajo, en profundidad) y mira el almacén
  //     ENTERO antes de sumar lo que piden los demás: lo guardado se cuenta una vez por consumidor.
  const sinSumar = (objetivo, cantidad, esquemas, guardado) => {
    const tiers = tiersPi(esquemas);
    const fab = new Map(Object.values(esquemas).map((s) => [s.out[0], s]));
    const clases = clasesFabrica(esquemas);
    const hay = new Map([...guardado].map(([t, g]) => [t, g.enPlanetas + g.enHangares]));
    const acc = new Map();
    const get = (t) => {
      if (!acc.has(t)) acc.set(t, { tipo: t, tier: tiers.get(t), clase: tiers.get(t) === 1 ? null : clases.get(t), pide: 0, enPlanetas: guardado.get(t)?.enPlanetas ?? 0, enHangares: guardado.get(t)?.enHangares ?? 0, deGuardado: 0, ciclos: 0, fabricar: 0, queda: hay.get(t) ?? 0, falta: 0, horasFabrica: 0 });
      return acc.get(t);
    };
    let faltaTotal = 0;
    const pedir = (t, q) => {
      const f = get(t);
      f.pide += q;
      const usa = Math.min(q, hay.get(t) ?? 0);
      f.deGuardado += usa;
      const resto = q - usa;
      if (f.tier === 1) {
        f.falta += resto;
        faltaTotal += resto;
        return;
      }
      const s = fab.get(t);
      const c = Math.ceil(resto / s.out[1]);
      f.ciclos += c;
      f.fabricar += c * s.out[1];
      f.horasFabrica += (c * s.t) / 3600;
      for (const [i, qi] of s.in) pedir(i, c * qi);
    };
    pedir(objetivo, cantidad);
    return { filas: [...acc.values()].sort((a, b) => b.tier - a.tier || a.tipo - b.tipo), faltaTotal };
  };
  // Un caso propio, encima de los reales: el control de verdad es la DEMANDA COMPARTIDA de un
  // intermedio con salida de 5 que piden dos productos de arriba de 2 en 2.
  const compartida = (pasada) => {
    const esq = structuredClone(ESQ);
    const P3a = id("Explosivos industriales");
    const P3b = id("Superconductor Ukomi");
    const P4 = id("Nanofábrica");
    const P2 = id("Superconductores");
    const kA = Object.keys(esq).find((k) => esq[k].out[0] === P3a);
    const kB = Object.keys(esq).find((k) => esq[k].out[0] === P3b);
    esq[kA] = { ...esq[kA], in: [[P2, 2]], out: [P3a, 1] };
    esq[kB] = { ...esq[kB], in: [[P2, 2]], out: [P3b, 1] };
    const r = calcularLotes(entrada({ objetivo: P4, esquemas: esq, cantidad: 1, guardado: guardado({ [P2]: 10, [id("Metales reactivos")]: 40, [PLASM]: 999, [AGUA]: 999 }) }), pasada);
    return r.filas.find((f) => f.tipo === P2)?.ciclos;
  };
  // 6 Explosivos y 6 Ukomi piden 12 + 12 Superconductores, y hay 10 guardados. Sumados antes:
  // 24 − 10 = 14 → 3 ciclos de 5. Cada uno mirando el almacén por su cuenta: 12 − 10 = 2 → 1 ciclo,
  // dos veces: 2 ciclos, y los 10 guardados contados dos veces.
  ok(compartida(pasadaLotes) === 3, `demanda compartida: 12 + 12 Superconductores se suman antes de mirar los 10 guardados: 3 ciclos (${compartida(pasadaLotes)})`);
  ok(compartida(sinSumar) === 2, `control: sin sumar, cada uno cuenta los 10 guardados: 2 ciclos (${compartida(sinSumar)})`);

  // (b) Fabricar sin gastar primero lo guardado del intermedio: solo el P1 y el objetivo tiran de lo
  //     guardado.
  const sinGuardadoIntermedio = (objetivo, cantidad, esquemas, guardado) => {
    const g = new Map([...guardado].filter(([t]) => t === objetivo || tiersPi(esquemas).get(t) === 1));
    return pasadaLotes(objetivo, cantidad, esquemas, g);
  };
  const malB = bateria(sinGuardadoIntermedio, false);
  ok(malB.some((m) => m.includes("Superconductores")), `sin gastar lo guardado del intermedio falla el caso fijo (${malB.length} comprobaciones: ${malB.map((m) => m.split(".")[0]).join(", ")})`);
}

// ---------- S. Sostenido ----------
// Las redes de prueba se cuentan con la calcularPiFlujo DE VERDAD (no un flujo escrito a mano):
// así S2 y S4 se prueban sobre lo que de verdad le llega al Planificador.
const AHORA = Date.parse("2026-01-01T00:00:00Z");
const VIVO = "2026-01-03T00:00:00Z";
const ESQ_ID = new Map(Object.entries(ESQ).map(([k, s]) => [s.out[0], Number(k)]));
const P0_DE = (p1) => ESQ[ESQ_ID.get(p1)].in[0][0];
/** Una colonia de Jita con almacén, extractores [[P0, porHora]] (ciclo de 900 s, sin install_time:
 *  ritmo = base) y fábricas [[producto, cuántas]], todas con ruta desde y hacia el almacén. */
function colonia(planeta, { ext = [], fab = [], guardado: g = [] } = {}) {
  let pid = 1;
  const ALM = pid++;
  const pins = [{ pin_id: ALM, type_id: 1, schematic_id: null, expiry_time: null, install_time: null, last_cycle_start: null, extractor: null,
    contents: g.map(([type_id, amount]) => ({ type_id, amount })) }];
  const routes = [];
  for (const [p0, porHora] of ext) {
    const id = pid++;
    pins.push({ pin_id: id, type_id: 2, schematic_id: null, expiry_time: VIVO, install_time: null, last_cycle_start: null, contents: [],
      extractor: { product_type_id: p0, qty_per_cycle: porHora / 4, cycle_time: 900 } });
    routes.push({ source_pin_id: id, destination_pin_id: ALM, content_type_id: p0, quantity: porHora / 4 });
  }
  for (const [producto, cuantas] of fab) {
    const esq = ESQ_ID.get(producto);
    for (let k = 0; k < cuantas; k++) {
      const id = pid++;
      pins.push({ pin_id: id, type_id: 3, schematic_id: esq, expiry_time: null, install_time: null, last_cycle_start: null, extractor: null, contents: [] });
      for (const [i, q] of ESQ[esq].in) routes.push({ source_pin_id: ALM, destination_pin_id: id, content_type_id: i, quantity: q });
      routes.push({ source_pin_id: id, destination_pin_id: ALM, content_type_id: producto, quantity: ESQ[esq].out[1] });
    }
  }
  return { planet: { system_id: 30000142, system_name: "Jita", planet_id: planeta, character_id: 1, planet_type: "barren", upgrade_level: 4,
    num_pins: pins.length, last_update: null }, detalle: { pins, routes } };
}
const REFRI = id("Refrigerante");
const sost = (o, op) => {
  const colonias = o.colonias ?? [];
  const flujo = calcularPiFlujo(colonias, ESQ, new Map(), AHORA, 8);
  return calcularSostenido({ objetivo: UKOMI, ritmo: 6, unidad: "hora", esquemas: ESQ, flujo, guardado: guardado({}), colonias, p0table: P0, ...o }, op);
};
const filaS = (r, t) => r.filas.find((f) => f.tipo === t);

console.log("Sostenido: el caso fijo del brief (Superconductor Ukomi a 6/h, sin producir nada)");
{
  const r = sost({});
  const f = (t) => filaS(r, t);
  ok(f(UKOMI)?.fabricas === 2 && f(UKOMI)?.clase === "avanzada" && f(UKOMI)?.montar.anadir === 2, "S1. Ukomi: 2 fábricas avanzadas, +2");
  ok([COMB, SUPER].every((t) => cerca(f(t)?.pideHora, 20) && f(t)?.fabricas === 4 && f(t)?.montar.anadir === 4), "S1. Combustible sintético y Superconductores: 20/h, 4 avanzadas cada uno");
  ok([ELEC, OXI, PLASM, AGUA].every((t) => cerca(f(t)?.pideHora, 160) && f(t)?.fabricas === 4 && f(t)?.clase === "basica"), "S1. Electrolitos, Oxígeno, Plasmoide y Agua: 160/h, 4 básicas cada uno");
  const p0s = [ELEC, OXI, PLASM, AGUA].map(P0_DE);
  ok(p0s.every((t) => cerca(f(t)?.pideHora, 24000) && f(t)?.fabricas === null && cerca(f(t)?.faltaHora, 24000)), "S5. sus cuatro P0: 24.000/h cada uno, sin extractores");
  ok(r.cifras.anadir.avanzada === 10 && r.cifras.anadir.basica === 16 && r.cifras.anadir.alta === 0, "S7. total: 10 avanzadas y 16 básicas");
  ok(r.filas.at(-1).tier === 0 && r.filas[0].tipo === UKOMI && r.filas.length === 11, "por nivel, del objetivo al P0 (11 filas)");
  ok(cerca(r.cifras.objetivoHora, 6) && r.cifras.tienesHora === 0 && cerca(r.cifras.faltaHora, 6), "S7. objetivo 6/h, ya produces 0, te falta 6/h");
  const pE = f(P0_DE(ELEC)).pista;
  ok(pE?.tiposPlaneta.join() === "gas,storm", "S5. la pista del P0: los tipos de planeta");
  const d = sost({ ritmo: 144, unidad: "dia" });
  const w = sost({ ritmo: 1008, unidad: "semana" });
  ok([d, w].every((x) => cerca(x.cifras.objetivoHora, 6) && x.cifras.anadir.avanzada === 10 && x.cifras.anadir.basica === 16), "ritmo por día (144) y por semana (1.008): lo mismo que 6/h");
}

console.log("Sostenido: S2, S3 y S4 sobre redes contadas con calcularPiFlujo");
{
  // La mitad: Superconductores a 20/h piden 160 Agua/h; produces 80 (2 básicas a pleno).
  const r = sost({ objetivo: SUPER, ritmo: 20, colonias: [colonia(1, { ext: [[P0_DE(AGUA), 12000]], fab: [[AGUA, 2]] })] });
  const a = filaS(r, AGUA);
  ok(cerca(a.tienesHora, 80) && a.cubierto === 0.5 && a.montar.anadir === 2 && !a.montar.frenadas, "S3. ya produce la mitad: 50 %, +2 básicas");
}
{
  // (a) 4 básicas de Agua a pleno; otra cadena (Refrigerante) se lleva los 160/h.
  const col = colonia(1, { ext: [[P0_DE(AGUA), 24000], [P0_DE(ELEC), 24000]], fab: [[AGUA, 4], [ELEC, 4], [REFRI, 4]] });
  const r = sost({ colonias: [col] });
  const a = filaS(r, AGUA);
  ok(cerca(a.fueraHora, 160) && a.tienesHora === 0 && a.libreHora === 0, `S2. (a) otra cadena se lleva 160/h: tienes 0, libre 0 (fuera ${a.fueraHora})`);
  ok(a.montar.anadir === 4 && !a.montar.frenadas && !a.montar.cubierto, "S4. (a) «+4 fábricas básicas», sin lo del insumo");
  // El control: contar como «tienes» lo que gasta otra cadena.
  const malo = sost({ colonias: [col] }, { contarFuera: false });
  const am = filaS(malo, AGUA);
  ok(am.tienesHora === 160 && am.montar.anadir !== 4 && am.montar.cubierto, "control: contando como tuyo lo que gasta la otra cadena, (a) falla: «Cubierto» en vez de «+4»");
}
{
  // (b) 4 básicas frenadas a la mitad (dan 80); otra cadena se lleva 80.
  // (y su ritmoHora, que solo se enseña: «las que tienes van al 50 %», ritmo / capacidad.)
  const r = sost({ colonias: [colonia(1, { ext: [[P0_DE(AGUA), 12000], [P0_DE(ELEC), 24000]], fab: [[AGUA, 4], [ELEC, 4], [REFRI, 2]] })] });
  const a = filaS(r, AGUA);
  ok(a.tienesHora === 0 && cerca(a.libreHora, 80) && a.montar.anadir === 2 && a.montar.frenadas, `S4. (b) tienes 0, libre 80: «+2 fábricas básicas · las que tienes van al 50 %» (libre ${a.libreHora})`);
  ok(cerca(a.capacidadHora, 160) && cerca(a.ritmoHora, 80), `S4. (b) ritmo 80 de capacidad 160: «van al 50 %» (ritmo ${a.ritmoHora}, capacidad ${a.capacidadHora})`);
}
{
  // (c) 4 básicas frenadas a la mitad; nadie más gasta.
  const r = sost({ colonias: [colonia(1, { ext: [[P0_DE(AGUA), 12000]], fab: [[AGUA, 4]] })] });
  const a = filaS(r, AGUA);
  ok(cerca(a.tienesHora, 80) && cerca(a.libreHora, 160) && a.montar.anadir === 0 && a.montar.frenadas, "S4. (c) tienes 80, libre 160: solo «las que tienes van al N %»");
}
{
  // Cubierto: 4 básicas a pleno y nadie más gasta.
  const r = sost({ objetivo: SUPER, ritmo: 20, colonias: [colonia(1, { ext: [[P0_DE(AGUA), 24000]], fab: [[AGUA, 4]] })] });
  const a = filaS(r, AGUA);
  ok(a.cubierto === 1 && a.montar.cubierto && a.montar.anadir === 0 && !a.montar.frenadas, "S4. 4 a pleno para 160/h: «Cubierto»");
  ok(filaS(r, P0_DE(AGUA)).tienesHora === 24000 && filaS(r, P0_DE(AGUA)).faltaHora === 0, "S5. el P0 extraído cuenta como «tienes»");
}
{
  // S6: el guardado del objetivo y de la cadena, en días de lo que pide.
  const r = sost({ guardado: guardado({ [UKOMI]: 310, [COMB]: 620, [AGUA]: 0 }) });
  const gU = r.guardados.find((g) => g.tipo === UKOMI);
  const gC = r.guardados.find((g) => g.tipo === COMB);
  ok(gU?.unidades === 310 && cerca(gU.dias, 310 / 144) && cerca(r.cifras.diasGuardadoObjetivo, 310 / 144), "S6. Ukomi: 310 unidades, 2,2 días de 6/h");
  ok(gC && cerca(gC.dias, 620 / 480) && r.guardados.length === 2, "S6. Combustible sintético: 620 de 20/h; los que no tienen nada no salen");
}
{
  // Duda 1: «tienes» de un P0 descuenta lo de fuera, como S2. Con los esquemas de verdad no puede
  // pasar: cada P0 lo gasta un solo P1, y la fábrica que gasta un P0 de la cadena fabrica un P1 de
  // la cadena. Se comprueba, para que el día que cambie se vea.
  const gastanP0 = new Map();
  for (const s of Object.values(ESQ)) for (const [i] of s.in) if (!ESQ_ID.has(i)) gastanP0.set(i, (gastanP0.get(i) ?? 0) + 1);
  ok(gastanP0.size === 15 && [...gastanP0.values()].every((n) => n === 1), "cada P0 lo gasta un solo esquema: «fuera» de un P0 es siempre 0");
}

// (d) La invariante de S4, en redes al azar (semilla fija): con tienes < pide, o falta capacidad o
// van frenadas. Si no, la cuenta tiene un fallo.
console.log("Sostenido: la invariante de S4, sobre redes al azar con semilla fija");
{
  let semilla = 20261202;
  const azar = () => (semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648;
  const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
  const productos = [...ESQ_ID.keys()];
  const tiers = tiersPi(ESQ);
  let filasP1 = 0;
  let malas = 0;
  let conFuera = 0;
  let frenadasYFalta = 0;
  const REDES = 400;
  for (let k = 0; k < REDES; k++) {
    const cols = [];
    for (let c = entre(1, 4); c > 0; c--) {
      const fab = [];
      const ext = [];
      for (let j = entre(1, 6); j > 0; j--) {
        const p = productos[entre(0, productos.length - 1)];
        fab.push([p, entre(1, 5)]);
        if (tiers.get(p) === 1 && azar() < 0.8) ext.push([P0_DE(p), entre(1000, 30000)]);
      }
      cols.push(colonia(100 + c, { ext, fab }));
    }
    const objetivo = productos[entre(0, productos.length - 1)];
    const r = sost({ objetivo, ritmo: entre(1, 200), unidad: "hora", colonias: cols });
    for (const f of r.filas) {
      if (!f.montar) continue;
      filasP1++;
      if (f.fueraHora > 0) conFuera++;
      if (f.montar.anadir > 0 && f.montar.frenadas) frenadasYFalta++;
      const falta = f.tienesHora < f.pideHora - 1e-9;
      if (falta && f.montar.anadir === 0 && !f.montar.frenadas) malas++;
      if (!falta && !f.montar.cubierto) malas++;
      if (f.montar.cubierto && (f.montar.anadir > 0 || f.montar.frenadas)) malas++;
    }
  }
  ok(malas === 0, `${REDES} redes, ${filasP1} filas P1+: nunca «ni falta capacidad ni van frenadas» con tienes < pide (${malas})`);
  ok(conFuera > 0 && frenadasYFalta > 0, `y la prueba no es trivial: ${conFuera} filas con otra cadena gastando, ${frenadasYFalta} con «+N · van al N %»`);
}

// ---------------------------------------------------------------------------------------------
console.log("L5 en detalle (bloque «Para fabricar más»): solo se enseña, no cambia nada");
{
  // Sobre todos los productos P2+ con un guardado inventado: `siguiente` son los mismos P1 que
  // `manda`; lo que falta nunca pasa de lo que añade el ciclo; y lo que añade es exactamente
  // pide(máximo + un ciclo) − pide(máximo).
  const tiers = tiersPi(ESQ);
  const tipos = [...tiers.keys()].sort((a, b) => a - b);
  const m = {};
  tipos.forEach((t, i) => {
    if (tiers.get(t) >= 1 && tiers.get(t) <= 3) m[t] = (tiers.get(t) === 1 ? 700 : 20) * ((i % 7) + 1);
  });
  const g = guardado(m);
  const GUARDADO_MAP = new Map(g.porTipo.map((x) => [x.tipo, { enPlanetas: x.enPlanetas, enHangares: x.enHangares }]));
  let mal = 0;
  let conVarios = 0;
  let total = 0;
  for (const s of Object.values(ESQ)) {
    const t = s.out[0];
    if ((tiers.get(t) ?? 0) < 2) continue;
    const r = calcularLotes(entrada({ objetivo: t, guardado: g }));
    total++;
    const a = [...r.manda].sort((x, y) => x - y).join();
    const b = r.siguiente.map((x) => x.tipo).sort((x, y) => x - y).join();
    if (a !== b) mal++;
    const unCiclo = s.out[1];
    const pMax = new Map(pasadaLotes(t, r.maximo.total, ESQ, GUARDADO_MAP).filas.map((f) => [f.tipo, f.pide]));
    const pMas = new Map(pasadaLotes(t, r.maximo.total + unCiclo, ESQ, GUARDADO_MAP).filas.map((f) => [f.tipo, f.pide]));
    for (const x of r.siguiente) {
      if (!(x.falta > 0 && x.falta <= x.pideCiclo)) mal++;
      if (x.pideCiclo !== pMas.get(x.tipo) - (pMax.get(x.tipo) ?? 0)) mal++;
    }
    for (let i = 1; i < r.siguiente.length; i++) if (r.siguiente[i - 1].pideCiclo < r.siguiente[i].pideCiclo) mal++;
    if (r.siguiente.length > 1) conVarios++;
  }
  ok(mal === 0, `${total} objetivos P2+: siguiente = manda, 0 < falta <= pideCiclo = pide(M+ciclo) − pide(M), ordenados (${mal} mal)`);
  ok(conVarios > 0, `y la prueba no es trivial: ${conVarios} con más de un P1 en «siguiente»`);
}

// ---------------------------------------------------------------------------------------------
console.log("Las casillas: solo cuentan los dígitos (visto en pantalla el 02-12: «87.929» salía 87)");
{
  const casos = [
    ["87.929", 87929],
    ["1 008", 1008],
    ["12,5", 125],
    ["", null],
    ["   ", null],
    ["abc", null],
    ["144", 144],
    ["1.234.567", 1234567],
  ];
  for (const [s, esperado] of casos) ok(enteroCasilla(s) === esperado, `«${s}» → ${esperado ?? "vacío"} (sale ${enteroCasilla(s)})`);
  // El control: la lectura de antes (type="number" + Number + floor) TIENE que fallar «87.929».
  const antes = (s) => {
    const t = s.trim();
    if (t === "") return null;
    const n = Number(t.replace(",", "."));
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  };
  ok(antes("87.929") !== 87929 && antes("87.929") === 87, `control: la lectura de antes da ${antes("87.929")} con «87.929», no 87929`);
}

console.log(`\n${cuenta - fallos}/${cuenta} ${fallos === 0 ? "bien" : "MAL"}`);
process.exit(fallos === 0 ? 0 : 1);
