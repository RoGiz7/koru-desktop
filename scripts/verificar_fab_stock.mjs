// Comprobador de src/fabStock.ts: el stock con el que cuentan el árbol de Industria y Pedidos.
//
//   node scripts/verificar_fab_stock.mjs
//
// ★ POR QUÉ VA APARTE. El stock es lo primero que cambia en la fase siguiente de Fabricación (dejar
//   de contar lo montado en naves, separar la bodega del hangar). Esta prueba deja escrito cómo se
//   comporta HOY, para ver exactamente qué se mueve cuando se cambie:
//
//   A) Da lo mismo que antes: las dos copias que había (industry.tsx y pedidos.tsx en `aeb3fb3`,
//      sacadas con `git show` y ejecutadas tal cual) contra el módulo, bit a bit.
//   B) Comportamiento de hoy, con datos inventados (ubicaciones con números, sin sitios reales).
//   C) Dos cuentas equivocadas que TIENEN que tumbar B: una que no distingue la ubicación y otra que
//      da un 0 en vez de «no lo sé» para una ficha sin estructura.
//
// ⚠️ Necesita la historia de git (parte A): en un clon `--depth 1` da error a propósito.
import { execFileSync } from "node:child_process";
import { isDeepStrictEqual } from "node:util";
import { stripTypeScriptTypes } from "node:module";
import * as stock from "../src/fabStock.ts";

const avisar = process.emitWarning;
process.emitWarning = (w, ...r) => (String(w).includes("stripTypeScriptTypes") ? undefined : avisar.call(process, w, ...r));

const BASE = "aeb3fb3";
let fallos = 0;
let n = 0;
const ok = (c, m) => {
  n++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};

const leer = (f) => {
  try {
    return execFileSync("git", ["show", `${BASE}:${f}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).replace(/\r\n/g, "\n");
  } catch {
    console.log(`✗ No puedo leer ${BASE}:${f} con git (¿clon sin historia?). La parte A no se salta.`);
    process.exit(1);
  }
};
const cuerpo = (txt, ini, fin) => {
  const a = txt.indexOf(ini);
  if (a < 0 || txt.indexOf(ini, a + 1) >= 0) throw new Error(`«${ini}» no es único`);
  const b = txt.indexOf(fin, a + ini.length);
  return txt.slice(a + ini.length, b);
};
const compilar = (fuente) =>
  new Function(`return ${stripTypeScriptTypes(`(function () {\n${fuente}\n})`, { mode: "strip" })}();`)();

const IND = leer("src/industry.tsx");
const PED = leer("src/pedidos.tsx");
const viejo = compilar(`
  // BomPanel: el total se calculaba en un efecto que hacía setStock(m).
  function totalBom(stockRows) { let out = null; const setStock = (m) => { out = m; };
    ${cuerpo(IND, "  // Total global (comportamiento de siempre)…\n  useEffect(() => {", "}, [stockRows]);")}
    return out; }
  function aquiBom(stockRows, st) {${cuerpo(IND, "const stockHere = useMemo(() => {", "}, [stockRows, st?.structure_id]);")}}
  function totalPed(stockRows) {${cuerpo(PED, "const stockAll = useMemo(() => {", "}, [stockRows]);")}}
  function aquiPed(stockRows, st) {${cuerpo(PED, "const stockHere = useMemo(() => {", "}, [stockRows, st?.structure_id]);")}}
  return { totalBom, aquiBom, totalPed, aquiPed };
`);

let semilla = 7;
const azar = () => ((semilla = (semilla * 1664525 + 1013904223) >>> 0), semilla / 4294967296);
const filasAlAzar = () =>
  Array.from({ length: Math.floor(azar() * 40) }, () => ({
    type_id: 34 + Math.floor(azar() * 8),
    quantity: Math.floor(azar() * 1e6),
    location_id: [1_000_000_000_001, 1_000_000_000_002, 60003760][Math.floor(azar() * 3)],
  }));

console.log(`A) fabStock.ts da lo mismo que las dos copias de ${BASE}`);
{
  let difs = 0;
  for (let i = 0; i < 3000; i++) {
    const rows = azar() < 0.05 ? null : filasAlAzar();
    const st = [null, undefined, { structure_id: null }, { structure_id: 1_000_000_000_001 }, { structure_id: 60003760 }][Math.floor(azar() * 5)];
    const sid = st?.structure_id;
    // BomPanel no calculaba el total con las filas aún sin llegar (null): se queda con el anterior.
    if (rows != null && !isDeepStrictEqual([...viejo.totalBom(rows)], [...stock.stockTotal(rows)])) difs++;
    // (el `return` del efecto viejo devuelve undefined: no llega a llamar a setStock)
    if (rows == null && viejo.totalBom(rows) != null) difs++;
    if (!isDeepStrictEqual([...viejo.totalPed(rows)], [...stock.stockTotal(rows ?? [])])) difs++;
    const a1 = viejo.aquiBom(rows, st);
    const a2 = viejo.aquiPed(rows, st);
    const a3 = stock.stockEnInstalacion(rows, sid);
    const lista = (m) => (m == null ? m : [...m]);
    if (!isDeepStrictEqual(lista(a1), lista(a3)) || !isDeepStrictEqual(lista(a2), lista(a3))) difs++;
  }
  ok(difs === 0, `3.000 inventarios al azar: total y en instalación iguales a los de Industria y Pedidos (${difs} diferencias)`);
}

/** La batería B sobre cualquier implementación. Devuelve los casos que fallan. */
function bateria(impl, informar) {
  const mal = [];
  const chk = (c, m) => {
    if (!c) mal.push(m);
    if (informar) ok(c, m);
  };
  const AQUI = 1_000_000_000_001;
  const OTRA = 1_000_000_000_002;
  const filas = [
    { type_id: 34, quantity: 1000, location_id: AQUI },
    { type_id: 34, quantity: 500, location_id: OTRA },
    { type_id: 34, quantity: 25, location_id: AQUI }, // otro montón del mismo tipo en el mismo sitio
    { type_id: 35, quantity: 7, location_id: OTRA },
  ];
  const t = impl.stockTotal(filas);
  chk(t.get(34) === 1525 && t.get(35) === 7 && t.size === 2, "B1 el total suma por tipo todos los montones de todas las ubicaciones (34 → 1.525, 35 → 7)");
  const h = impl.stockEnInstalacion(filas, AQUI);
  chk(h != null && h.get(34) === 1025 && !h.has(35) && h.size === 1, "B2 en la instalación solo cuenta lo de su estructura (34 → 1.025; el 35 no está)");
  chk(impl.stockEnInstalacion(filas, null) === null, "B3 ficha sin estructura (manual): «no lo sé» (null), no un 0");
  chk(impl.stockEnInstalacion(null, AQUI) === null, "B4 sin las filas todavía: null");
  const v = impl.stockEnInstalacion([], AQUI);
  chk(v != null && v.size === 0, "B5 sin nada en ninguna parte y con estructura: vacío (sí se sabe que no hay nada)");
  // Comportamiento de hoy, que CAMBIA en la fase del stock: las filas no dicen si algo va montado
  // en una nave, así que se suma todo. Si el backend empieza a mandar un `flag`, esto no lo mira.
  const montado = [{ type_id: 2048, quantity: 1, location_id: AQUI, flag: "HiSlot0" }, { type_id: 2048, quantity: 3, location_id: AQUI, flag: "Hangar" }];
  chk(impl.stockTotal(montado).get(2048) === 4, "B6 comportamiento de hoy: lo montado en una nave cuenta como stock (2048 → 4). Cambia en la fase del stock");
  return mal;
}

console.log("\nB) comportamiento de hoy");
bateria(stock, true);

console.log("\nC) las equivocadas tienen que caer");
{
  const sinUbicacion = { ...stock, stockEnInstalacion: (rows, sid) => (rows == null || sid == null ? null : stock.stockTotal(rows)) };
  const ceroPorNoSe = { ...stock, stockEnInstalacion: (rows, sid) => (rows == null ? null : sid == null ? new Map() : stock.stockEnInstalacion(rows, sid)) };
  const m1 = bateria(sinUbicacion, false);
  ok(m1.some((x) => x.startsWith("B2")), `no distinguir la ubicación tumba B2 (cae: ${m1.map((x) => x.slice(0, 2)).join(", ") || "nada"})`);
  const m2 = bateria(ceroPorNoSe, false);
  ok(m2.some((x) => x.startsWith("B3")), `un 0 en vez de «no lo sé» tumba B3 (cae: ${m2.map((x) => x.slice(0, 2)).join(", ") || "nada"})`);
}

console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
