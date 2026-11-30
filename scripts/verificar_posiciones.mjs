/**
 * Comprueba la regla de las POSICIONES SIN CONFIRMAR (`src/posiciones.ts`): quién lleva más de
 * 90 s sin que se sepa nada cierto de él, desde cuándo y por qué; cómo fusiona `refresh()` y cómo
 * aplica el sondeo. Carga el fichero TAL CUAL: no tiene una copia de la regla.
 *
 *   node scripts/verificar_posiciones.mjs
 *
 * Se lanza siempre que se toque `src/posiciones.ts`. Personajes y sistemas de mentira (Jita).
 */
import { fusionarRefresh, aplicarSondeo, sinConfirmar, CORTE_POSICION_MS, SCOPE_UBICACION } from "../src/posiciones.ts";

let fallos = 0;
let cuenta = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};

const JITA = 30000142;
const PERIMETER = 30000144;
const S = 1000;
const tarjeta = (id, system_id, extra = {}) => ({
  character_id: id,
  name: `Piloto ${id}`,
  corporation_id: null,
  corporation_name: null,
  alliance_id: null,
  alliance_name: null,
  system_id,
  system_name: system_id ? "Jita" : null,
  ship_type_id: null,
  ship_type_name: null,
  ship_name: null,
  online: true,
  scopes: [SCOPE_UBICACION],
  publica_confirmada: true,
  ...extra,
});
const sondeo = (id, extra = {}) => ({
  character_id: id,
  system_id: null,
  system_name: null,
  ship_type_id: null,
  ship_type_name: null,
  online: true,
  moved: false,
  fired_notes: [],
  confirmado: false,
  motivo: null,
  ...extra,
});
const ids = (l) => l.map((x) => x.id).join(",");

console.log("Posiciones sin confirmar");
{
  const t0 = 1_000_000;
  // Recién confirmado: el refresh del arranque trae su sistema.
  let cards = fusionarRefresh({}, [tarjeta(1, JITA)], t0);
  ok(cards[1].pos_confirmada_ms === t0 && sinConfirmar(Object.values(cards), t0 + 60 * S).length === 0,
    "recién confirmado por refresh(): no sale");
  ok(sinConfirmar(Object.values(cards), t0 + CORTE_POSICION_MS).length === 0 && sinConfirmar(Object.values(cards), t0 + CORTE_POSICION_MS + 1).length === 1,
    "el corte es de 90 s: a los 90 justos aún no, pasados sí");

  // Desconectado con certeza: el sondeo lo confirma aunque no traiga sistema.
  cards = fusionarRefresh({}, [tarjeta(2, JITA, { online: false })], t0);
  cards = aplicarSondeo(cards, [sondeo(2, { online: false, confirmado: true })], t0 + 100 * S);
  ok(sinConfirmar(Object.values(cards), t0 + 150 * S).length === 0, "desconectado con certeza: confirmado, no sale");

  // Desconectado con certeza en el refresh() del arranque, sin sistema: también es saber algo cierto.
  cards = fusionarRefresh({}, [tarjeta(11, null, { online: false })], t0);
  ok(cards[11].pos_confirmada_ms === t0 && sinConfirmar(Object.values(cards), t0 + 60 * S).length === 0,
    "desconectado con certeza en refresh(): confirmado ahí mismo");

  // Sin permiso de posición: no cuenta nunca.
  cards = fusionarRefresh({}, [tarjeta(3, null, { scopes: [] })], t0);
  ok(sinConfirmar(Object.values(cards), t0 + 3600 * S).length === 0, "sin permiso de posición: no cuenta (es «falta permiso»)");

  // Fallo de UN personaje: A se confirma en cada sondeo, B no.
  cards = fusionarRefresh({}, [tarjeta(4, JITA), tarjeta(5, JITA)], t0);
  for (let k = 1; k <= 4; k++) {
    cards = aplicarSondeo(cards, [sondeo(4, { system_id: JITA, confirmado: true }), sondeo(5, { motivo: "sin_respuesta_posicion" })], t0 + k * 30 * S);
  }
  const uno = sinConfirmar(Object.values(cards), t0 + 125 * S);
  ok(ids(uno) === "5" && uno[0].clase === "vieja" && uno[0].motivo === "sin_respuesta_posicion" && uno[0].desdeMs === t0,
    "fallo de un solo personaje: sale ese, «vieja», con su motivo y desde su última confirmación");
  ok(cards[5].system_id === JITA, "y su posición NO se quita: el intel sigue midiendo desde ahí");

  // Fallo de la llamada ENTERA: no se aplica ningún sondeo y, pasado el corte, salen los dos.
  cards = fusionarRefresh({}, [tarjeta(4, JITA), tarjeta(5, JITA)], t0);
  ok(ids(sinConfirmar(Object.values(cards), t0 + 100 * S)) === "4,5", "fallo de la llamada entera: nadie confirmado, salen todos");

  // Vuelta a la normalidad: un sondeo bueno y vuelven a estar al día, solos.
  cards = aplicarSondeo(cards, [sondeo(4, { system_id: JITA, confirmado: true }), sondeo(5, { system_id: PERIMETER, confirmado: true })], t0 + 110 * S);
  ok(sinConfirmar(Object.values(cards), t0 + 111 * S).length === 0 && cards[5].system_id === PERIMETER && cards[5].pos_motivo === null,
    "vuelta a la normalidad: al día sin reiniciar, y el motivo se va");

  // Sin posición y nunca confirmado: cuenta desde que Koru tiene su tarjeta.
  cards = fusionarRefresh({}, [tarjeta(6, null)], t0);
  ok(sinConfirmar(Object.values(cards), t0 + 60 * S).length === 0, "nunca confirmado: dentro de los 90 s desde su tarjeta, aún no");
  const sp = sinConfirmar(Object.values(cards), t0 + 100 * S);
  ok(ids(sp) === "6" && sp[0].clase === "sin_posicion" && sp[0].desdeMs === t0, "sin posición: sale como «sin posición», desde que llegó su tarjeta");
  // Un refresh posterior no le reinicia el plazo.
  cards = fusionarRefresh(cards, [tarjeta(6, null)], t0 + 80 * S);
  ok(cards[6].tarjeta_desde_ms === t0 && ids(sinConfirmar(Object.values(cards), t0 + 100 * S)) === "6", "un refresh() sin sistema no le reinicia el plazo");

  // refresh() trae null y la anterior tenía sistema: se conserva, sin reconfirmar.
  cards = fusionarRefresh({}, [tarjeta(7, JITA, { ship_type_id: 587, ship_type_name: "Rifter" })], t0);
  cards = fusionarRefresh(cards, [tarjeta(7, null)], t0 + 50 * S);
  ok(cards[7].system_id === JITA && cards[7].system_name === "Jita" && cards[7].ship_type_name === "Rifter" && cards[7].pos_confirmada_ms === t0,
    "refresh() trae null: se conserva la posición anterior (sistema, nombre, nave) y su hora");
  ok(sinConfirmar(Object.values(cards), t0 + 100 * S)[0]?.clase === "vieja", "y pasado el corte sale como «vieja», no se pierde");

  // Quitado de la lista: desaparece, como siempre.
  cards = fusionarRefresh(cards, [tarjeta(8, JITA)], t0 + 60 * S);
  ok(cards[7] === undefined && cards[8] !== undefined, "un personaje quitado o borrado desaparece en el refresh(), como hoy");

  // El sondeo no inventa tarjetas.
  cards = aplicarSondeo({}, [sondeo(9, { system_id: JITA, confirmado: true })], t0);
  ok(cards[9] === undefined, "el sondeo no inventa tarjetas de quien aún no tiene");

  // Sin token: sale con su motivo.
  cards = fusionarRefresh({}, [tarjeta(10, JITA)], t0);
  cards = aplicarSondeo(cards, [sondeo(10, { motivo: "sin_token" })], t0 + 100 * S);
  ok(sinConfirmar(Object.values(cards), t0 + 100 * S)[0]?.motivo === "sin_token", "sin token: sale con «sin_token»");

  // `online` en una vuelta que no confirma nada: se queda como estaba. El intel filtra con
  // `online !== false`: un null aquí mete a un desconectado como origen, desde su posición vieja.
  cards = fusionarRefresh({}, [tarjeta(12, JITA, { online: false })], t0);
  cards = aplicarSondeo(cards, [sondeo(12, { online: null, motivo: "sin_token" })], t0 + 30 * S);
  ok(cards[12].online === false, "desconectado con certeza + sondeo sin_token: sigue desconectado");
  cards = fusionarRefresh(cards, [tarjeta(12, null, { online: null })], t0 + 60 * S);
  ok(cards[12].online === false, "desconectado con certeza + refresh() sin sistema: sigue desconectado");
  // Lo mismo por la otra rama del refresh(): la tarjeta anterior tampoco tenía sistema.
  cards = fusionarRefresh({}, [tarjeta(15, null, { online: false })], t0);
  cards = fusionarRefresh(cards, [tarjeta(15, null, { online: null })], t0 + 30 * S);
  ok(cards[15].online === false, "desconectado sin sistema + refresh() sin confirmar: sigue desconectado");
  cards = fusionarRefresh({}, [tarjeta(13, JITA, { online: true })], t0);
  cards = aplicarSondeo(cards, [sondeo(13, { online: null, motivo: "sin_token" })], t0 + 30 * S);
  ok(cards[13].online === true, "conectado + sondeo sin_token: sigue conectado");
  // Un true/false que trae la vuelta es cierto aunque `/location/` fallase: manda.
  cards = aplicarSondeo(cards, [sondeo(13, { online: false, motivo: "sin_respuesta_posicion" })], t0 + 60 * S);
  ok(cards[13].online === false, "sin confirmar posición pero con `online` cierto: manda el nuevo");
  // Vuelta que SÍ confirma con `online` desconocido: null, como siempre; un false viejo no se pega.
  cards = fusionarRefresh({}, [tarjeta(14, JITA, { online: false })], t0);
  cards = aplicarSondeo(cards, [sondeo(14, { system_id: JITA, online: null, confirmado: true })], t0 + 30 * S);
  ok(cards[14].online === null, "vuelta que confirma posición con `online` desconocido: null, no el false viejo");

  // Nombre propio de la nave en el sondeo: si cambia de nave, no se hereda.
  const RIFTER = 587, VENTURE = 32880;
  cards = fusionarRefresh({}, [tarjeta(16, JITA, { ship_type_id: RIFTER, ship_type_name: "Rifter", ship_name: "Mi Rifter" })], t0);
  cards = aplicarSondeo(cards, [sondeo(16, { system_id: JITA, ship_type_id: RIFTER, ship_type_name: "Rifter", confirmado: true })], t0 + 30 * S);
  ok(cards[16].ship_name === "Mi Rifter", "sondeo con la misma nave: el nombre propio se queda");
  cards = aplicarSondeo(cards, [sondeo(16, { system_id: JITA, ship_type_id: null, confirmado: true })], t0 + 60 * S);
  ok(cards[16].ship_name === "Mi Rifter" && cards[16].ship_type_id === RIFTER, "sondeo sin nave: se queda la anterior, con su nombre");
  cards = aplicarSondeo(cards, [sondeo(16, { system_id: JITA, ship_type_id: VENTURE, ship_type_name: "Venture", confirmado: true })], t0 + 90 * S);
  ok(cards[16].ship_name === null && cards[16].ship_type_name === "Venture", "sondeo con otra nave: el nombre propio no se hereda, vacío");

  // Nombre del sistema en un refresh() que confirma: mismo sistema y nombre vacío → el de antes.
  cards = fusionarRefresh({}, [tarjeta(17, JITA)], t0);
  cards = fusionarRefresh(cards, [tarjeta(17, JITA, { system_name: null })], t0 + 30 * S);
  ok(cards[17].system_id === JITA && cards[17].system_name === "Jita" && cards[17].pos_confirmada_ms === t0 + 30 * S,
    "refresh() que confirma el mismo sistema sin nombre: se conserva el nombre, y confirma");
  cards = fusionarRefresh(cards, [tarjeta(17, PERIMETER, { system_name: null })], t0 + 60 * S);
  ok(cards[17].system_id === PERIMETER && cards[17].system_name === null, "refresh() con OTRO sistema sin nombre: vacío, nunca el del viejo");

  // La nave en un refresh() que confirma posición pero no trae nave: se conserva la anterior.
  cards = fusionarRefresh({}, [tarjeta(18, JITA, { ship_type_id: RIFTER, ship_type_name: "Rifter", ship_name: "Mi Rifter" })], t0);
  cards = fusionarRefresh(cards, [tarjeta(18, PERIMETER)], t0 + 30 * S);
  ok(cards[18].system_id === PERIMETER && cards[18].ship_type_id === RIFTER && cards[18].ship_type_name === "Rifter" && cards[18].ship_name === "Mi Rifter",
    "refresh() que confirma posición sin nave: se conserva la nave anterior, con su nombre");
  cards = fusionarRefresh(cards, [tarjeta(18, PERIMETER, { ship_type_id: VENTURE, ship_type_name: "Venture" })], t0 + 60 * S);
  ok(cards[18].ship_type_id === VENTURE && cards[18].ship_name === null, "refresh() que trae otra nave: manda la nueva, sin el nombre viejo");

  // Nombre del TIPO de nave: los dos gemelos de `system_name`.
  cards = fusionarRefresh({}, [tarjeta(19, JITA, { ship_type_id: RIFTER, ship_type_name: "Rifter" })], t0);
  cards = aplicarSondeo(cards, [sondeo(19, { system_id: JITA, ship_type_id: VENTURE, ship_type_name: null, confirmado: true })], t0 + 30 * S);
  ok(cards[19].ship_type_id === VENTURE && cards[19].ship_type_name === null, "sondeo con otra nave sin nombre: vacío, nunca el nombre del tipo viejo");
  cards = aplicarSondeo(cards, [sondeo(19, { system_id: JITA, ship_type_id: VENTURE, ship_type_name: "Venture", confirmado: true })], t0 + 60 * S);
  cards = aplicarSondeo(cards, [sondeo(19, { system_id: JITA, ship_type_id: VENTURE, ship_type_name: null, confirmado: true })], t0 + 90 * S);
  ok(cards[19].ship_type_name === "Venture", "sondeo con la misma nave sin nombre: se conserva el de antes");
  cards = fusionarRefresh(cards, [tarjeta(19, JITA, { ship_type_id: VENTURE, ship_type_name: null })], t0 + 120 * S);
  ok(cards[19].ship_type_id === VENTURE && cards[19].ship_type_name === "Venture", "refresh() con la misma nave sin nombre: se conserva el de antes");
  cards = fusionarRefresh(cards, [tarjeta(19, JITA, { ship_type_id: RIFTER, ship_type_name: null })], t0 + 150 * S);
  ok(cards[19].ship_type_id === RIFTER && cards[19].ship_type_name === null, "refresh() con otra nave sin nombre: vacío, nunca el del tipo viejo");

  // ★ CORPORACIÓN Y ALIANZA (30-11): lo que no se confirma se queda como estaba; «sin alianza» es un dato.
  const CORP = 98000001, CORP2 = 98000002, ALI = 99000001;
  const corp = { corporation_id: CORP, corporation_name: "Corp Uno", alliance_id: ALI, alliance_name: "Alianza Uno" };
  const fallo = { corporation_id: null, corporation_name: null, alliance_id: null, alliance_name: null, publica_confirmada: false };
  cards = fusionarRefresh({}, [tarjeta(20, JITA, corp)], t0);
  cards = fusionarRefresh(cards, [tarjeta(20, JITA, fallo)], t0 + 30 * S);
  ok(cards[20].corporation_id === CORP && cards[20].corporation_name === "Corp Uno" && cards[20].alliance_id === ALI && cards[20].alliance_name === "Alianza Uno",
    "refresh() con /characters/{id}/ caído: se conservan corporación y alianza, con sus nombres");
  cards = fusionarRefresh(cards, [tarjeta(20, null, fallo)], t0 + 60 * S);
  ok(cards[20].corporation_id === CORP && cards[20].alliance_id === ALI, "también cuando además la posición no se confirma");
  cards = fusionarRefresh(cards, [tarjeta(20, JITA, { ...corp, alliance_id: null, alliance_name: null })], t0 + 90 * S);
  ok(cards[20].corporation_id === CORP && cards[20].alliance_id === null && cards[20].alliance_name === null,
    "respuesta buena con alianza null: la quita (dejó la alianza), no se conserva a ciegas");
  cards = fusionarRefresh(cards, [tarjeta(20, JITA, { corporation_id: CORP, corporation_name: null })], t0 + 120 * S);
  ok(cards[20].corporation_name === "Corp Uno", "misma corporación con resolve_names caído: se conserva el nombre de antes");
  cards = fusionarRefresh(cards, [tarjeta(20, JITA, { corporation_id: CORP2, corporation_name: null })], t0 + 150 * S);
  ok(cards[20].corporation_id === CORP2 && cards[20].corporation_name === null,
    "cambio de corporación con resolve_names caído: nombre vacío, nunca el de la anterior");
  cards = fusionarRefresh({}, [tarjeta(21, JITA, fallo)], t0);
  ok(cards[21].corporation_id === null && cards[21].alliance_id === null, "primer refresh() con el fallo: no hay nada que conservar, vacío");
}

console.log(`\n${cuenta - fallos}/${cuenta} bien`);
process.exit(fallos ? 1 : 0);
