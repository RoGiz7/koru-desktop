// Planetología: lo que comparten las pestañas (horas, salud del extractor, árbol de esquemas,
// nombres). Sin pintar nada.
import { tr, getLang } from "./i18n";
import { fmtSp } from "./format";
import type { PiSchematic } from "./types";

/** Horas hasta una fecha ISO (negativo = pasado). null si no hay fecha. */
export function hoursUntil(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - Date.now();
  return Number.isNaN(ms) ? null : ms / 3_600_000;
}

/** Clase de salud según horas restantes del peor extractor. Tres juicios, los del tema: parado
 *  (rojo, se pierde), por debajo del umbral (ámbar, ojo) y bien. Había un cuarto, «crítico» a menos
 *  de 6 h, en naranja escrito a mano: el naranja no es ningún juicio del tema y entre ámbar y
 *  naranja no se distinguía nada. Se junta con «ojo».
 *  ⚠️ El umbral es el de `umbralCaducidad`, el MISMO que la cifra «Caducan en menos de N h»: con 24 h
 *  fijas, un programa de un día salía en ámbar desde el minuto uno. */
export function healthClass(h: number | null, umbralHoras: number): string {
  if (h == null) return "";
  if (h <= 0) return "pi-dead";
  if (h <= umbralHoras) return "pi-warn";
  return "pi-ok";
}

/** El umbral de «caduca pronto»: la MAYOR de las horas de aviso que tiene puestas el usuario (hoy
 *  «8, 1» → 8 h); sin avisos (o mientras se leen), 8. Brief, 12.3. */
export function umbralCaducidad(horasAviso: readonly number[] | null): number {
  const validas = (horasAviso ?? []).filter((h) => Number.isFinite(h) && h > 0);
  return validas.length > 0 ? Math.max(...validas) : 8;
}

/** typeID de cada tipo de planeta de ESI (grupo 7 del SDE, comprobado en el build 3766037: los
 *  ocho «Planet (…)» de siempre). El servidor de imágenes de EVE sirve su icono por la misma vía
 *  que `typeIcon()`. ⚠️ El SDE trae otra tanda con los mismos nombres (56018…56024, 30889, 73911)
 *  que no son los de las colonias: no se usan. */
const PLANETA_TYPEID: Record<string, number> = {
  temperate: 11,
  ice: 12,
  gas: 13,
  oceanic: 2014,
  lava: 2015,
  barren: 2016,
  storm: 2017,
  plasma: 2063,
};

/** El typeID del icono de un tipo de planeta, o null si no está en la tabla: la pantalla pone un
 *  hueco neutro, nunca un icono roto. */
export function planetaTypeId(tipo: string | null | undefined): number | null {
  return (tipo && PLANETA_TYPEID[tipo.toLowerCase()]) || null;
}

/** Un ritmo o una cantidad: entero a partir de 10; por debajo, con un decimal (2,5 /h no es 3). */
export function fmtCant(x: number): string {
  return x >= 10 ? fmtSp(Math.round(x)) : fmtSp(Math.round(x * 10) / 10);
}

/** «22.446/h», o «≈ 28.844/h» si no se pudo contar el programa entero (sin install_time): entonces
 *  es la base de ESI por hora, que va de más, y el «≈» lo dice. */
export function ritmoTexto(r: { mediaHora: number; aprox: boolean }): string {
  return `${r.aprox ? "≈ " : ""}${fmtSp(Math.round(r.mediaHora))}/h`;
}

/** Un porcentaje hacia abajo («62 %»): nunca promete más de lo que hay. Por debajo de 1, «menos
 *  del 1 %» y no «0 %», que se leería como nada. */
export function fmtPct(f: number): string {
  const n = Math.floor(f * 100);
  return n === 0 && f > 0 ? `${tr("menos del")} 1 %` : `${n} %`;
}

export function fmtHours(h: number): string {
  if (h <= 0) return tr("parado");
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  // ⚠️ Se redondea a minutos ANTES de partir: con horas y minutos por separado, 21,9999 h salía
  //    «21h 60m» (visto en el detalle del extractor, 02-12).
  if (h < 48) {
    const min = Math.round(h * 60);
    return `${Math.floor(min / 60)}h ${min % 60}m`;
  }
  return `${Math.floor(h / 24)}d ${Math.floor(h % 24)}h`;
}

// --- R1b: planificador inverso (¿qué necesito para fabricar T?) ---
// Datos: pi_schematics.json (árbol de insumos) + pi_p0_planets.json (P0 → tipos de planeta,
// verificado contra EVE University). El árbol resuelve SIEMPRE a P0 (grafo comprobado sin huecos).

/** public/pi_p0_planets.json: P0 (materia prima) ↔ tipos de planeta que la producen. */
export type P0Planets = {
  /** `es` desde el 02-12 (lo saca build_pi_p0_planets.py del SDE). Opcional: un fichero viejo en
   *  caché no lo trae, y entonces sale el inglés. */
  p0: Record<string, { en: string; es?: string; planets: string[] }>;
  /** `es` desde el 02-12 (build_pi_p0_planets.py, del SDE). Opcional por lo mismo que en `p0`. */
  planets: Record<string, { en: string; es?: string; p0: number[] }>;
};

/** El nombre de un tipo de planeta (la cadena de ESI, «barren») en el idioma de la pantalla:
 *  «baldío» / «barren». ⚠️ Antes era `tr(planet_type)`, y la entrada de i18n era la clave misma
 *  (`barren: "barren"`): en castellano salía en inglés. Sin la tabla aún cargada, o con un fichero
 *  viejo sin `es`, sale la cadena de ESI: se ve, no se inventa. */
export function nombreTipoPlaneta(tipo: string | null | undefined, p0table: P0Planets | null): string {
  if (!tipo) return "";
  const rec = p0table?.planets[tipo.toLowerCase()];
  if (!rec) return tipo;
  return getLang() === "en" ? rec.en.toLowerCase() : (rec.es ?? tipo);
}

export type SchemRec = Record<string, PiSchematic>;

/** Índice output typeID → id de esquema (cada producto lo fabrica un único esquema). */
export function buildOutIndex(s: SchemRec): Map<number, string> {
  const m = new Map<number, string>();
  for (const [sid, v] of Object.entries(s)) m.set(v.out[0], sid);
  return m;
}

/** Tier de un producto: P0 = 0; esquema = 1 + max(tier de sus insumos). Memoizado. */
export function tierOf(
  tid: number,
  s: SchemRec,
  out: Map<number, string>,
  p0: Set<number>,
  memo: Map<number, number>,
): number {
  if (p0.has(tid)) return 0;
  const c = memo.get(tid);
  if (c != null) return c;
  const sid = out.get(tid);
  if (sid == null) return 0;
  let t = 0;
  for (const [itid] of s[sid].in) t = Math.max(t, tierOf(itid, s, out, p0, memo));
  const r = t + 1;
  memo.set(tid, r);
  return r;
}

/** Huella de P0 para un ciclo del objetivo: suma por ratios el árbol hasta las materias primas. */
export function p0Footprint(
  targetTid: number,
  s: SchemRec,
  out: Map<number, string>,
  p0: Set<number>,
): Map<number, number> {
  const acc = new Map<number, number>();
  const need = (tid: number, qty: number) => {
    if (p0.has(tid)) {
      acc.set(tid, (acc.get(tid) ?? 0) + qty);
      return;
    }
    const sid = out.get(tid);
    if (sid == null) return; // no debería: el grafo resuelve todo a P0
    const sch = s[sid];
    const cycles = qty / sch.out[1];
    for (const [itid, iq] of sch.in) need(itid, iq * cycles);
  };
  const sid = out.get(targetTid);
  if (sid == null) return acc;
  need(targetTid, s[sid].out[1]);
  return acc;
}

/** Lo que TÚ tienes hoy: tipos de planeta, P0 que extraes y productos que fabricas. */
export type PiMio = { planetTypes: Set<string>; p0: Set<number>; outputs: Set<number> };

/** Nombre de un producto de PI, en el idioma de la app. Los fabricados salen del esquema; los 15 P0,
 *  de pi_p0_planets.json (los dos del SDE). */
export function nombrePi(
  tid: number,
  schematics: SchemRec,
  outIdx: Map<number, string>,
  p0table: P0Planets | null,
): string {
  const sid = outIdx.get(tid);
  if (sid && schematics[sid]) {
    const v = schematics[sid];
    return getLang() === "es" ? v.n.es : v.n.en;
  }
  const p0 = p0table?.p0[String(tid)];
  return p0 ? nombreP0(p0) : String(tid);
}

/** El nombre de un P0 de pi_p0_planets.json en el idioma de la app (sin `es`, el inglés). */
export function nombreP0(p0: { en: string; es?: string }): string {
  return getLang() === "es" ? (p0.es ?? p0.en) : p0.en;
}
