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
// ---------- B) lo que dijo el juego · C) que B puede fallar ----------
//
// La batería recibe las cuentas por parámetro (`m`) y devuelve cada caso con su veredicto, sin
// pintar nada: así la misma batería se pasa a las cuentas de verdad (B, todo tiene que pasar) y a
// cada cuenta equivocada (C, su caso TIENE que caer).

/** Una ficha de instalación con lo justo; lo demás, vacío. Sin nombres reales. */
const ficha = (o) => ({
  id: 1, structure_id: null, name: "prueba", system_id: 30000142, type_id: null,
  has_mfg: false, has_lab: false, has_reactor: false, rigs: [], tax: null, tax_by_activity: "",
  services: "", eligible: true, source: "manual", notes: null, ...o,
});
/** Valor exacto con tolerancia 1e-6 Y el entero que enseñó el juego con Math.round (nunca floor). */
const clavado = (v, exacto, juego) => cerca(v, exacto) && Math.round(v) === juego;

// La ficha del caso 1: un Sotiyo (35827) con los rigs 37181 (M-Set de naves básicas, −2,4 % de
// material y −24 % de tiempo) y 43705 (también −2,4/−24, pero NO cubre naves: grupo 25 fuera),
// en un sistema de seguridad −0,29 (se redondea a −0,3: banda nula, ×2,1). Planta de fabricación.
const SOTIYO = 35827;
const TATARA = 35836;
const SEC = -0.29;
const BANTAM = IND["683"].m; // plano de la Bantam: 6.000 s · 24.000 trit / 4.500 pye / 1.875 mex / 375 iso
const [CAT_BANTAM, GRP_BANTAM] = TREE.bp["683"]; // [6, 25]: nave, fragata

function bateria(m) {
  const casos = [];
  const caso = (id, nombre, pasa) => casos.push({ id, nombre, pasa: !!pasa });
  const porTid = (l) => Object.fromEntries(l);

  // 1 · Fabricar, materiales. 0,9 (ME 10) × 0,99 (Sotiyo) × (1 − 2,4 × 2,1 / 100 = 0,9496) = 0,8460936.
  //     24.000 × 0,8460936 = 20.306,2 → 20.307 · 4.500 → 3.807,4 → 3.808 · 1.875 → 1.586,4 → 1.587 · 375 → 317,3 → 318.
  const st1 = ficha({ type_id: SOTIYO, has_mfg: true, rigs: [37181, 43705] });
  const bon1 = m.makeBonosFor(st1, IR, SEC, true)(CAT_BANTAM, GRP_BANTAM);
  const f1 = m.matFactor(10, bon1);
  const q1 = porTid(BANTAM.in.map(([t, b]) => [t, m.matQty(b, 1, f1)]));
  caso("1", "Bantam ME 10 en el Sotiyo: factor 0,8460936 → 20.307 / 3.808 / 1.587 / 318",
    cerca(f1, 0.8460936) && isDeepStrictEqual(q1, { 34: 20307, 35: 3808, 36: 1587, 37: 318 }));

  // 2 · Fabricar, tiempo. Ficha: 0,7 (Sotiyo) × (1 − 24 × 2,1 / 100 = 0,496) = 0,3472.
  //     6.000 × 0,80 (TE 20) × 0,68 (skills MULTIPLICADAS: (1 − 0,04·5) × (1 − 0,03·5) = 0,80 × 0,85)
  //     × 0,3472 = 1.133,2608 s → el juego enseñó 18:53 = 1.133 s.
  const tf2 = m.makeTimeFor(st1, IR, SEC)(CAT_BANTAM, GRP_BANTAM);
  const d2 = BANTAM.t * 1 * (1 - 20 / 100) * m.skillFactor({ levels: { 3380: 5, 3388: 5 } }) * tf2;
  caso("2", "Bantam TE 20, Industry V y Advanced Industry V: 0,3472 y 1.133,2608 s (18:53)",
    cerca(tf2, 0.3472) && clavado(d2, 1133.2608, 1133));

  // 3 · Fabricar, coste. VEO 279.893 (dado como un solo material a 1 ISK: lo que se prueba es la
  //     forma de la tasa). Índice 27.938 / 279.893 (el juego enseñó 9,98 %). Impuesto 1 %.
  //     bruto 27.938 × 0,95 = 26.541,1 · impuesto 1 % del VEO = 2.798,93 · CCS 4 % del VEO = 11.195,72
  //     → 40.535,75 → el juego cobró 40.536.
  const st3 = ficha({ type_id: SOTIYO, has_mfg: true, rigs: [37181, 43705], tax: 1 });
  const c3 = m.costeFabricar({ t: 6000, in: [[34, 279893]], out: [] }, new Map([[34, 1]]), 1, st3,
    { manufacturing: 27938 / 279893 }, m.makeBonosFor(st3, IR, SEC, true)(CAT_BANTAM, GRP_BANTAM));
  caso("3", "coste de fabricar: 26.541,1 + 2.798,93 + 11.195,72 = 40.535,75 (40.536 ISK)",
    c3 && cerca(c3.brutoTotal, 26541.1) && cerca(c3.tax, 2798.93) && cerca(c3.ccs, 11195.72) && clavado(c3.total, 40535.75, 40536));

  // 3b · El VEO usa las cantidades BASE, no las de después del ME y los rigs.
  //      24.000×4 + 4.500×10 + 1.875×50 + 375×100 = 96.000 + 45.000 + 93.750 + 37.500 = 272.250.
  const c3b = m.costeFabricar(BANTAM, new Map([[34, 4], [35, 10], [36, 50], [37, 100]]), 1, st1, { manufacturing: 0.1 }, bon1);
  caso("3b", "el VEO de la Bantam con cantidades base: 272.250", c3b && c3b.veo === 272250);

  // 4 · Reaccionar, cantidad. Carbon Polymers (fórmula 46167) × 100 runs en una Tatara con el rig
  //     46497 (−2,4 % de material de reacción) en banda nula: ×1,1, NO ×2,1 → 1 − 2,64 % = 0,9736.
  //     Entrada de base 5: 5 × 100 × 0,9736 = 486,8 → ceil → 487.
  const CP = IND["46167"].r;
  const GRP_CP = TREE.bp["46167"][1];
  const st4 = ficha({ type_id: TATARA, has_reactor: true, rigs: [46497] });
  const rb4 = m.makeReactBonosFor(st4, IR, SEC, true);
  const arbol = (runs) =>
    porTid((m.arbolReaccion({ ract: CP, ind: IND, tree: TREE, reactBonos: rb4, runs, stockUsed: null, prices: new Map(),
      reactByProduct: reaccion.formulaPorProducto(IND), openReact: new Set(), bpId: 46167 }) ?? []).map((r) => [r.tid, r.need]));
  caso("4", "Carbon Polymers × 100: 5 × 100 × 0,9736 = 486,8 → 487", cerca(rb4(GRP_CP).mat, 0.9736) && arbol(100)[4247] === 487);
  // 4b · El caso 4 no distingue ceil de round (486,8 → 487 con los dos). Este sí:
  //      la entrada de base 100 × 1 run: 100 × 0,9736 = 97,36 → ceil 98 (round daría 97).
  caso("4b", "Carbon Polymers × 1, entrada de base 100: 97,36 → 98 (ceil, no round)", arbol(1)[16633] === 98);

  // 5 · Reaccionar, tiempo. 10.800 s × 100 × 0,80 (Reactions V) × 0,736 (rig: 1 − 24 × 1,1 / 100)
  //     × 0,75 (Tatara) = 476.928 s = 5 d 12:28:48.
  const d5 = m.duracionReaccion(CP, 100, [{ levels: { 45746: 5 } }], rb4(GRP_CP));
  caso("5", "Carbon Polymers × 100 en la Tatara: 476.928 s (5 d 12:28:48)", clavado(d5.s, 476928, 476928) && d5.lvl === 5);

  // 6 · Reaccionar, coste. ⚠️ ENTRADAS RECONSTRUIDAS (no leídas del juego): VEO 8.066.700, bruto
  //     650.156, centro 1 %. Lo leído del juego es el total, 1.053.491, y el impuesto, 80.667.
  //     650.156 + 80.667 (1 % del VEO) + 322.668 (4 % del VEO) = 1.053.491. Sin bonos de coste.
  const c6 = m.costeReaccion({ t: 1, in: [[1, 8066700]], out: [] }, new Map([[1, 1]]), 1,
    { reaction: 650156 / 8066700 }, ficha({ has_reactor: true, tax: 1 }), null);
  caso("6", "coste de reaccionar (VEO y bruto reconstruidos): 80.667 de centro, 1.053.491 ISK",
    c6 && clavado(c6.tax, 80667, 80667) && clavado(c6.total, 1053491, 1053491));

  // 7 · Inventar, Hammerhead I → II. VEO 263.050 → capa del 2 % = 5.261. Lab: Sotiyo con el rig
  //     37182 (−12 % de coste y −24 % de tiempo de laboratorio) en banda nula (×2,1 → 0,748 y 0,496),
  //     estructura 0,95, impuesto de INVENCIÓN 1 % (el general a 0).
  //     ⚠️ ÍNDICE RECONSTRUIDO DEL TOTAL, NO LEÍDO DEL JUEGO: fija la forma de la fórmula, no el índice.
  //     739 = 5.261 × índice × 0,748 × 0,95 + 5.261 × (1 % + 4 %) → índice = 475,95 / 3.738,4666 ≈ 12,7311 %.
  const lab7 = ficha({ type_id: SOTIYO, has_lab: true, rigs: [37182], tax: 0, tax_by_activity: '{"invention":1}' });
  const idx7 = (739 - 5261 * 0.05) / (5261 * 0.748 * 0.95);
  const c7 = m.costeInvencion(lab7, IR, { invention: idx7 }, 263050, SEC);
  caso("7", "tasa de invención HH I → II (índice reconstruido del total, no leído del juego): CTB 5.261, 739 ISK",
    c7 && cerca(c7.ctb, 5261) && cerca(c7.taxes, 263.05) && clavado(c7.total, 739, 739));
  //     Tiempo: 15.900 × 0,85 (Advanced Industry V) × 0,496 × 0,70 = 4.692,408 s = 1:18:12.
  const t7 = m.tiempoInvencion(IND["2184"].i, lab7, IR, SEC, new Map([[3388, 5]]));
  caso("7t", "tiempo por intento HH I → II: 4.692,408 s (1:18:12)", clavado(t7, 4692.408, 4692));
  //     Probabilidad: 0,34 × (1 + 4/40 + 6/30) = 0,442. ⚠️ Los niveles 4 (encriptación) y 6 (suma de
  //     ciencias) son una RECONSTRUCCIÓN: son los que cuadran con el 44,2 % que enseñó el juego.
  const p7 = m.inventionProb(IND["2184"].i.out[0][2], 4, 6, 1);
  caso("7p", "probabilidad HH I → II (skills 4/6 reconstruidas): 44,2 %", cerca(p7, 0.442) && Math.round(p7 * 1000) === 442);

  // 8 · Copiar, coste. Apostle, 1 copia × 1 run. VEO 2.853.005.600 (dado como un solo material a
  //     1 ISK) → CTB 57.060.112 → × índice 7.994.500 / 57.060.112 (el juego enseñó 14,0107 %)
  //     = 7.994.500 → × 0,748 (rig 37182 en nula) × 0,95 (Sotiyo) = 5.680.891,7 → TRUNCA: 5.680.891
  //     + CCS 4 % del CTB 2.282.404,48 + centro 0 % = 7.963.295,48 → el juego cobró 7.963.295.
  const st8 = ficha({ type_id: SOTIYO, has_lab: true, rigs: [37182], tax: 0 });
  const c8 = m.costeCopia({ copyT: IND["41582"].c, act: { t: 0, in: [[1, 2853005600]], out: [] }, adj: new Map([[1, 1]]),
    copies: 1, runsPerCopy: 1, buildChars: null, st: st8, ir: IR, sec: SEC, labIdxCopy: 7994500 / 57060112 });
  caso("8", "copia del Apostle 1 × 1: bruto 5.680.891 truncado, 7.963.295 ISK",
    c8 && cerca(c8.ctb, 57060112) && c8.bruto === 5680891 && clavado(c8.total, 7963295.48, 7963295));

  // 9 · Copiar, tiempo. Antimatter Charge L (plano 1153): 720 s por run con licencia × 0,75
  //     (Science V) × 0,85 (Advanced Industry V) = 459 s con 1 × 1, y 45.900 s con 10 × 10 (escala
  //     con las RUNS TOTALES). SIN FICHA (st nulo): es lo único que cuadra con lo apuntado.
  //     ⚠️ Sin contrastar con el juego: el tiempo de copia CON rigs y estructura.
  const copia9 = (copies, runsPerCopy) => m.costeCopia({ copyT: IND["1153"].c, act: IND["1153"].m, adj: new Map(),
    copies, runsPerCopy, buildChars: [{ levels: { 3402: 5, 3388: 5 } }], st: null, ir: IR, sec: null, labIdxCopy: null });
  caso("9", "copia de Antimatter Charge L sin ficha: 459 s (1 × 1) y 45.900 s (10 × 10)",
    clavado(copia9(1, 1)?.time, 459, 459) && clavado(copia9(10, 10)?.time, 45900, 45900));

  // La banda de seguridad, con lo que hace hoy (seguridad redondeada a un decimal).
  caso("sec", "secBand: −0,29 → nula · 0,45 → alta (se redondea a 0,5)", m.secBand(-0.29) === "null" && m.secBand(0.45) === "hi");

  // Valores por defecto — COMPORTAMIENTO DE HOY, no una decisión: se prueban para que un cambio se vea.
  //  · Sin sistema cargado (sec nulo), banda alta: el rig 37181 da −2,4 × 1 → 0,9 × 0,99 × 0,976 = 0,869616.
  caso("hoy1", "comportamiento de hoy: sin sistema cargado, banda alta (0,869616)",
    cerca(m.matFactor(10, m.makeBonosFor(st1, IR, null, true)(CAT_BANTAM, GRP_BANTAM)), 0.869616));
  //  · Sin bp_tree (grupo nulo), la reacción aplica TODOS los rigs de reacción: con 46497 y 46495
  //    (este no cubre los polímeros) 0,9736² = 0,94789696; con el grupo, solo el que cubre: 0,9736.
  //    Fabricar, al revés: sin categoría ni grupo, ningún rig → 0,9 × 0,99 = 0,891.
  const rbHoy = m.makeReactBonosFor(ficha({ type_id: TATARA, has_reactor: true, rigs: [46497, 46495] }), IR, SEC, true);
  caso("hoy2", "comportamiento de hoy: sin bp_tree, reacción con todos sus rigs (0,94789696) y fabricar con ninguno (0,891)",
    cerca(rbHoy(null).mat, 0.94789696) && cerca(rbHoy(GRP_CP).mat, 0.9736) &&
    cerca(m.matFactor(10, m.makeBonosFor(st1, IR, SEC, true)(null, null)), 0.891));
  //  · La copia sin personajes cargados va con nivel 0: los 720 s enteros.
  const sinPj = m.costeCopia({ copyT: IND["1153"].c, act: IND["1153"].m, adj: new Map(), copies: 1, runsPerCopy: 1,
    buildChars: null, st: null, ir: IR, sec: null, labIdxCopy: null });
  caso("hoy3", "comportamiento de hoy: la copia sin personajes cargados, nivel 0 (720 s)", sinPj && clavado(sinPj.time, 720, 720));
  return casos;
}

const BUENAS = {
  secBand: cuenta.secBand, makeBonosFor: cuenta.makeBonosFor, matFactor: cuenta.matFactor, matQty: cuenta.matQty,
  makeTimeFor: cuenta.makeTimeFor, skillFactor: cuenta.skillFactor, costeFabricar: cuenta.costeFabricar,
  makeReactBonosFor: reaccion.makeReactBonosFor, arbolReaccion: reaccion.arbolReaccion,
  duracionReaccion: reaccion.duracionReaccion, costeReaccion: reaccion.costeReaccion,
  costeInvencion: ciencia.costeInvencion, tiempoInvencion: ciencia.tiempoInvencion,
  inventionProb: ciencia.inventionProb, costeCopia: ciencia.costeCopia,
};

console.log("\nB) los casos del juego, con los números escritos a mano");
for (const c of bateria(BUENAS)) ok(c.pasa, `[${c.id}] ${c.nombre}`);

/** Envuelve una fábrica de bonos de fabricar y retoca cada rig. */
const retocarRigs = (fn) => (...a) => {
  const f = cuenta.makeBonosFor(...a);
  return f && ((c, g) => { const b = f(c, g); return { ...b, rigs: b.rigs.map(fn) }; });
};
// Los rigs de reacción con el multiplicador de FABRICAR (×2,1 en nula) en vez del suyo (×1,1).
const IR_21 = { ...IR, rigs: Object.fromEntries(Object.entries(IR.rigs).map(([k, r]) => [k, r.react ? { ...r, sec: { ...r.sec, null: 2.1 } } : r])) };

const EQUIVOCADAS = [
  ["1", "aplicar también el 43705, que no cubre naves (19.283 de tritanio)", { makeBonosFor: retocarRigs((r) => ({ ...r, state: "on", eff: r.eff })) }],
  ["1", "el −5,0 % que enseña el juego en vez de −2,4 × 2,1 (20.315 de tritanio)",
    { makeBonosFor: retocarRigs((r) => (r.state === "on" ? { ...r, eff: -5.0 } : r)) }],
  ["2", "sumar las skills en vez de multiplicarlas (0,65 → 1.083 s)",
    { skillFactor: (c) => 1 - 0.04 * (c.levels[3380] ?? 0) - 0.03 * (c.levels[3388] ?? 0) }],
  ["3", "la bonificación de estructura también sobre impuesto y recargo (39.836)",
    { costeFabricar: (act, adj, runs, st, idx, bonos) => {
      const r = cuenta.costeFabricar(act, adj, runs, st, idx, bonos);
      return r?.total == null ? r : { ...r, total: (r.bruto + r.tax + r.ccs) * (bonos?.strCost ?? 1) };
    } }],
  ["3b", "el VEO con las cantidades de después del ME (230.458)",
    { costeFabricar: (act, adj, runs, st, idx, bonos) => {
      const r = cuenta.costeFabricar(act, adj, runs, st, idx, bonos);
      const f = cuenta.matFactor(10, bonos);
      return r && { ...r, veo: act.in.reduce((a, [t, b]) => a + cuenta.matQty(b, runs, f) * (adj.get(t) ?? 0), 0) };
    } }],
  ["4", "el multiplicador de fabricar (×2,1) en los rigs de reacción (475)",
    { makeReactBonosFor: (st, ir, sec, es) => reaccion.makeReactBonosFor(st, ir && IR_21, sec, es) }],
  ["4b", "redondear en vez de ceil (97)",
    { arbolReaccion: (a) => (reaccion.arbolReaccion(a) ?? []).map((r) =>
      r.depth === 0 ? { ...r, need: Math.round(r.base * a.runs * a.reactBonos(TREE.bp[String(a.bpId)]?.[1] ?? null).mat) } : r) }],
  ["6", "el impuesto de reacción sobre el bruto (6.502 de centro)",
    { costeReaccion: (...a) => {
      const r = reaccion.costeReaccion(...a);
      if (r?.total == null) return r;
      const tax = r.bruto * ((r.taxPct ?? 0) / 100);
      return { ...r, tax, total: r.bruto + tax + r.ccs };
    } }],
  ["7", "los impuestos de invención sobre el VEO en vez de sobre la capa del 2 %",
    { costeInvencion: (...a) => {
      const r = ciencia.costeInvencion(...a);
      return r && { ...r, taxes: r.taxes / 0.02, total: r.total - r.taxes + r.taxes / 0.02 };
    } }],
  ["8", "redondear el bruto de la copia en vez de truncarlo (7.963.296)",
    { costeCopia: (a) => {
      const r = ciencia.costeCopia(a);
      if (r?.total == null) return r;
      const sd = a.st?.type_id != null ? a.ir?.structures[String(a.st.type_id)] : null;
      const band = a.sec != null ? cuenta.secBand(a.sec) : "hi";
      const bruto = Math.round(r.ctb * r.index * ciencia.factorRigsLab(a.st?.rigs ?? [], a.ir, band, "cost") * (sd?.cost ?? 1));
      return { ...r, bruto, total: bruto + r.tax + r.ccs };
    } }],
  ["9", "el tiempo de copia escalado solo con las copias (4.590 s)",
    { costeCopia: (a) => {
      const r = ciencia.costeCopia(a);
      return r && { ...r, time: r.time / Math.max(1, a.runsPerCopy) };
    } }],
  ["sec", "la banda con la seguridad sin redondear (0,45 → baja)",
    { secBand: (s) => (s >= 0.5 ? "hi" : s >= 0.1 ? "low" : "null") }],
];

console.log("\nC) cada cuenta equivocada tumba su caso");
for (const [id, nombre, cambio] of EQUIVOCADAS) {
  const caidos = bateria({ ...BUENAS, ...cambio }).filter((c) => !c.pasa).map((c) => c.id);
  ok(caidos.includes(id), `${nombre}: cae [${id}]${caidos.length ? ` (caen ${caidos.join(", ")})` : " — ¡NO CAE NADA!"}`);
}

// Y la parte A también tiene que poder fallar: el mismo método (texto viejo ejecutado contra el
// módulo, igualdad bit a bit) sobre una copia del texto viejo con un cambio pequeño TIENE que ver
// diferencias. Dos cambios: `ceil` → `round` en la cantidad, y el coste de fabricar con el impuesto
// GENERAL (lo que haría juntar `costeFabricar` con `costeUnidadFabricar`).
{
  const qtyRound = compilar(`${funcion("matQty").replace("Math.ceil(", "Math.round(")} return matQty;`);
  let d1 = 0;
  for (let i = 0; i < 2000; i++) {
    const b = entero(1, 5000), r = entero(1, 50), f = 0.8 + azar() * 0.2;
    if (!Object.is(qtyRound(b, r, f), cuenta.matQty(b, r, f))) d1++;
  }
  ok(d1 > 0, `A ve el cambio de ceil a round en la cantidad (${d1} diferencias de 2.000)`);
  const textoCost = cuerpo("const cost = useMemo(() => {", "}, [act, adj, runs, idx, bonos, st, st?.has_mfg]);");
  if (!textoCost.includes('taxFor(st, "mfg")')) throw new Error("el texto viejo de cost ya no tiene taxFor(st, \"mfg\")");
  const costGeneral = compilar(`${constante("const CCS_SURCHARGE", ";")} ${funcion("taxFor")}
    return function ({ act, adj, runs, idx, bonos, st }) {${textoCost.replace('taxFor(st, "mfg")', "st.tax")}};`);
  let d2 = 0;
  for (let i = 0; i < 2000; i++) {
    const act = IND[uno(PLANOS_M)].m;
    const st = fichaAlAzar();
    const adj = preciosAlAzar(act.in.map(([t]) => t));
    const idx = indiceAlAzar();
    const bonos = cuenta.makeBonosFor(st, IR, uno(SEGS), true)?.(uno(CATS), uno(GRPS)) ?? null;
    if (!isDeepStrictEqual(costGeneral({ act, adj, runs: 1, idx, bonos, st }), cuenta.costeFabricar(act, adj, 1, st, idx, bonos))) d2++;
  }
  ok(d2 > 0, `A ve el coste de fabricar con el impuesto general en vez del de fabricación (${d2} diferencias de 2.000)`);
}
console.log(`\n${fallos === 0 ? "✓" : "✗"} ${n - fallos}/${n} comprobaciones`);
process.exit(fallos === 0 ? 0 : 1);
