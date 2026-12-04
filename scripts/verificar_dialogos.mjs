/**
 * Ningún diálogo del navegador en `src/`: ni `confirm(`, ni `alert(`, ni `prompt(` (con o sin
 * `window.`). En la app (Tauri) no se enseñan: `window.confirm` no preguntaba y el código seguía como
 * si hubieran dicho que sí, así que la papelera de un pedido lo borraba sin más (visto el 04-12, y
 * así estaba en la versión publicada). Para borrar, `BorrarEnDosPasos` (src/borrarDosPasos.tsx).
 *
 *   node scripts/verificar_dialogos.mjs
 *
 * No cuentan: una función PROPIA que se llama así (`async function confirm()` de los controles de
 * pegado), un método de otro objeto (`x.confirm(`) y lo comentado.
 *
 * PENDIENTES: los nueve `alert(` que quedan (avisos de sincronización y de las fichas de Industria)
 * no son de borrar y no eran de la fase 4a; con toda probabilidad tampoco se ven. Van en una lista
 * EXACTA, línea a línea: un diálogo nuevo cae, y una entrada que ya no está también (al quitar uno,
 * se quita de la lista en el mismo commit). Ver docs/HANDOFF.md, «Fabricación: visto y no tocado».
 *
 * Se comprueba a sí misma con un fuente de prueba que TIENE que dar MAL en los sitios puestos.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, relative } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(RAIZ, "src");

/** fichero (desde src/) → líneas exactas (sin sangría) que aún llevan un alert pendiente. */
const PENDIENTES = new Map([
  [
    "App.tsx",
    [
      "alert(`Sincronización completada. ${n} killmails nuevos.`);",
      "alert(`Histórico sincronizado. ${n} killmails nuevos.`);",
      "alert(`Reprocesados ${n} killmails (daño, final blow, nave víctima).`);",
      "alert(`Minería sincronizada. ${n} entradas guardadas/actualizadas.`);",
      "alert(`Wallet sincronizada. ${n} movimientos nuevos.`);",
    ],
  ],
  [
    "industry.tsx",
    [
      'alert(`${tr("No se pudo guardar la ficha")}:\\n\\n${e}`);',
      'alert(`${tr("No se pudo borrar la ficha")}:\\n\\n${e}`);',
      'if (n === 0) alert(tr("No hay estructuras nuevas que traer: ya están todas en tu registro."));',
      'alert(`${tr("No se pudo traer de ESI")}:\\n\\n${e}`);',
    ],
  ],
]);

/** Quita los comentarios conservando los saltos de línea (para que los números de línea valgan).
 *  Basta para este código: no mira cadenas, así que un «//» dentro de una URL corta la línea, y
 *  eso solo puede hacer que se vea MENOS, nunca que salte de más. */
function sinComentarios(s) {
  return s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " ")).replace(/(^|[^:])\/\/.*$/gm, "$1");
}

/** Llamada a un diálogo del navegador: sin nada delante que la haga método de otro objeto
 *  (`.`, letra, `$`) salvo `window.`, y que no sea la declaración de una función propia. */
const LLAMADA = /(?<![\w$.])(?:window\.)?(confirm|alert|prompt)\s*\(/g;
const DECLARA = /(?:function\s+|async\s+)(confirm|alert|prompt)\s*\($/;

function revisar(texto) {
  const out = [];
  const lineas = sinComentarios(texto).split("\n");
  const crudas = texto.split("\n");
  lineas.forEach((l, i) => {
    for (const m of l.matchAll(LLAMADA)) {
      const antes = l.slice(0, m.index + m[0].length);
      if (DECLARA.test(antes)) continue;
      out.push({ linea: i + 1, que: m[1], texto: crudas[i].trim() });
    }
  });
  return out;
}

function ficheros(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...ficheros(p));
    else if (/\.(ts|tsx|js|jsx|mjs)$/.test(n)) out.push(p);
  }
  return out;
}

let cuenta = 0;
let fallos = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};

// ---- 1. El comprobador puede fallar.
{
  const prueba = [
    "if (!window.confirm(x)) return;", // 1: sí
    "const ok = confirm('¿seguro?');", // 2: sí
    "alert(`hola`);", // 3: sí
    "const v = prompt ('nombre');", // 4: sí
    "async function confirm() {", // 5: no (función propia)
    "  await props.confirm(a);", // 6: no (método de otro objeto)
    "// window.alert(x) comentado", // 7: no
    "/* confirm(x) */ const a = 1;", // 8: no
    "function alert(m) { return m; }", // 9: no (función propia)
    "x && window.prompt(y);", // 10: sí
  ].join("\n");
  const r = revisar(prueba).map((x) => `${x.linea}:${x.que}`).join(",");
  ok(r === "1:confirm,2:confirm,3:alert,4:prompt,10:prompt", `marca MAL los cinco diálogos puestos a propósito y nada más (salieron: ${r || "ninguno"})`);
}

// ---- 2. src/ de verdad.
const vistas = new Map(); // fichero → líneas pendientes encontradas
const malos = [];
for (const p of ficheros(SRC)) {
  const rel = relative(SRC, p).replace(/\\/g, "/");
  for (const h of revisar(readFileSync(p, "utf8"))) {
    const pend = PENDIENTES.get(rel) ?? [];
    if (h.que === "alert" && pend.includes(h.texto)) {
      if (!vistas.has(rel)) vistas.set(rel, []);
      vistas.get(rel).push(h.texto);
    } else malos.push(`${rel}:${h.linea} ${h.texto}`);
  }
}
for (const m of malos) console.log("    ·", m);
ok(malos.length === 0, `ningún confirm / alert / prompt del navegador fuera de los pendientes (${malos.length} encontrados)`);
const podridas = [];
for (const [f, l] of PENDIENTES)
  for (const t of l) {
    const n = (vistas.get(f) ?? []).filter((x) => x === t).length;
    if (n !== 1) podridas.push(`${f}: «${t}» sale ${n} veces`);
  }
for (const m of podridas) console.log("    ·", m);
const total = [...PENDIENTES.values()].reduce((s, l) => s + l.length, 0);
ok(podridas.length === 0, `los ${total} alert pendientes siguen cada uno UNA vez en su fichero (si quitas uno, quítalo de la lista)`);

console.log(fallos === 0 ? `\n${cuenta}/${cuenta} bien` : `\n${fallos} de ${cuenta} MAL`);
process.exit(fallos === 0 ? 0 : 1);
