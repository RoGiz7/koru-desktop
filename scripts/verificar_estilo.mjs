/**
 * Comprueba la regla 5 de docs/ESTILO.md en `src/App.css`: ESQUINAS RECTAS. Falla si encuentra un
 * `border-radius` (o una de sus formas largas) distinto de 0 fuera de la lista blanca de abajo.
 *
 *   node scripts/verificar_estilo.mjs
 *
 * Solo lee. NO mira `src/overlay.css` ni `src/minimapa.css`: son las hojas de las ventanas que
 * flotan sobre el juego y van en su propia tanda (ver docs/HANDOFF.md).
 *
 * La lista blanca va AQUÍ, con el motivo de cada entrada: lo que es redondo por naturaleza. Para
 * añadir una, que tenga motivo; en la duda, recto. Y falla también si una entrada de la lista ya no
 * aparece en App.css: una lista que se pudre deja pasar lo que no debe.
 *
 * Se comprueba a sí misma: una hoja de prueba con una esquina redonda puesta a propósito TIENE que
 * dar MAL. Un comprobador que no puede fallar no comprueba.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");

/** selector exacto (como está en App.css, espacios normalizados) → motivo */
const BLANCA = new Map([
  // Retratos de personaje y logos, que en EVE van en círculo.
  [".nota-piloto img", "retrato"],
  [".run-crew img", "retrato"],
  [".lp-portrait", "retrato"],
  [".navg-bw", "retrato (el del grupo Personaje del menú)"],
  ['.mfb-btn .mfb-icon img[src*="/characters/"]', "retrato en el botón del mapa"],
  [".pj-chip", "contenedor del retrato; su borde es el anillo de selección"],
  [".pj-portrait", "retrato"],
  [".pjl-retrato img", "retrato"],
  [".camp-militia img", "logo de facción"],
  [".camp-mine", "retrato"],
  [".soc-avatar", "retrato"],
  [".flt-cara", "retrato"],
  [".pb-cara", "retrato"],
  [".fp-retrato", "retrato"],
  [".fp-inicial", "ocupa el sitio del retrato cuando no lo hay"],
  [".plan-cara", "retrato"],
  [".cz-retrato", "retrato"],
  [".cz-sinretrato", "ocupa el sitio del retrato cuando no lo hay"],
  [".ped-retrato", "retrato"],
  // Montados sobre un retrato circular: forman una sola pieza con él.
  [".pj-ship", "va montado sobre el retrato circular"],
  [".pj-warn", "va montado sobre el retrato circular"],
  // Puntos de estado y de leyenda: un punto, no una etiqueta.
  [".md-key-dot", "punto de leyenda"],
  [".pip", "punto de nivel"],
  [".dia-dot", "punto de la línea de tiempo"],
  [".nw-legend .dot", "punto de leyenda"],
  [".sb-dot", "punto de estado"],
  [".pjl-punto", "punto de estado (conectado)"],
  [".cazador-row.viva::before", "punto de estado (vivo)"],
  [".map-scale-dot", "punto de leyenda"],
  [".intel-pilot .ip-dot", "punto de estado"],
  [".flt-punto", "punto de estado (grabando)"],
  // Formas dibujadas.
  [".fitw-wheel", "la rueda de fitting"],
  [".fitw-ring", "la rueda de fitting"],
  [".fitw-ring::after", "la rueda de fitting"],
  [".spinner", "anillo que gira"],
  // El tirador de la barra de desplazamiento.
  ["::-webkit-scrollbar-thumb", "tirador de la barra de desplazamiento"],
]);

const PROP = /(^|[\s{;])(border(?:-(?:top|bottom)-(?:left|right))?-radius)\s*:\s*([^;{}]*)/g;

/** Devuelve { malas: [{linea, selector, valor}], vistas: Set(selector) } de una hoja. */
function revisar(css) {
  // Sin comentarios, conservando las posiciones (para dar la línea).
  const sin = css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
  const cuerpos = [];
  const pila = [];
  let ini = 0;
  for (let i = 0; i < sin.length; i++) {
    const c = sin[i];
    if (c === "{") { pila.push([sin.slice(ini, i).split(/\s+/).filter(Boolean).join(" "), i + 1]); ini = i + 1; }
    else if (c === "}") { const p = pila.pop(); if (p && !p[0].startsWith("@")) cuerpos.push([p[1], i, p[0]]); ini = i + 1; }
    else if (c === ";") ini = i + 1;
  }
  const selectorEn = (pos) => {
    let mejor = null;
    for (const [a, b, sel] of cuerpos) if (a <= pos && pos <= b && (!mejor || a > mejor[0])) mejor = [a, b, sel];
    return mejor ? mejor[2] : "?";
  };
  const malas = [];
  const vistas = new Set();
  for (const m of sin.matchAll(PROP)) {
    const pos = m.index + m[1].length;
    const valor = m[3].trim();
    const sel = selectorEn(pos);
    // 0, 0px, 0 0 0 0… es recto.
    const esCero = valor.split(/\s+/).every((v) => /^0(px|rem|em|%)?$/.test(v));
    if (BLANCA.has(sel)) { vistas.add(sel); continue; }
    if (esCero) continue;
    malas.push({ linea: sin.slice(0, pos).split("\n").length, selector: sel, valor });
  }
  return { malas, vistas };
}

let fallos = 0;
let cuenta = 0;
const ok = (c, m) => { cuenta++; if (!c) { fallos++; console.log("  ✗", m); } else console.log("  ✓", m); };

console.log("La prueba del propio comprobador");
{
  const prueba = `
    .tarjeta { padding: 1rem; border-radius: 8px; }
    .chip { border-top-left-radius: 4px; }
    .recto { border-radius: 0; }
    /* .comentada { border-radius: 9px; } */
    .pj-portrait { border-radius: 50%; }
    @media (max-width: 900px) { .otra { border-radius: 2px } }`;
  const r = revisar(prueba);
  const sels = r.malas.map((x) => x.selector).sort().join(",");
  ok(sels === ".chip,.otra,.tarjeta", `marca MAL las tres esquinas redondas puestas a propósito (salieron: ${sels || "ninguna"})`);
  ok(!r.malas.some((x) => x.selector === ".recto"), "un border-radius: 0 no cuenta");
  ok(!r.malas.some((x) => x.selector === ".comentada"), "lo comentado no cuenta");
  ok(r.vistas.has(".pj-portrait"), "una entrada de la lista blanca pasa");
}

console.log("src/App.css");
{
  const css = readFileSync(join(RAIZ, "src", "App.css"), "utf8");
  const { malas, vistas } = revisar(css);
  for (const x of malas) console.log(`     línea ${x.linea}: ${x.selector} → border-radius ${x.valor}`);
  ok(malas.length === 0, `ninguna esquina redonda fuera de la lista blanca (${malas.length} encontradas)`);
  const podridas = [...BLANCA.keys()].filter((s) => !vistas.has(s));
  for (const s of podridas) console.log(`     en la lista y ya no en App.css: ${s}`);
  ok(podridas.length === 0, `las ${BLANCA.size} entradas de la lista blanca siguen en App.css`);
}

console.log(fallos === 0 ? `\n${cuenta}/${cuenta} bien` : `\n${fallos} de ${cuenta} MAL`);
process.exit(fallos === 0 ? 0 : 1);
