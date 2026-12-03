// Comprobador de la cuenta de Fabricación: src/fabCuenta.ts, src/fabStock.ts, src/fabReaccion.ts y
// src/fabCiencia.ts.
//
//   node scripts/verificar_fabricacion.mjs
//
// ★ POR QUÉ EXISTE. Las fórmulas de industria están contrastadas con el juego al ISK y al segundo,
//   pero vivían dentro de componentes React y los casos con los que se contrastaron solo existían
//   como comentarios: ninguna prueba automática. En la fase 0 de Fabricación se sacaron a módulos
//   puros, cortando y pegando. Esto comprueba dos cosas distintas, y hacen falta las dos:
//
//   A) QUE DA LO MISMO QUE ANTES. Cada cuenta del módulo se compara con el código tal como estaba
//      en `aeb3fb3` (antes de moverla), sacado con `git show`: el texto original de cada función o
//      de cada `useMemo` se ejecuta tal cual (quitándole los tipos) sobre miles de entradas
//      inventadas con los rigs y estructuras de verdad, y se exige igualdad BIT A BIT (Object.is).
//      Esto es lo que garantiza que ninguna cifra de pantalla cambia.
//
//   B) QUE DA LO QUE DIJO EL JUEGO. Los casos de trabajos reales de RoGiz7, con los números
//      esperados ESCRITOS A MANO y su cuenta en el comentario — no copiados de la salida del
//      programa, que solo probaría que el programa se parece a sí mismo. Con los JSON de verdad
//      donde el caso lo pide (public/industry_rigs.json, bp_tree.json, bp_industry.json).
//      Cada caso comprueba el valor exacto (tolerancia 1e-6) Y el entero que enseñó el juego con
//      Math.round. Nunca `floor`: 458,99999999999994 s con `floor` daría 458 y el juego dijo 459.
//
//   C) QUE B PUEDE FALLAR. La batería B se pasa también a las cuentas equivocadas que ya conocemos
//      (aplicar un rig que no cubre naves, el −5,0 % de pantalla, sumar skills, la bonificación
//      sobre los impuestos, impuestos sobre el VEO en invención, redondear en vez de truncar…).
//      Cada una TIENE que tumbar su caso. Si no lo tumba, el caso no distingue nada.
//
// ⚠️ Necesita la historia de git (como verificar_pi y verificar_entreno): en un clon `--depth 1`
//   la parte A da error A PROPÓSITO, en vez de saltarse en silencio.
// ⚠️ Sin sistemas ni estructuras reales: la ficha del caso 1 es «un Sotiyo, seguridad −0,29».
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { stripTypeScriptTypes } from "node:module";
import * as cuenta from "../src/fabCuenta.ts";
import * as reaccion from "../src/fabReaccion.ts";
import * as ciencia from "../src/fabCiencia.ts";

// `stripTypeScriptTypes` avisa de que es experimental en cada ejecución; el aviso no dice nada de
// la prueba y tapa el veredicto. Solo se calla ESE aviso.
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
const cerca = (a, b) => typeof a === "number" && Math.abs(a - b) < 1e-6;
const json = (f) => JSON.parse(readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8"));
const IR = json("industry_rigs.json");
const IND = json("bp_industry.json");
const TREE = json("bp_tree.json");

// ---------- A) el código de antes ----------
let VIEJO;
try {
  VIEJO = execFileSync("git", ["show", `${BASE}:src/industry.tsx`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
} catch (e) {
  console.log(`✗ No puedo leer ${BASE}:src/industry.tsx con git (¿clon sin historia?). La parte A no se salta.`);
  process.exit(1);
}
VIEJO = VIEJO.replace(/\r\n/g, "\n");

/** Texto de una función de primer nivel del fichero viejo, sin `export`. */
function funcion(nombre) {
  const a = VIEJO.indexOf(`function ${nombre}(`);
  if (a < 0) throw new Error(`no encuentro function ${nombre} en ${BASE}`);
  const b = VIEJO.indexOf("\n}\n", a);
  return VIEJO.slice(a, b + 3);
}
/** Texto de una declaración de primer nivel (`const X = …;` que acaba en `};` o `;`). */
function constante(ini, fin) {
  const a = VIEJO.indexOf(ini);
  if (a < 0 || VIEJO.indexOf(ini, a + 1) >= 0) throw new Error(`«${ini}» no es único en ${BASE}`);
  const b = VIEJO.indexOf(fin, a);
  return VIEJO.slice(a, b + fin.length);
}
/** Cuerpo de un `useMemo(() => { … }, [deps])` o de una flecha `=> { … };` del fichero viejo. */
function cuerpo(ini, fin) {
  const a = VIEJO.indexOf(ini);
  if (a < 0 || VIEJO.indexOf(ini, a + 1) >= 0) throw new Error(`«${ini}» no es único en ${BASE}`);
  const b = VIEJO.indexOf(fin, a + ini.length);
  if (b < 0) throw new Error(`no encuentro el final de «${ini}»`);
  return VIEJO.slice(a + ini.length, b);
}
/** Ejecuta un programa TypeScript del fichero viejo y devuelve lo que exporte con `return`. */
function compilar(fuente, nombres = [], valores = []) {
  // Envuelto en una función: el analizador de tipos no admite un `return` suelto.
  const js = stripTypeScriptTypes(`(function () {
${fuente}
})`, { mode: "strip" });
  return new Function(...nombres, `return ${js}();`)(...valores);
}

// Números aleatorios repetibles: una diferencia se tiene que poder reproducir.
let semilla = 20261203;
const azar = () => {
  semilla = (semilla * 1664525 + 1013904223) >>> 0;
  return semilla / 4294967296;
};
const uno = (l) => l[Math.floor(azar() * l.length)];
const entero = (a, b) => a + Math.floor(azar() * (b - a + 1));

const RIGS = Object.keys(IR.rigs).map(Number);
const ESTRUCTURAS = Object.keys(IR.structures).map(Number);
// ⚠️ 17 planos (16 sin publicar y el 29267, publicado pero fuera del mercado) tienen actividad de fabricación pero ningún material (`in` no existe).
//   Abrir uno en la pantalla revienta el panel («a.in is not iterable») — antes y ahora, la misma
//   línea. Visto en la fase 0 y no arreglado; apuntado en el HANDOFF. Aquí se dejan fuera.
const PLANOS_M = Object.keys(IND).filter((k) => IND[k].m && Array.isArray(IND[k].m.in));
const SIN_IN = Object.keys(IND).filter((k) => IND[k].m && !Array.isArray(IND[k].m.in));
const CATS = [...new Set(Object.values(TREE.bp).map((x) => x[0]))];
const GRPS = [...new Set(Object.values(TREE.bp).map((x) => x[1]))];
const SEGS = [null, -1, -0.29, -0.05, 0, 0.04, 0.05, 0.06, 0.1, 0.14, 0.15, 0.45, 0.449, 0.5, 0.7, 1];

/** Una ficha inventada, con rigs y estructuras de verdad (y alguno que no existe). */
function fichaAlAzar() {
  const tba = uno(["", "", "{}", '{"mfg":2.5}', '{"mfg":0,"copy":1}', '{"invention":1,"copy":0}', "{roto", '{"reaction_comp":3,"reaction_bio":0.5}']);
  return {
    id: 1,
    structure_id: uno([null, 1_000_000_000_001]),
    name: "prueba",
    system_id: 30000142,
    type_id: uno([null, 999999, ...ESTRUCTURAS, 35827, 35836]),
    has_mfg: azar() < 0.8,
    has_lab: azar() < 0.6,
    has_reactor: azar() < 0.5,
    rigs: Array.from({ length: entero(0, 3) }, () => (azar() < 0.05 ? 424242 : uno(RIGS))),
    tax: uno([null, 0, 1, 2.5, 10]),
    tax_by_activity: tba,
    services: "",
    eligible: true,
    source: "manual",
    notes: null,
  };
}
const preciosAlAzar = (tids, huecos = 0.1) => {
  const m = new Map();
  for (const t of tids) if (azar() > huecos) m.set(t, Math.round(azar() * 1e6) / 100);
  return m;
};
const indiceAlAzar = () =>
  uno([
    null,
    {},
    { manufacturing: azar() * 0.15 },
    { manufacturing: azar() * 0.15, copying: azar() * 0.15, invention: azar() * 0.15, reaction: azar() * 0.15 },
    { reactions: azar() * 0.1 },
  ]);

console.log(`A) fabCuenta.ts da lo mismo que ${BASE}:src/industry.tsx`);
{
  const prog = `
    ${constante("const CCS_SURCHARGE", ";")}
    ${constante("const SCOPE_CAT", "};")}
    ${funcion("taxFor")}
    ${funcion("secBand")}
    ${funcion("matFactor")}
    ${funcion("matQty")}
    ${funcion("makeBonosFor")}
    ${funcion("makeTimeFor")}
    function bpByProduct(ind) {${cuerpo("const bpByProduct = useMemo(() => {", "}, [ind]);")}}
    function allTids({ ind, bp, bpByProduct }) {${cuerpo("const allTids = useMemo(() => {", "}, [ind, bp.type_id, bpByProduct]);")}}
    function rows({ ind, bp, runs, bonosFor, tree, open, meOf, bpByProduct }) {${cuerpo(
      "const rows = useMemo(() => {",
      "}, [ind, bp, runs, bonosFor, tree, open, meOf, bpByProduct]);",
    )}}
    function cost({ act, adj, runs, idx, bonos, st }) {${cuerpo(
      "const cost = useMemo(() => {",
      "}, [act, adj, runs, idx, bonos, st, st?.has_mfg]);",
    )}}
    function buildUnit(sb, { ind, meOf, tree, bonosFor, prices, adj, idx, bonos, st }) {${cuerpo(
      "const buildUnit = (sb: string): { unit: number; est: boolean } | null => {",
      "\n  };\n",
    )}}
    function shopping({ rows, open, stockUsed, prices, vols }) {${cuerpo(
      "const shopping = useMemo(() => {",
      "}, [rows, open, stockUsed, prices, vols]);",
    )}}
    function leyendaFab(c) {
      const INDUSTRY_SKILL = 3380, ADV_INDUSTRY_SKILL = 3388;
      return ${(() => {
        const t = cuerpo("const f =\n                    ", ";\n                  const missing = (act?.sk");
        return t;
      })()};
    }
    return { taxFor, secBand, matFactor, matQty, makeBonosFor, makeTimeFor, bpByProduct, allTids, rows, cost, buildUnit, shopping, leyendaFab };
  `;
  const v = compilar(prog);

  // Constantes: las mismas.
  ok(cuenta.CCS_SURCHARGE === 0.04 && isDeepStrictEqual(cuenta.SCOPE_CAT, compilar(`${constante("const SCOPE_CAT", "};")} return SCOPE_CAT;`)),
    "CCS_SURCHARGE y SCOPE_CAT, iguales");
  const viejoIds = compilar(
    `${constante("const ADV_INDUSTRY_SKILL", ";")} ${constante("const INDUSTRY_SKILL", ";")} ${constante("const SCIENCE_SKILL", ";")} ${constante("const REACTIONS_SKILL", ";")} return [ADV_INDUSTRY_SKILL, INDUSTRY_SKILL, SCIENCE_SKILL, REACTIONS_SKILL];`,
  );
  ok(isDeepStrictEqual(viejoIds, [cuenta.ADV_INDUSTRY_SKILL, cuenta.INDUSTRY_SKILL, cuenta.SCIENCE_SKILL, cuenta.REACTIONS_SKILL]),
    "identificadores de skills, iguales");
  const calViejo = execFileSync("git", ["show", `${BASE}:src/pedidosCalendario.ts`], { encoding: "utf8" });
  ok(/INDUSTRY_SKILL = 3380;/.test(calViejo) && /ADV_INDUSTRY_SKILL = 3388;/.test(calViejo),
    "los de pedidosCalendario.ts eran los mismos (3380 y 3388)");

  // secBand, en una malla fina y en los bordes.
  let difs = 0;
  for (let s = -1.2; s <= 1.2; s += 0.0005) if (v.secBand(s) !== cuenta.secBand(s)) difs++;
  for (const s of SEGS.filter((x) => x != null)) if (v.secBand(s) !== cuenta.secBand(s)) difs++;
  ok(difs === 0, `secBand igual en 4.800 seguridades (${difs} diferencias)`);

  // taxFor.
  difs = 0;
  for (let i = 0; i < 3000; i++) {
    const f = fichaAlAzar();
    for (const a of ["mfg", "invention", "copy", "reaction_comp", "reaction_bio", "reaction_hyb"])
      if (!Object.is(v.taxFor(f, a), cuenta.taxFor(f, a))) difs++;
  }
  ok(difs === 0, `taxFor igual en 18.000 consultas (${difs} diferencias)`);

  // makeBonosFor + matFactor + matQty; makeTimeFor.
  difs = 0;
  let consultas = 0;
  for (let i = 0; i < 3000; i++) {
    const st = azar() < 0.05 ? null : fichaAlAzar();
    const ir = azar() < 0.03 ? null : IR;
    const sec = uno(SEGS);
    const es = azar() < 0.5;
    const bv = v.makeBonosFor(st, ir, sec, es);
    const bn = cuenta.makeBonosFor(st, ir, sec, es);
    const tv = v.makeTimeFor(st, ir, sec);
    const tn = cuenta.makeTimeFor(st, ir, sec);
    if ((bv == null) !== (bn == null)) difs++;
    for (let k = 0; k < 6; k++) {
      const cat = azar() < 0.15 ? null : uno(CATS);
      const grp = azar() < 0.15 ? null : uno(GRPS);
      const me = entero(0, 10);
      const b1 = bv ? bv(cat, grp) : null;
      const b2 = bn ? bn(cat, grp) : null;
      consultas++;
      if (!isDeepStrictEqual(b1, b2)) difs++;
      const f1 = v.matFactor(me, b1);
      const f2 = cuenta.matFactor(me, b2);
      if (!Object.is(f1, f2)) difs++;
      const base = entero(1, 30000);
      const runs = entero(1, 500);
      if (!Object.is(v.matQty(base, runs, f1), cuenta.matQty(base, runs, f2))) difs++;
      if (!Object.is(tv(cat, grp), tn(cat, grp))) difs++;
    }
  }
  ok(difs === 0, `makeBonosFor, matFactor, matQty y makeTimeFor iguales en ${consultas} consultas (${difs} diferencias)`);

  // Índice producto → plano, tipos del árbol, el árbol, el coste, el build-vs-buy y la compra.
  ok(isDeepStrictEqual([...v.bpByProduct(IND)], [...cuenta.planoPorProducto(IND)]), "planoPorProducto igual al bpByProduct del árbol");
  const bpp = cuenta.planoPorProducto(IND);
  // ⚠️ 40 productos (casi todos estructuras de POS) llevan su propio producto entre sus materiales,
  //   directa o indirectamente. El árbol NO tiene guarda contra ciclos — ni el de antes ni el de
  //   ahora: desplegar uno de esos nodos tumba el panel con un desbordamiento de pila. Visto en la
  //   fase 0 y NO arreglado (cambiaría el comportamiento); apuntado en el HANDOFF. Aquí no se
  //   despliegan, para poder comparar el resto.
  const enCiclo = new Set();
  for (const [prod, b] of bpp) {
    const vistos = new Set();
    const pila = [b];
    while (pila.length) {
      const x = pila.pop();
      if (vistos.has(x)) continue;
      vistos.add(x);
      for (const [t] of IND[x]?.m?.in ?? []) {
        if (t === prod) enCiclo.add(prod);
        const sb = bpp.get(t);
        if (sb) pila.push(sb);
      }
    }
  }
  ok(SIN_IN.length === 17, `los planos con fabricación y sin materiales son 17 (${SIN_IN.length}): si cambia, mirar el SDE`);
  ok(enCiclo.size === 40, `los productos que se piden a sí mismos son 40 (${enCiclo.size}): si cambia, mirar el SDE`);
  difs = 0;
  let arboles = 0;
  for (let i = 0; i < 1500; i++) {
    const bpId = Number(azar() < 0.1 ? uno(Object.keys(IND).filter((k) => !SIN_IN.includes(k))) : uno(PLANOS_M));
    const tids = [...cuenta.tiposDelArbol(IND, bpId, bpp)];
    if (!isDeepStrictEqual([...v.allTids({ ind: IND, bp: { type_id: bpId }, bpByProduct: bpp })], tids)) difs++;
    const st = azar() < 0.1 ? null : fichaAlAzar();
    const sec = uno(SEGS);
    const bonosFor = cuenta.makeBonosFor(st, IR, sec, true);
    const tree = azar() < 0.05 ? null : TREE;
    const meOf = new Map();
    for (const t of [bpId, ...tids.map((t) => bpp.get(t)).filter(Boolean).map(Number)]) if (azar() < 0.6) meOf.set(t, entero(0, 10));
    // Abiertos: algún material fabricable del primer nivel y alguno más profundo.
    const open = new Set(tids.filter((t) => bpp.has(t) && !enCiclo.has(t) && azar() < 0.4));
    const runs = entero(1, 300);
    const ent = { ind: IND, bp: { type_id: bpId }, runs, bonosFor, tree, open, meOf, bpByProduct: bpp };
    const r1 = v.rows(ent);
    const r2 = cuenta.arbolFabricar({ ...ent, bpId });
    arboles++;
    if (!isDeepStrictEqual(r1, r2)) difs++;
    const adj = preciosAlAzar(tids);
    const prices = preciosAlAzar(tids);
    const vols = preciosAlAzar(tids, 0.2);
    const idx = indiceAlAzar();
    const [c, g] = tree?.bp[String(bpId)] ?? [null, null];
    const bonos = bonosFor ? bonosFor(c, g) : null;
    const act = IND[String(bpId)]?.m;
    if (!isDeepStrictEqual(v.cost({ act, adj, runs, idx, bonos, st }), cuenta.costeFabricar(act, adj, runs, st, idx, bonos))) difs++;
    for (const t of tids) {
      const sb = bpp.get(t);
      if (!sb) continue;
      const c1 = { ind: IND, meOf, tree, bonosFor, prices, adj, idx, bonos, st };
      if (!isDeepStrictEqual(v.buildUnit(sb, c1), cuenta.costeUnidadFabricar(sb, c1))) difs++;
    }
    const stockUsed = azar() < 0.2 ? null : preciosAlAzar(tids, 0.5);
    if (!isDeepStrictEqual(v.shopping({ rows: r2, open, stockUsed, prices, vols }), cuenta.listaCompra(r2, open, stockUsed, prices, vols))) difs++;
  }
  ok(difs === 0, `tiposDelArbol, arbolFabricar, costeFabricar, costeUnidadFabricar y listaCompra iguales en ${arboles} planos (${difs} diferencias)`);

  // La leyenda de fabricantes y el factor de pedidosCalendario: la misma cuenta.
  difs = 0;
  for (let i = 0; i <= 5; i++)
    for (let j = 0; j <= 5; j++) {
      const c = { levels: { 3380: i, 3388: j } };
      if (!Object.is(v.leyendaFab(c), cuenta.skillFactor(c))) difs++;
    }
  if (!Object.is(v.leyendaFab({ levels: {} }), cuenta.skillFactor({ levels: {} }))) difs++;
  ok(difs === 0, `skillFactor igual a la leyenda de fabricantes en los 37 casos (${difs} diferencias)`);
}

console.log(`\nA) fabReaccion.ts da lo mismo que ${BASE}:src/industry.tsx`);
{
  const prog = `
    ${constante("const CCS_SURCHARGE", ";")}
    ${constante("const REACTIONS_SKILL", ";")}
    ${funcion("taxFor")}
    ${funcion("secBand")}
    function reactBonos({ st, ir, sysHit, es }) {${cuerpo("const reactBonos = useMemo(() => {", "}, [st, ir, sysHit, es]);")}}
    function reactFam({ ract, ir, tree, bp }) {${cuerpo('const reactFam = useMemo((): "comp" | "hyb" | "bio" | null => {', "}, [ract, ir, tree, bp.type_id]);")}}
    function reactByProduct(ind) {${cuerpo("const reactByProduct = useMemo(() => {", "}, [ind]);")}}
    function reactRows({ ract, ind, tree, reactBonos, runs, stockUsed, prices, reactByProduct, openReact, bp }) {${cuerpo(
      "const reactRows = useMemo(() => {",
      "}, [ract, ind, tree, reactBonos, runs, stockUsed, prices, reactByProduct, openReact, bp.type_id]);",
    )}}
    function reactLeaves(reactRows, openReact) { return ${cuerpo("const reactLeaves = useMemo(\n    () => ", ",\n    [reactRows, openReact],")}; }
    function reactShop({ reactRows, reactLeaves, vols }) {${cuerpo("const reactShop = useMemo(() => {", "}, [reactRows, reactLeaves, vols]);")}}
    function reactCost({ ract, adj, runs, idx, st, reactFam }) {${cuerpo("const reactCost = useMemo(() => {", "}, [ract, adj, runs, idx, st, reactFam]);")}}
    function duracion({ ract, runs, buildChars, reactBon }) {
      const aptos = ${cuerpo("                  const aptos = ", "\n                  const h = Math.floor(s / 3600);")}
      return { s, lvl };
    }
    function leyenda(lvl) { ${cuerpo("                  const lvl = c.levels[REACTIONS_SKILL] ?? 0;\n                  ", ";\n                  const missing = (ract.sk")}; return f; }
    return { reactBonos, reactFam, reactByProduct, reactRows, reactLeaves, reactShop, reactCost, duracion, leyenda };
  `;
  const v = compilar(prog);
  const FORMULAS = Object.keys(IND).filter((k) => IND[k].r);
  const RIGS_R = RIGS.filter((id) => IR.rigs[id].react);
  const rpp = reaccion.formulaPorProducto(IND);
  ok(isDeepStrictEqual([...v.reactByProduct(IND)], [...rpp]), "formulaPorProducto igual al reactByProduct de antes");
  let difs = 0;
  let casos = 0;
  let desplegados = 0;
  for (let i = 0; i < 2000; i++) {
    const bpId = Number(uno(FORMULAS));
    const ract = IND[String(bpId)].r;
    const st = azar() < 0.05 ? null : { ...fichaAlAzar(), rigs: Array.from({ length: entero(0, 3) }, () => (azar() < 0.8 ? uno(RIGS_R) : uno(RIGS))) };
    if (st && azar() < 0.4) st.type_id = 35836; // una Tatara, la única con bono de reacción
    const sec = uno(SEGS);
    const sysHit = sec == null ? null : { id: 1, n: "x", s: sec };
    const es = azar() < 0.5;
    const tree = azar() < 0.1 ? null : TREE;
    const ir = azar() < 0.03 ? null : IR;
    const b1 = v.reactBonos({ st, ir, sysHit, es });
    const b2 = reaccion.makeReactBonosFor(st, ir, sysHit ? sysHit.s : null, es);
    if ((b1 == null) !== (b2 == null)) difs++;
    for (const g of [null, ...GRPS.slice(0, 3), tree?.bp[String(bpId)]?.[1] ?? null]) if (b1 && !isDeepStrictEqual(b1(g), b2(g))) difs++;
    const fam1 = v.reactFam({ ract, ir, tree, bp: { type_id: bpId } });
    const fam2 = reaccion.familiaReaccion(ract, ir, tree, bpId);
    if (fam1 !== fam2) difs++;
    const tids = [...new Set([...ract.in.map(([t]) => t), ...rpp.keys()])];
    const stockUsed = azar() < 0.2 ? null : preciosAlAzar(tids, 0.6);
    if (stockUsed) for (const [t, q] of stockUsed) stockUsed.set(t, Math.floor(q));
    const prices = preciosAlAzar(tids);
    const runs = entero(1, 400);
    // Se despliega por niveles: primero lo de arriba, luego algo de lo que aparece debajo.
    const openReact = new Set();
    const ent = { ract, ind: IND, tree, reactBonos: b2, runs, stockUsed, prices, reactByProduct: rpp, openReact, bp: { type_id: bpId }, bpId };
    for (let nivel = 0; nivel < 3; nivel++)
      for (const r of reaccion.arbolReaccion(ent) ?? []) if (r.sub && azar() < 0.5) openReact.add(r.key);
    const r1 = v.reactRows(ent);
    const r2 = reaccion.arbolReaccion(ent);
    casos++;
    if ((r2 ?? []).some((r) => r.depth > 0)) desplegados++;
    if (!isDeepStrictEqual(r1, r2)) difs++;
    const h1 = v.reactLeaves(r1, openReact);
    const h2 = reaccion.hojasReaccion(r2, openReact);
    if (!isDeepStrictEqual(h1, h2)) difs++;
    const vols = preciosAlAzar(tids, 0.2);
    if (!isDeepStrictEqual(v.reactShop({ reactRows: r1, reactLeaves: h1, vols }), reaccion.compraReaccion(r2, h2, vols))) difs++;
    const adj = preciosAlAzar(tids);
    const idx = indiceAlAzar();
    if (!isDeepStrictEqual(v.reactCost({ ract, adj, runs, idx, st, reactFam: fam1 }), reaccion.costeReaccion(ract, adj, runs, idx, st, fam2))) difs++;
    const buildChars = azar() < 0.1 ? null : Array.from({ length: entero(0, 4) }, () => {
      const levels = {};
      for (const [sk] of ract.sk ?? []) if (azar() < 0.8) levels[sk] = entero(0, 5);
      if (azar() < 0.8) levels[45746] = entero(0, 5);
      return { levels };
    });
    const reactBon = b2 ? b2(tree?.bp[String(bpId)]?.[1] ?? null) : { time: 1 };
    if (!isDeepStrictEqual(v.duracion({ ract, runs, buildChars, reactBon }), reaccion.duracionReaccion(ract, runs, buildChars, reactBon))) difs++;
  }
  for (let l = 0; l <= 5; l++) if (!Object.is(v.leyenda(l), reaccion.factorReactions(l))) difs++;
  ok(desplegados > 200, `la muestra baja de nivel de verdad: ${desplegados} árboles con sub-reacciones desplegadas`);
  ok(difs === 0, `bonos, familia, árbol, hojas, compra, coste y duración de reacción iguales en ${casos} fórmulas (${difs} diferencias)`);
}
console.log(`\nA) fabCiencia.ts (y el veredicto de fabCuenta.ts) dan lo mismo que ${BASE}:src/industry.tsx`);
{
  const prog = `
    ${constante("const CCS_SURCHARGE", ";")}
    ${constante("const ADV_INDUSTRY_SKILL", ";")}
    ${constante("const SCIENCE_SKILL", ";")}
    ${funcion("taxFor")}
    ${funcion("secBand")}
    ${funcion("inventionProb")}
    function veoInv({ ind, t2bp, adjInv }) { return ${cuerpo("  const veoInv = ", ";\n  const fee = (() => {")}; }
    function fee({ lab, ir, labIdx, veoInv, labSys }) {${cuerpo("  const fee = (() => {", "\n  })();\n  // Tiempo por intento")}}
    function timePerTry({ act, lab, ir, labSys, lvls }) {${cuerpo("  const timePerTry = (() => {", "\n  })();\n  const encSet")}}
    function niveles({ skIds, encSet, lvls }) {
      ${cuerpo("  // Generalizado: 1 encriptación + N ciencias (102 invenciones del catálogo no siguen el 1+2 exacto).\n", "\n  const attemptBase")}
      return { encLvl, sciSum };
    }
    function nivelesPj({ skIds, encSet, c }) {
      const enc = ${cuerpo("                const enc = ", ";\n                const sci")};
      const sci = ${cuerpo("                const sci = ", ";\n                return { c, p: inventionProb")};
      return { encLvl: enc, sciSum: sci };
    }
    function datacores({ act, prices }) {
      ${cuerpo("\n  const attemptBase = ", "\n\n  type DecRow").replace(/^/, "const attemptBase = ")}
      return { attemptBase, missingPrice };
    }
    function decryptores({ decRows, baseProb, encLvl, sciSum, attemptBase, prices, fee, baseRuns }) {
      const costPerRun = (r) => {${cuerpo("  const costPerRun = (r: DecRow): number => {", "\n  };\n  const best")}};
      const best = ${cuerpo("  const best = ", ";\n  /** Cuántas unidades T2")};
      const filas = decRows.map((r) => {
        ${cuerpo("          {decRows.map((r) => {\n", "\n            const isBest")}
        return { p, attempt, runs };
      });
      return { best, filas, costes: decRows.map(costPerRun) };
    }
    function cadena({ want, baseProb, encLvl, sciSum, best, baseRuns, ind, t2bp }) {
      ${cuerpo("      {(() => {\n        const p = inventionProb(baseProb, encLvl, sciSum, best.prob);", "\n        return (\n          <div className=\"bom-cost-row\">\n            <span>\n              {tr(\"Para\")}").replace(/^/, "const p = inventionProb(baseProb, encLvl, sciSum, best.prob);")}
      return { porBpc, bpcs, intentos };
    }
    function faltan({ act, stock, prices, vols }) {
      ${cuerpo("        (() => {\n          let isk = 0;", "\n          return missing.length === 0 ? (").replace(/^/, "let isk = 0;")}
      return { missing, isk, m3 };
    }
    function copyJob({ copyT, act, adj, copies, runsPerCopy, buildChars, st, ir, sysHit, labIdxCopy }) {${cuerpo(
      "  const copyJob = useMemo(() => {",
      "}, [copyT, act, adj, copies, runsPerCopy, buildChars, st, ir, sysHit, labIdxCopy]);",
    )}}
    function veredicto(bi, price) { return ${cuerpo("            const verdict =\n              ", ";\n            return (\n              <tr key={`${r.tid}-${r.depth}-${i}`}")}; }
    return { inventionProb, veoInv, fee, timePerTry, niveles, nivelesPj, datacores, decryptores, cadena, faltan, copyJob, veredicto };
  `;
  const v = compilar(prog);
  const INV = json("invention.json");
  // ⚠️ 4 planos tienen invención sin producto (`out` vacío): en la pantalla, la pestaña «Inventar»
  //   revienta al leer `act.out[0]` — antes y ahora. Visto en la fase 0 y no arreglado (HANDOFF).
  const INV_SIN_OUT = Object.keys(IND).filter((k) => IND[k].i && !(IND[k].i.out ?? []).length);
  ok(INV_SIN_OUT.length === 4, `los planos con invención y sin producto son 4 (${INV_SIN_OUT.length}): si cambia, mirar el SDE`);
  const INVENTABLES = Object.keys(IND).filter((k) => IND[k].i && Array.isArray(IND[k].i.in) && (IND[k].i.out ?? []).length);
  const COPIABLES = Object.keys(IND).filter((k) => IND[k].c && IND[k].m && Array.isArray(IND[k].m.in));
  const RIGS_LAB = RIGS.filter((id) => IR.rigs[id].mat === 0 && (IR.rigs[id].cost || IR.rigs[id].time));
  const fichaLab = () => {
    const f = fichaAlAzar();
    f.rigs = Array.from({ length: entero(0, 3) }, () => (azar() < 0.7 ? uno(RIGS_LAB) : uno(RIGS)));
    if (azar() < 0.4) f.type_id = 35827;
    return f;
  };
  const encSet = new Set(INV.enc);
  const decRows = [{ id: null, n: "-", prob: 1, me: 0, te: 0, runs: 0 }, ...Object.entries(INV.dec).map(([id, d]) => ({ id: Number(id), ...d }))];
  let difs = 0;
  let casos = 0;
  for (let i = 0; i < 2000; i++) {
    const bpId = Number(uno(INVENTABLES));
    const act = IND[String(bpId)].i;
    const [t2bp, baseRuns, baseProb] = act.out[0];
    const lab = azar() < 0.1 ? null : fichaLab();
    const ir = azar() < 0.03 ? null : IR;
    const sec = uno(SEGS);
    const labSys = sec == null ? null : { id: 1, n: "x", s: sec };
    const t2in = IND[String(t2bp)]?.m?.in ?? [];
    const adjInv = preciosAlAzar(t2in.map(([t]) => t), 0.05);
    const veo1 = v.veoInv({ ind: IND, t2bp, adjInv });
    const veo2 = ciencia.veoInvencion(IND, t2bp, adjInv);
    if (!Object.is(veo1, veo2)) difs++;
    const labIdx = azar() < 0.1 ? null : { invention: azar() * 0.15 };
    if (!isDeepStrictEqual(v.fee({ lab, ir, labIdx, veoInv: veo1, labSys }), ciencia.costeInvencion(lab, ir, labIdx, veo2, labSys ? labSys.s : null))) difs++;
    const skIds = (act.sk ?? []).map(([s]) => s);
    const lvls = new Map([...skIds, 3388].filter(() => azar() < 0.9).map((s) => [s, entero(0, 5)]));
    if (!Object.is(v.timePerTry({ act, lab, ir, labSys, lvls }), ciencia.tiempoInvencion(act, lab, ir, labSys ? labSys.s : null, lvls))) difs++;
    const n1 = v.niveles({ skIds, encSet, lvls });
    const n2 = ciencia.nivelesInvencion(skIds, encSet, (s) => lvls.get(s) ?? 0);
    if (!isDeepStrictEqual(n1, n2)) difs++;
    const c = { levels: Object.fromEntries([...lvls].filter(() => azar() < 0.8)) };
    if (!isDeepStrictEqual(v.nivelesPj({ skIds, encSet, c }), ciencia.nivelesInvencion(skIds, encSet, (s) => c.levels[s] ?? 0))) difs++;
    const prices = preciosAlAzar([...act.in.map(([t]) => t), ...Object.keys(INV.dec).map(Number)], 0.15);
    const d1 = v.datacores({ act, prices });
    const d2 = ciencia.costeDatacores(act.in, prices);
    if (!isDeepStrictEqual(d1, d2)) difs++;
    const fee = ciencia.costeInvencion(lab, ir, labIdx, veo2, labSys ? labSys.s : null);
    const viejo = v.decryptores({ decRows, baseProb, encLvl: n2.encLvl, sciSum: n2.sciSum, attemptBase: d2.attemptBase, prices, fee, baseRuns });
    const ctx = { baseProb, baseRuns, encLvl: n2.encLvl, sciSum: n2.sciSum, attemptBase: d2.attemptBase, prices, feeTotal: fee?.total ?? 0 };
    const best2 = ciencia.mejorDecryptor(decRows, ctx);
    if (viejo.best !== best2) difs++;
    if (!isDeepStrictEqual(viejo.filas, decRows.map((r) => ciencia.cuentaDecryptor(r, ctx)))) difs++;
    if (!isDeepStrictEqual(viejo.costes, decRows.map((r) => ciencia.costePorRun(r, ctx)))) difs++;
    const want = entero(1, 5000);
    const ca1 = v.cadena({ want, baseProb, encLvl: n2.encLvl, sciSum: n2.sciSum, best: best2, baseRuns, ind: IND, t2bp });
    const p = ciencia.inventionProb(baseProb, n2.encLvl, n2.sciSum, best2.prob);
    const porRun = t2bp != null ? IND[String(t2bp)]?.m?.out?.[0]?.[1] ?? 1 : 1;
    if (!isDeepStrictEqual(ca1 ?? null, ciencia.cadenaT2(want, p, baseRuns + best2.runs, porRun))) difs++;
    const stock = preciosAlAzar(act.in.map(([t]) => t), 0.5);
    for (const [t, q] of stock) stock.set(t, q % 5);
    const vols = preciosAlAzar(act.in.map(([t]) => t), 0.2);
    if (!isDeepStrictEqual(v.faltan({ act, stock, prices, vols }), ciencia.datacoresQueFaltan(act.in, stock, prices, vols))) difs++;
    casos++;
  }
  // La probabilidad, en una malla de niveles y decryptors.
  for (const base of [0.3, 0.34, 0.26, 0.18]) for (let e = 0; e <= 5; e++) for (let s = 0; s <= 10; s++) for (const d of decRows)
    if (!Object.is(v.inventionProb(base, e, s, d.prob), ciencia.inventionProb(base, e, s, d.prob))) difs++;
  ok(difs === 0, `VEO, tasa, tiempo, niveles, datacores, decryptors, cadena T2 y probabilidad de invención iguales en ${casos} planos (${difs} diferencias)`);

  difs = 0;
  let copias = 0;
  for (let i = 0; i < 3000; i++) {
    const bpId = Number(uno(COPIABLES));
    const act = IND[String(bpId)].m;
    const copyT = IND[String(bpId)].c;
    const st = azar() < 0.1 ? null : fichaLab();
    const ir = azar() < 0.03 ? null : IR;
    const sec = uno(SEGS);
    const sysHit = sec == null ? null : { id: 1, n: "x", s: sec };
    const adj = preciosAlAzar(act.in.map(([t]) => t), 0.05);
    const copies = entero(0, 20);
    const runsPerCopy = entero(0, 50);
    const buildChars = azar() < 0.1 ? null : Array.from({ length: entero(0, 4) }, () => {
      const levels = {};
      for (const sk of [3402, 3388, 3380]) if (azar() < 0.8) levels[sk] = entero(0, 5);
      return { levels };
    });
    const labIdxCopy = azar() < 0.1 ? null : azar() * 0.15;
    const a1 = v.copyJob({ copyT, act, adj, copies, runsPerCopy, buildChars, st, ir, sysHit, labIdxCopy });
    const a2 = ciencia.costeCopia({ copyT, act, adj, copies, runsPerCopy, buildChars, st, ir, sec: sysHit ? sysHit.s : null, labIdxCopy });
    copias++;
    if (!isDeepStrictEqual(a1, a2)) difs++;
  }
  ok(difs === 0, `coste y tiempo de copia iguales en ${copias} copias (${difs} diferencias)`);

  difs = 0;
  for (let i = 0; i < 5000; i++) {
    const bi = azar() < 0.1 ? null : { unit: azar() * 1e5, est: false };
    const price = azar() < 0.1 ? undefined : azar() * 1e5;
    if (!isDeepStrictEqual(v.veredicto(bi, price), cuenta.veredictoNodo(bi, price))) difs++;
  }
  ok(difs === 0, `veredicto 🔧/🛒 igual en 5.000 nodos (${difs} diferencias)`);
}
console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
