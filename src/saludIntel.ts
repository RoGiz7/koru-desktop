// Salud del vigilante de intel: la línea de salud y la PALABRA de la pastilla de «Intel en vivo».
// Vive aparte de map.tsx para poder probarla sin montar el mapa.
import { getLang, tr } from "./i18n.ts";
import type { IntelStatus } from "./types";
import { SCOPE_UBICACION, type SinConfirmar } from "./posiciones.ts";

/** ★ POR QUÉ NO HAY DESDE DÓNDE MEDIR. Con los orígenes vacíos (ni pilotos que cuenten ni anclas) el
 *  aviso de siempre no puede sonar (Rust se salta la proximidad con `cfg.origins` vacío), y la
 *  pastilla tiene que decir la causa VERDADERA:
 *   · `apagados`: el piloto ha apagado a todos en «Pilotos que cuentan para la proximidad».
 *   · `sin_permiso`: ninguno (de los encendidos) tiene permiso de posición.
 *   · `posiciones`: alguno con permiso lleva más del corte sin confirmarse (el fallo de posiciones).
 *   · `nadie_conectado`: todos los que tienen permiso, desconectados con certeza. No es un fallo.
 *   · `esperando`: con permiso, sin posición y aún dentro del corte (el arranque): todavía no se
 *     sabe, y tampoco ha fallado nada.
 *  ⚠️ La primera versión (28-11, `sinReferencias`) decía en rojo «ningún piloto tiene posición» en
 *     cuanto UNO estaba sin posición, aunque el resto estuviera desconectado o apagado: una causa
 *     falsa con toda la pinta de buena, que manda a arreglar lo que no estaba roto. */
export type CausaSinOrigenes = "apagados" | "sin_permiso" | "posiciones" | "nadie_conectado" | "esperando";

/** Un piloto del ámbito del intel (Global: todos; con uno elegido arriba: ese), como lo mira la pastilla. */
export type PilotoCuenta = { id: number; scopes: string[]; online: boolean | null; apagado: boolean };

/** `null` = hay orígenes: el aviso de siempre tiene desde dónde medir. `sin`: los sin confirmar
 *  (de `sinConfirmar`); aquí solo cuentan los de pilotos encendidos. */
export function causaSinOrigenes(hayOrigenes: boolean, pilotos: PilotoCuenta[], sin: SinConfirmar[]): CausaSinOrigenes | null {
  if (hayOrigenes) return null;
  const encendidos = pilotos.filter((p) => !p.apagado);
  if (pilotos.length > 0 && encendidos.length === 0) return "apagados";
  const conPermiso = encendidos.filter((p) => p.scopes.includes(SCOPE_UBICACION));
  if (conPermiso.length === 0) return "sin_permiso";
  const sinIds = new Set(sin.map((x) => x.id));
  if (conPermiso.some((p) => sinIds.has(p.id))) return "posiciones";
  if (conPermiso.every((p) => p.online === false)) return "nadie_conectado";
  return "esperando";
}

/** Lo que la pastilla sabe de desde dónde se mide. Solo pilotos que CUENTAN (no apagados).
 *  · `sin`: los sin confirmar (ver `src/posiciones.ts`).
 *  · `causa`: de `causaSinOrigenes`; `null` si hay orígenes.
 *  · `planSuena`: lo que se le MANDÓ a Rust (y le llegó) lleva algún tramo con `empezado: true`. Se
 *    lee de lo enviado y no de «hay una run abierta»: el panel abierto llegó a mandar `[]` con una
 *    run abierta (d8c70b9), y una palabra sacada de la run lo habría tapado. */
export type Origenes = { sin: SinConfirmar[]; causa: CausaSinOrigenes | null; planSuena: boolean };

/** ★ QUIÉN CUENTA PARA LA PASTILLA, y su `Origenes`. Las marcas del mapa miran a todos; la pastilla,
 *  solo a quien cuenta para el intel: su ámbito (Global, `elegido` null: todos; con uno elegido
 *  arriba: ese, como `charLocations`) y no apagado en «Pilotos que cuentan». Un piloto que no cuenta
 *  no puede poner la pastilla en ámbar ni en rojo. */
export function origenesPastilla(
  tarjetas: { character_id: number; scopes: string[]; online: boolean | null }[],
  sinTodos: SinConfirmar[],
  elegido: number | null,
  apagados: Set<number>,
  hayOrigenes: boolean,
  planSuena: boolean,
): Origenes {
  const ambito = tarjetas.filter((c) => elegido == null || c.character_id === elegido);
  const ids = new Set(ambito.map((c) => c.character_id));
  const sin = sinTodos.filter((p) => ids.has(p.id) && !apagados.has(p.id));
  const pilotos = ambito.map((c) => ({ id: c.character_id, scopes: c.scopes, online: c.online, apagado: apagados.has(c.character_id) }));
  return { sin, causa: causaSinOrigenes(hayOrigenes, pilotos, sin), planSuena };
}

/** ★ QUIÉN ES ORIGEN DEL INTEL: una sola regla. Cuentan los pilotos que no están apagados en
 *  «Pilotos que cuentan» ni desconectados con certeza (`online: false`; `null` = no se sabe, y
 *  cuenta), y las anclas. Nada más.
 *  ⚠️ Antes `map.tsx` sumaba además `hereSystemId`, el sistema del personaje elegido arriba, sin
 *     filtrar nada: el elegido contaba apagado o desconectado, y los textos del panel prometían lo
 *     contrario («Apagado: no cuenta para los saltos…», «Desconectado: no cuenta aunque esté
 *     encendido»). Con un elegido, `charLocations` ya es solo ese personaje, así que sumarlo aparte
 *     no aportaba ningún origen más que esos dos casos falsos. La caza (`huntFrom`) sí sale de
 *     `hereSystemId`, a propósito: eso es «desde dónde sales TÚ», no «desde dónde mide el aviso». */
export function pilotosQueCuentan<T extends { id: number; online?: boolean | null }>(pilotos: T[], apagados: Set<number>): T[] {
  return pilotos.filter((p) => !apagados.has(p.id) && p.online !== false);
}
export function origenesIntel(pilotos: { system_id: number }[], anclas: number[]): number[] {
  return [...new Set<number>([...pilotos.map((p) => p.system_id), ...anclas])];
}

/** «45 s», «12 min», «1 h 5 min»: desde hace cuánto. */
function hace(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** El motivo que trae el sondeo, en frase. Sin motivo y sin confirmar: el sondeo entero no responde. */
function textoMotivo(m: string | null): string {
  const en = getLang() === "en";
  if (m === "sin_token") return en ? "no session with EVE" : "sin sesión con EVE";
  if (m === "sin_respuesta_posicion") return en ? "ESI didn't answer its position" : "ESI no ha dado su posición";
  return en ? "the position poll isn't answering" : "el sondeo de posiciones no responde";
}

/** Una línea por piloto para el tooltip: quién, qué clase y desde cuándo, y por qué. */
function lineasPilotos(sin: SinConfirmar[], ahora: number): string {
  const en = getLang() === "en";
  return sin
    .map((p) =>
      en
        ? `${p.name}: ${p.clase === "vieja" ? "last known position" : "no position"} for ${hace(ahora - p.desdeMs)} (${textoMotivo(p.motivo)})`
        : `${p.name}: ${p.clase === "vieja" ? "última posición conocida" : "sin posición"} desde hace ${hace(ahora - p.desdeMs)} (${textoMotivo(p.motivo)})`,
    )
    .join("\n");
}

/** Salud REAL del vigilante de intel: [clase, texto, tooltip, palabra de la pastilla]. La leen el
 *  badge de salud Y la pastilla «Activo» del interruptor, a propósito desde aquí.
 *
 *  ⚠️ Estuvo dentro del badge y la pastilla se pintaba verde solo con mirar `intel.live`: con el
 *  grafo vacío el panel decía a la vez «● Activo» en VERDE y «⚠ sin mapa de sistemas» en rojo, y
 *  la verde es la que se ve de reojo. Es el mismo «Activo verde que mentía» de antes, por otra
 *  puerta. Un solo cálculo para los dos y no pueden volver a contradecirse. */
export type Salud = ["ok" | "warn" | "bad", string, string, string];

/** `camino`: por qué el vigilante NO tiene al día el camino del plan (fase 2), o `null` si lo tiene.
 *  Lo sabe el mapa, que es quien se lo manda (`plan_intel_set`) — el hilo de Rust no puede saber
 *  que algo no le llegó.
 *
 *  ★ Antes ese fallo solo lo veía la consola con el panel cerrado: un fallo en silencio, y la
 *    vigilancia del camino es justo la que trabaja con el panel cerrado. Va DESPUÉS de todo lo
 *    demás a propósito: si el vigilante no avisa o no tiene logs, el camino tampoco, y la palabra
 *    de antes sigue siendo verdad ella sola. Ámbar y no rojo: la alerta de tus pilotos sí suena, así
 *    que «No avisa» sería mentira. */
export function saludVigilante(s: IntelStatus, camino: string | null = null, origenes: Origenes | null = null): Salud {
  const stale = Date.now() - s.last_tick_ms > 15000;
  const base: [Salud[0], string, string] = stale
    ? ["bad", `⚠ ${tr("vigilante sin responder")}`, tr("El hilo del intel no responde")]
    : s.last_error
      ? ["bad", `⚠ ${tr("error leyendo logs")}`, s.last_error]
      : !s.collecting
        ? ["bad", `⚠ ${tr("parado")}: ${s.idle_reason ?? "?"}`, s.idle_reason ?? ""]
        : // ★ SIN GRAFO va antes que «sin logs» y en rojo: es el único estado en que el
          //   feed entra y el mapa se ve perfecto mientras el aviso flotante y el
          //   minimapa no pueden saltar NUNCA. Aquí salía «leyendo» en verde.
          //   `!s.graph_systems` y no `=== 0`: un backend sin el campo también es
          //   un backend que no sabemos si tiene grafo.
          !s.graph_systems
          ? [
              "bad",
              `⚠ ${tr("sin mapa de sistemas: no puede avisar")}`,
              tr("El vigilante lee el canal, pero no tiene el mapa de sistemas: no reconoce ninguno y ni el aviso flotante ni el minimapa pueden saltar. Si no se arregla solo, reinicia Koru."),
            ]
          : s.files === 0
          ? [
              "warn",
              `⚠ ${tr("sin logs de ese canal")}`,
              tr("No hay ningún log de ese canal en la carpeta. ¿Canal correcto? ¿Has entrado al canal en esta sesión?"),
            ]
          : [
              "ok",
              `${tr("leyendo")} ${s.files} ${tr("log(s)")} · ${s.lines} ${tr("líneas")}`,
              tr("El vigilante está leyendo de verdad"),
            ];
  const ahora = Date.now();
  const en = getLang() === "en";
  const causa = origenes?.causa ?? null;
  const sin = origenes?.sin ?? [];
  // ★ EL ORDEN (brief, decisiones del 29-11): rojos de siempre → sin orígenes en rojo → «Sin logs» →
  //   «Solo el plan» → «Posición: fallo» → «Camino: fallo» → «Activo» (con su nota si nadie está
  //   conectado o aún no se sabe). Cada uno solo habla si los de antes no tienen nada que decir.
  if (base[0] === "bad") return [...base, palabraPastilla("bad")];
  const roja = causa === "apagados" || causa === "sin_permiso" || causa === "posiciones";
  if (roja && !origenes?.planSuena) {
    const [txt, tip] =
      causa === "posiciones"
        ? en
          ? ["⚠ your pilots' positions can't be confirmed: can't alert",
             "It hasn't been possible to confirm where your pilots are, and there are no anchors: the usual alert has nowhere to measure from and can't sound.\n" + lineasPilotos(sin, ahora)]
          : ["⚠ no se confirma la posición de tus pilotos: no puede avisar",
             "No se ha podido confirmar dónde están tus pilotos y no hay anclas: el aviso de siempre no tiene desde dónde medir y no puede sonar.\n" + lineasPilotos(sin, ahora)]
        : causa === "sin_permiso"
          ? en
            ? ["⚠ no pilot has location permission: can't alert",
               "None of your pilots has the «Location (current system)» permission and there are no anchors: the usual alert has nowhere to measure from. Grant the permission («Grant access») or set an anchor."]
            : ["⚠ ningún piloto tiene permiso de posición: no puede avisar",
               "Ninguno de tus pilotos tiene el permiso «Ubicación (sistema actual)» y no hay anclas: el aviso de siempre no tiene desde dónde medir. Concede el permiso («Conceder acceso») o pon un ancla."]
          : en
            ? ["⚠ all your pilots are switched off: can't alert",
               "You've switched off all your pilots in «Pilots that count for proximity» and there are no anchors: the usual alert has nowhere to measure from. Switch one on or set an anchor."]
            : ["⚠ todos tus pilotos apagados: no puede avisar",
               "Has apagado a todos tus pilotos en «Pilotos que cuentan para la proximidad» y no hay anclas: el aviso de siempre no tiene desde dónde medir. Enciende alguno o pon un ancla."];
    return ["bad", txt, tip, palabraPastilla("bad")];
  }
  if (base[0] === "warn") return [...base, palabraPastilla("warn")];
  if (causa && origenes?.planSuena) {
    const porque: Record<CausaSinOrigenes, [string, string]> = {
      apagados: ["you've switched off all your pilots", "has apagado a todos tus pilotos"],
      sin_permiso: ["no pilot has location permission", "ningún piloto tiene permiso de posición"],
      posiciones: ["your pilots' positions can't be confirmed", "no se confirma la posición de tus pilotos"],
      nadie_conectado: ["none of your pilots is logged in", "no hay ninguno de tus pilotos conectado"],
      esperando: ["it isn't known yet where your pilots are", "aún no se sabe dónde están tus pilotos"],
    };
    const p = porque[causa][en ? 0 : 1];
    const pilotos = causa === "posiciones" ? `\n${lineasPilotos(sin, ahora)}` : "";
    return [
      "warn",
      en ? `⚠ only the plan alerts: ${p}` : `⚠ solo suena el plan: ${p}`,
      (en
        ? `The alert for the plan's started leg sounds. The usual one can't: ${p} and there are no anchors, so it has nowhere to measure from.`
        : `Suena el aviso del tramo empezado del plan. El de siempre no puede: ${p} y no hay anclas, así que no tiene desde dónde medir.`) + pilotos,
      tr("Solo el plan"),
    ];
  }
  // POSICIONES con orígenes: la alerta suena, pero midiendo desde donde ya no se sabe si están.
  if (sin.length > 0) {
    const n = sin.length;
    const desde = hace(ahora - Math.min(...sin.map((p) => p.desdeMs)));
    const sinPos = sin.some((p) => p.clase === "sin_posicion");
    const pie = en
      ? `The intel's jumps are measured from their last known position.${sinPos ? " A pilot with no position doesn't count for the intel's jumps until it's known where they are." : ""}`
      : `Los saltos del intel se miden desde su última posición conocida.${sinPos ? " Quien no tiene posición no cuenta para medir los saltos del intel hasta que se sepa dónde está." : ""}`;
    return [
      "warn",
      en
        ? `⚠ position not confirmed: ${n} ${n === 1 ? "pilot" : "pilots"}, for ${desde}`
        : `⚠ posición sin confirmar: ${n} ${n === 1 ? "piloto" : "pilotos"}, desde hace ${desde}`,
      `${lineasPilotos(sin, ahora)}\n${pie}`,
      tr("Posición: fallo"),
    ];
  }
  // Solo sobre un vigilante sano: cualquier otro estado ya dice algo cierto que incluye al camino.
  if (base[0] === "ok" && camino) {
    return ["warn", `⚠ ${tr("el camino del plan no está al día")}`, camino, tr("Camino: fallo")];
  }
  // «Activo», que es verdad: o hay desde dónde medir, o no hay nadie a quien medir (no es un fallo).
  if (causa === "nadie_conectado") {
    return [
      "ok",
      `${base[1]} · ${en ? "nobody logged in" : "nadie conectado"}`,
      en
        ? "None of your pilots is logged in: there's no one to measure from. It will measure as soon as one logs in."
        : "No hay ninguno de tus pilotos conectado: no hay nadie desde quien medir. Medirá en cuanto entre uno.",
      palabraPastilla("ok"),
    ];
  }
  if (causa === "esperando") {
    return [
      "ok",
      `${base[1]} · ${en ? "waiting for positions" : "esperando posiciones"}`,
      en
        ? "It isn't known yet where your pilots are: Koru asks every 30 seconds, and it will measure as soon as it knows."
        : "Aún no se sabe dónde están tus pilotos: Koru lo pregunta cada 30 segundos, y medirá en cuanto lo sepa.",
      palabraPastilla("ok"),
    ];
  }
  return [...base, palabraPastilla(base[0])];
}

/** La PALABRA de la pastilla del interruptor encendido. Tiene que ser verdad ELLA SOLA, sin la
 *  línea de salud al lado: si alguien tapa el badge con el dedo y solo lee esto, no puede quedarse
 *  tranquilo con un vigilante que no puede avisar.
 *
 *  ⚠️ La primera versión solo pintaba de rojo la pastilla y dejaba «⚠ Activo»: una contradicción
 *  en dos palabras, la mentira pintada de rojo en vez de cambiada. Por eso sale de la MISMA salud
 *  que el color, y no de `intel.live`.
 *   · bad (sin grafo, parado, error, hilo mudo) → «No avisa»: lee o no, avisar no puede.
 *   · warn (sin logs del canal) → «Sin logs»: avisaría, pero ahora no tiene nada que leer.
 *   · warn (el camino del plan no le llegó) → «Camino: fallo»: lo pone `saludVigilante`, no esto,
 *     porque «Sin logs» sería falso ahí.
 *   · warn (posiciones sin confirmar) → «Posición: fallo»: también lo pone `saludVigilante`. Vale para
 *     las dos clases, la posición vieja y la que no hay.
 *   · warn (sin orígenes, pero el tramo empezado del plan sí suena) → «Solo el plan»: también desde
 *     `saludVigilante`. «No avisa» sería mentira: el del plan suena.
 *   · ok → «Activo», que entonces sí es verdad. */
export function palabraPastilla(cls: "ok" | "warn" | "bad"): string {
  return cls === "bad" ? tr("No avisa") : cls === "warn" ? tr("Sin logs") : tr("Activo");
}
