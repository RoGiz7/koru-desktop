/**
 * Comprueba la PALABRA de la pastilla de «Intel en vivo» y su línea de salud (`saludVigilante`),
 * también cuando el camino del plan no le llega al vigilante.
 *
 * Solo lee. Carga `src/saludIntel.ts` TAL CUAL.
 *
 *   node scripts/verificar_salud_intel.mjs
 *
 * Se lanza SIEMPRE que se toque `saludIntel.ts`. La regla que vigila: la palabra tiene que ser
 * cierta ELLA SOLA, y lo que ya decía la pastilla antes del plan gana al camino.
 * Entró al repo el 26-11 con sus 8 comprobaciones (venía de un temporal de sesión).
 */
import { saludVigilante, causaSinOrigenes, origenesPastilla, origenesIntel, pilotosQueCuentan } from "../src/saludIntel.ts";
import { SCOPE_UBICACION } from "../src/posiciones.ts";
import { esFaltaPermiso } from "../src/errores.ts";
let fallos = 0;
let cuenta = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};
const sano = { collecting: true, idle_reason: null, last_error: null, lines: 40, files: 2, last_tick_ms: Date.now(), graph_systems: 5000 };
const err = "los tramos del plan están envenenados";

const a = saludVigilante(sano, null);
ok(a[0] === "ok" && a[3] === "Activo", "sano y camino al día: «Activo»");

const b = saludVigilante(sano, err);
ok(b[0] === "warn" && b[3] === "Camino: fallo", "camino sin llegar: la palabra lo dice, no «Activo»");
ok(b[2] === err, "el porqué va en el tooltip");
ok(b[3] !== "Sin logs" && b[3] !== "No avisa", "ni «Sin logs» ni «No avisa»: los dos serían falsos");

const c = saludVigilante({ ...sano, files: 0 }, err);
ok(c[3] === "Sin logs", "sin logs gana: es cierto y ya incluye al camino");
const d = saludVigilante({ ...sano, graph_systems: 0 }, err);
ok(d[0] === "bad" && d[3] === "No avisa", "sin grafo gana: no avisa nada, tampoco el camino");
const e = saludVigilante({ ...sano, last_tick_ms: Date.now() - 60000 }, err);
ok(e[3] === "No avisa", "hilo mudo gana");
ok(saludVigilante(sano)[3] === "Activo", "sin segundo argumento, como antes");
const pastilla = cuenta;

// Posiciones sin confirmar (src/posiciones.ts). Pilotos de mentira.
console.log("Posiciones — la palabra y su sitio en el orden");
const hace3 = Date.now() - 3 * 60000;
const vieja = { sin: [{ id: 1, name: "Piloto 1", clase: "vieja", desdeMs: hace3, motivo: "sin_respuesta_posicion" }], causa: null, planSuena: false };
const sinPos = { sin: [{ id: 2, name: "Piloto 2", clase: "sin_posicion", desdeMs: hace3, motivo: null }], causa: null, planSuena: false };
const pv = saludVigilante(sano, null, vieja);
ok(pv[0] === "warn" && pv[3] === "Posición: fallo", "posición vieja: ámbar y «Posición: fallo» (el aviso sí suena)");
ok(pv[1].includes("1 piloto,") && pv[1].includes("3 min"), "la línea dice cuántos pilotos y desde hace cuánto");
ok(pv[2].includes("Piloto 1") && pv[2].includes("última posición conocida") && pv[2].includes("se miden desde su última posición conocida"),
  "el tooltip dice quién, por qué y que los saltos se miden desde la última posición conocida");
const ps = saludVigilante(sano, null, sinPos);
ok(ps[3] === "Posición: fallo" && ps[2].includes("sin posición") && ps[2].includes("no cuenta para medir"),
  "sin posición: la misma palabra, y el tooltip dice que no cuenta para medir hasta que se sepa");
ok(saludVigilante({ ...sano, files: 0 }, null, vieja)[3] === "Sin logs", "«sin logs» gana a la posición (va antes en el orden)");
ok(saludVigilante(sano, err, vieja)[3] === "Posición: fallo", "la posición gana al camino del plan");
ok(saludVigilante({ ...sano, graph_systems: 0 }, null, vieja)[3] === "No avisa", "los rojos de hoy ganan a la posición");
ok(saludVigilante(sano, null, null)[3] === "Activo" && saludVigilante(sano, null, { sin: [], causa: null, planSuena: false })[3] === "Activo",
  "vuelta a la normalidad: sin nadie sin confirmar, «Activo» otra vez");
const posiciones = cuenta - pastilla;

// ★ SIN ORÍGENES (brief, decisiones del 29-11): la causa VERDADERA, y su sitio en el orden.
console.log("Sin orígenes — ¿desde dónde mide? (causaSinOrigenes, origenesPastilla)");
const pil = (id, extra = {}) => ({ id, scopes: [SCOPE_UBICACION], online: true, apagado: false, ...extra });
const sinDe = (id, clase = "sin_posicion") => ({ id, name: `Piloto ${id}`, clase, desdeMs: hace3, motivo: null });
// La causa, fila a fila.
ok(causaSinOrigenes(true, [pil(1, { online: false })], []) === null, "con orígenes: no hay causa que buscar");
ok(causaSinOrigenes(false, [pil(1, { online: false }), pil(2, { online: false })], []) === "nadie_conectado", "todos desconectados con certeza: «nadie conectado»");
ok(causaSinOrigenes(false, [pil(1, { online: false }), pil(2, { online: null })], [sinDe(2)]) === "posiciones", "alguno sin confirmar: el fallo de posiciones");
ok(causaSinOrigenes(false, [pil(1, { scopes: [] }), pil(2, { scopes: [] })], []) === "sin_permiso", "nadie con permiso de posición: «sin permiso»");
ok(causaSinOrigenes(false, [], []) === "sin_permiso", "sin ningún personaje: tampoco hay permiso de nadie");
ok(causaSinOrigenes(false, [pil(1, { apagado: true }), pil(2, { apagado: true })], [sinDe(1)]) === "apagados", "todos apagados: «apagados», aunque alguno esté sin confirmar");
ok(causaSinOrigenes(false, [pil(1, { online: null })], []) === "esperando", "con permiso y aún dentro del corte: «esperando», no un fallo");
// 🚨 Los dos casos en que el 28-11 nombraba una causa falsa.
ok(causaSinOrigenes(false, [pil(1, { online: false }), pil(2, { apagado: true })], [sinDe(2)]) === "nadie_conectado",
  "desconectado + uno APAGADO sin posición: «nadie conectado», no «sin posición» (causa falsa del 28-11)");
ok(causaSinOrigenes(false, [pil(1, { online: false }), pil(2, { scopes: [] })], []) === "nadie_conectado",
  "desconectado + uno sin permiso: «nadie conectado»; el sin permiso no cambia la causa");
// Quién cuenta para la pastilla.
const tarjetas = [{ character_id: 1, scopes: [SCOPE_UBICACION], online: true }, { character_id: 2, scopes: [SCOPE_UBICACION], online: true }];
ok(origenesPastilla(tarjetas, [sinDe(2, "vieja")], null, new Set([2]), true, false).sin.length === 0,
  "un piloto APAGADO sin confirmar no pone la pastilla en ámbar");
ok(origenesPastilla(tarjetas, [sinDe(2, "vieja")], 1, new Set(), true, false).sin.length === 0,
  "con uno elegido arriba, otro sin confirmar tampoco: no cuenta para el intel");
ok(origenesPastilla(tarjetas, [sinDe(2, "vieja")], null, new Set(), true, false).sin.length === 1, "en Global y encendido, sí cuenta");
ok(origenesPastilla(tarjetas, [], null, new Set([1, 2]), false, false).causa === "apagados", "origenesPastilla pasa los apagados a la causa");
// La pastilla, fila a fila.
const o = (causa, planSuena = false, sin = []) => ({ sin, causa, planSuena });
const nc = saludVigilante(sano, null, o("nadie_conectado"));
ok(nc[0] === "ok" && nc[3] === "Activo" && nc[1].includes("nadie conectado") && nc[2].includes("Medirá en cuanto entre uno"),
  "nadie conectado: verde, «Activo», la línea lo dice y el tooltip que medirá en cuanto entre uno");
const es = saludVigilante(sano, null, o("esperando"));
ok(es[0] === "ok" && es[3] === "Activo" && es[1].includes("esperando posiciones"), "esperando: verde, «Activo», con su nota");
const rp = saludVigilante(sano, null, o("posiciones", false, [sinDe(2)]));
ok(rp[0] === "bad" && rp[3] === "No avisa" && rp[1].includes("no se confirma la posición") && rp[2].includes("Piloto 2"),
  "fallo de posiciones sin orígenes: rojo «No avisa», con la causa y quién");
const rs = saludVigilante(sano, null, o("sin_permiso"));
ok(rs[0] === "bad" && rs[3] === "No avisa" && rs[1].includes("permiso de posición") && rs[2].includes("Concede el permiso") && rs[2].includes("pon un ancla"),
  "sin permiso: rojo «No avisa»; el tooltip, conceder el permiso o poner un ancla");
const ra = saludVigilante(sano, null, o("apagados"));
ok(ra[0] === "bad" && ra[3] === "No avisa" && ra[1].includes("apagados") && ra[2].includes("Enciende alguno") && ra[2].includes("pon un ancla"),
  "todos apagados: rojo «No avisa»; el tooltip, encender uno o poner un ancla");
const sp = saludVigilante(sano, null, o("posiciones", true, [sinDe(2)]));
ok(sp[0] === "warn" && sp[3] === "Solo el plan" && sp[1].includes("solo suena el plan") && sp[1].includes("no se confirma la posición"),
  "con un tramo empezado: ámbar «Solo el plan», y la línea dice por qué no el otro");
ok(saludVigilante(sano, null, o("nadie_conectado", true))[3] === "Solo el plan", "nadie conectado y tramo empezado: también «Solo el plan»");
ok(saludVigilante(sano, null, o("apagados", true))[3] === "Solo el plan" && saludVigilante(sano, null, o("sin_permiso", true))[3] === "Solo el plan",
  "apagados o sin permiso, con tramo empezado: «Solo el plan», no «No avisa»");
// El orden.
ok(saludVigilante({ ...sano, graph_systems: 0 }, null, o("apagados"))[1].includes("sin mapa de sistemas"), "los rojos de siempre ganan a los de sin orígenes");
ok(saludVigilante({ ...sano, files: 0 }, null, o("sin_permiso"))[3] === "No avisa", "sin orígenes en rojo gana a «Sin logs»");
ok(saludVigilante({ ...sano, files: 0 }, null, o("posiciones", true, [sinDe(2)]))[3] === "Sin logs", "«Sin logs» gana a «Solo el plan»");
ok(saludVigilante(sano, err, o("posiciones", true, [sinDe(2)]))[3] === "Solo el plan", "«Solo el plan» gana a «Camino: fallo» y a «Posición: fallo»");
ok(saludVigilante(sano, err, o("nadie_conectado"))[3] === "Camino: fallo", "«Camino: fallo» gana al «Activo» de nadie conectado");
ok(saludVigilante(sano, null, o(null, true))[3] === "Activo", "con orígenes, un tramo empezado no cambia nada: «Activo»");
const sinOrigenes = cuenta - pastilla - posiciones;

// ★ QUIÉN ES ORIGEN (30-11): el elegido arriba ya no cuenta aparte. Se monta como lo hace App.tsx:
//   con uno elegido, `charLocations` es solo esa tarjeta; en Global, todas. Luego, de punta a punta:
//   orígenes → causa → palabra de la pastilla.
console.log("Orígenes — el elegido arriba cuenta solo si cuenta (origenesIntel)");
const JITA = 30000142, ANCLA = 30000144, OTRO = 30002187;
const tarjeta = (id, sys, online) => ({ character_id: id, scopes: [SCOPE_UBICACION], online, system_id: sys });
const loc = (t) => ({ id: t.character_id, system_id: t.system_id, online: t.online });
/** Lo que hace el mapa: `elegido` null = Global. Devuelve los orígenes y la palabra de la pastilla. */
const escenario = (tarjetas, elegido, apagados, anclas = []) => {
  const charLocations = (elegido == null ? tarjetas : tarjetas.filter((t) => t.character_id === elegido)).map(loc);
  const origenes = origenesIntel(pilotosQueCuentan(charLocations, apagados), anclas);
  const pastilla = saludVigilante(sano, null, origenesPastilla(tarjetas, [], elegido, apagados, origenes.length > 0, false));
  return { origenes, pastilla };
};
const yo = tarjeta(1, JITA, true);
let r = escenario([yo], 1, new Set());
ok(r.origenes.length === 1 && r.origenes[0] === JITA && r.pastilla[3] === "Activo", "elegido encendido y conectado: su sistema es origen, «Activo»");
r = escenario([yo], 1, new Set([1]));
ok(r.origenes.length === 0, "elegido APAGADO: no es origen (antes contaba por hereSystemId)");
ok(r.pastilla[0] === "bad" && r.pastilla[3] === "No avisa" && r.pastilla[1].includes("apagados"),
  "elegido apagado y sin anclas: rojo «No avisa», causa «apagados» (sin tocar causaSinOrigenes)");
r = escenario([yo], 1, new Set([1]), [ANCLA]);
ok(r.origenes.length === 1 && r.origenes[0] === ANCLA && r.pastilla[3] === "Activo", "elegido apagado CON un ancla: el ancla sigue siendo origen, «Activo»");
r = escenario([tarjeta(1, JITA, false)], 1, new Set());
ok(r.origenes.length === 0, "elegido DESCONECTADO: no es origen (antes contaba por hereSystemId)");
ok(r.pastilla[0] === "ok" && r.pastilla[3] === "Activo" && r.pastilla[1].includes("nadie conectado"),
  "elegido desconectado: «Activo» con su nota «nadie conectado»");
r = escenario([tarjeta(1, JITA, null)], 1, new Set());
ok(r.origenes.length === 1 && r.origenes[0] === JITA, "elegido con online: null (sin permiso o sin sondear): cuenta, como antes");
const varios = [tarjeta(1, JITA, true), tarjeta(2, OTRO, false), tarjeta(3, OTRO, true)];
r = escenario(varios, null, new Set([1]), [ANCLA]);
ok(r.origenes.length === 2 && r.origenes.includes(OTRO) && r.origenes.includes(ANCLA) && !r.origenes.includes(JITA),
  "Global: los encendidos y conectados más las anclas, sin repetir; el apagado y el desconectado fuera");
r = escenario(varios, null, new Set());
ok(r.origenes.length === 2 && r.origenes.includes(JITA) && r.origenes.includes(OTRO), "Global, nadie apagado: como siempre");
const origenesCuenta = cuenta - pastilla - posiciones - sinOrigenes;

// «Falta el acceso» SOLO cuando falta el acceso (AppError::FaltaScope). Los textos son los que
// devuelve el backend hoy: el de token_with_scope, un 502 de ESI y el OAuth que sigue existiendo.
console.log("Errores — ¿falta el permiso, o ha fallado otra cosa?");
ok(esFaltaPermiso("Falta permiso: este personaje no concedió el scope necesario. Inicia sesión con la feature 'Fatiga de salto'."),
  "el error del scope que falta: sí");
ok(!esFaltaPermiso("ESI 502 Bad Gateway en /characters/1/fatigue/: "), "un 502 de ESI: no");
ok(!esFaltaPermiso("OAuth: sin refresh token para 1"), "otro error de OAuth: no");
ok(!esFaltaPermiso("HTTP: error sending request"), "la red: no");

console.log(`\n${cuenta - fallos}/${cuenta} bien (pastilla: ${pastilla}, posiciones: ${posiciones}, sin orígenes: ${sinOrigenes}, orígenes: ${origenesCuenta}, errores: ${cuenta - pastilla - posiciones - sinOrigenes - origenesCuenta})`);
process.exit(fallos ? 1 : 0);
