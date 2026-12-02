// Planetología · Planificador, «Quién puede hacerlo» (fase 3B): para llevar un planeta más, ¿a cuál
// de tus personajes le falta menos? Pura: no pide nada ni pinta nada. La prueba está en
// scripts/verificar_pi_personajes.mjs.
//
// ★ La idea (RoGiz7): los planetólogos COMBINAN personajes. En vez de subir una skill al máximo en
//   uno, otro entrena lo justo para llevar el planeta que falta. Por eso la cuenta es por personaje
//   y lo que se compara es el TIEMPO de entrenamiento (la cuenta de Estudios, src/entreno.ts).
//
// Dos casos de «un planeta más» (los dos que usa él):
//   · de extracción, «como los tuyos»: el nivel de centro de mando más alto entre las colonias con
//     extractor de todos sus personajes;
//   · de fábricas, para las avanzadas (y de alta tecnología) que escriba: el menor nivel en el que
//     caben, con su lanzadera.
// No hay «colonias nuevas» para el modo Sostenido (decidido: sería una estimación indefendible).
import { calibracion, ritmoDeSkill, spDeNivel, type CharSkillState, type SkillTraining } from "./entreno.ts";

/** public/pi_edificios.json (extract_industry_sde.py): [MW, tf] por clase y por nivel de centro de mando. */
export type PiEdificios = {
  clases: Record<"basica" | "avanzada" | "alta" | "lanzadera" | "almacen" | "ecu" | "cabezal", [number, number]>;
  centroMando: [number, number][];
  skills: Record<string, { es: string; en: string }>;
};

/** Reglas del juego que NO están en el SDE. Planetas que puede llevar un personaje = 1 + el nivel
 *  de Interplanetary Consolidation; nivel máximo de centro de mando = el de Command Center Upgrades. */
export const SKILL_CONSOLIDACION = 2495;
export const SKILL_CENTRO_MANDO = 2505;
export const NIVEL_MAX = 5;

/** C1: ¿cabe una lanzadera + A avanzadas + H de alta tecnología en un centro de mando de nivel n?
 *  En energía y en CPU. Es un TECHO: los enlaces también gastan, y dependen de la colocación. */
export function caben(ed: PiEdificios, nivel: number, avanzadas: number, alta: number): boolean {
  const cm = ed.centroMando[nivel];
  if (!cm) return false;
  const [lp, lc] = ed.clases.lanzadera;
  const [ap, ac] = ed.clases.avanzada;
  const [hp, hc] = ed.clases.alta;
  return lp + avanzadas * ap + alta * hp <= cm[0] && lc + avanzadas * ac + alta * hc <= cm[1];
}

/** C1: cuántas de una clase caben solas (con su lanzadera) a un nivel. */
export function techo(ed: PiEdificios, nivel: number, clase: "avanzada" | "alta"): number {
  let n = 0;
  while (clase === "avanzada" ? caben(ed, nivel, n + 1, 0) : caben(ed, nivel, 0, n + 1)) n++;
  return n;
}

/** C2, fábricas: el menor nivel en el que caben; null si no caben ni a nivel 5. */
export function nivelFabricas(ed: PiEdificios, avanzadas: number, alta: number): number | null {
  for (let n = 0; n <= NIVEL_MAX; n++) if (caben(ed, n, avanzadas, alta)) return n;
  return null;
}

/** C2, extracción «como los tuyos»: el nivel más alto entre las colonias con extractor. null si no hay. */
export function nivelExtraccion(nivelesConExtractor: readonly number[]): number | null {
  return nivelesConExtractor.length === 0 ? null : Math.max(...nivelesConExtractor);
}

/** Un personaje como llega: sus skills (o el motivo de no tenerlas) y sus colonias (o el motivo). */
export type PersonajeEntrada = {
  id: number;
  nombre: string;
  skills: CharSkillState | null;
  motivoSkills: string | null;
  /** Cuántas colonias tiene. null = no se pudieron leer (motivoPlanetas dice por qué). */
  colonias: number | null;
  motivoPlanetas: string | null;
};

/** Un nivel de skill que entrenar. `minutos` null = sin ritmo (como en Estudios). */
export type Paso = { skill: number; desde: number; hasta: number; sp: number; minutos: number | null };

export type Falta =
  | { estado: "puede" }
  | { estado: "noPuede" } // Consolidación ya a V y sin hueco: no puede llevar más planetas
  | { estado: "falta"; pasos: Paso[]; sp: number; minutos: number | null };

export type FilaPersonaje = {
  id: number;
  nombre: string;
  /** C6: lo que no se pudo leer. Con motivo, la fila va SIN cifras: nunca «0 planetas» ni «nivel 0». */
  motivos: string[];
  datos: {
    consolidacion: number;
    centroMando: number;
    /** C3: (nivel de 2495 + nivel de 2505) / 10. */
    porcentaje: number;
    usados: number;
    posibles: number;
    libres: number;
    techoAvanzadas: number;
    /** Sin ritmo conocido (sin atributos): los SP se dicen, el tiempo no. */
    sinRitmo: boolean;
    calibrado: boolean;
  } | null;
  extraccion: Falta | null;
  fabricas: Falta | null;
};

export type Quien =
  | { tipo: "yaPueden"; nombres: string[] }
  | { tipo: "menosTarda"; nombre: string; minutos: number; sp: number }
  | { tipo: "nadie" };

export type CasoFabricas = { avanzadas: number; alta: number; nivel: number | null; techoNivel5: number };

export type ResultadoPersonajes = {
  extraccion: { nivel: number } | null;
  fabricas: CasoFabricas | null;
  filas: FilaPersonaje[];
  quien: { extraccion: Quien | null; fabricas: Quien | null };
};

export type EntradaPersonajes = {
  edificios: PiEdificios;
  cat: SkillTraining;
  personajes: readonly PersonajeEntrada[];
  /** Niveles de centro de mando de las colonias CON extractor, de todos los personajes. */
  nivelesConExtractor: readonly number[];
  /** Lo escrito en la casilla de fábricas avanzadas (y de alta tecnología). null = vacía. */
  avanzadas: number | null;
  alta: number | null;
};

/** Solo para la prueba: `restarYaTiene: false` cuenta el nivel ENTERO en vez de restar los SP que
 *  el personaje ya tiene en la skill. El control de verificar_pi_personajes lo usa y TIENE que fallar. */
export type OpcionesPersonajes = { restarYaTiene?: boolean };

/** C4: lo que le falta a un personaje para un caso que pide centro de mando a `nivel`. */
function faltaPara(
  c: CharSkillState,
  cat: SkillTraining,
  libres: number,
  nivel: number,
  restar: boolean,
): Falta {
  const mia = new Map(c.skills.map((s) => [s.skill_id, s]));
  const nivelDe = (id: number) => mia.get(id)?.level ?? 0;
  const objetivos: [number, number][] = [];
  if (libres <= 0) {
    if (nivelDe(SKILL_CONSOLIDACION) >= NIVEL_MAX) return { estado: "noPuede" };
    objetivos.push([SKILL_CONSOLIDACION, nivelDe(SKILL_CONSOLIDACION) + 1]);
  }
  if (nivelDe(SKILL_CENTRO_MANDO) < nivel) objetivos.push([SKILL_CENTRO_MANDO, nivel]);
  if (objetivos.length === 0) return { estado: "puede" };
  const { factor } = calibracion(c, cat);
  const pasos: Paso[] = objetivos.map(([skill, hasta]) => {
    const t = cat[String(skill)];
    if (!t) throw new Error(`Quién puede hacerlo: la skill ${skill} no está en skill_training.json`);
    // SP que faltan = SP del nivel pedido − SP que YA tiene en ella: una resta, no una estimación.
    const ya = restar ? (mia.get(skill)?.sp ?? 0) : 0;
    const sp = Math.max(0, spDeNivel(t.r, hasta) - ya);
    const base = ritmoDeSkill(c.attributes, t.p, t.s);
    const ritmo = base ? base * factor : null;
    return { skill, desde: nivelDe(skill), hasta, sp, minutos: ritmo && ritmo > 0 ? sp / ritmo : null };
  });
  const sinRitmo = pasos.some((p) => p.minutos == null);
  return {
    estado: "falta",
    pasos,
    sp: pasos.reduce((a, p) => a + p.sp, 0),
    minutos: sinRitmo ? null : pasos.reduce((a, p) => a + (p.minutos ?? 0), 0),
  };
}

/** C5: quién, para un caso. Los que ya pueden, por nombre; si ninguno, el de menor tiempo (a igualdad,
 *  menos SP; luego por nombre). Sin ritmo, «no puede» y sin datos no entran en «el que menos tarda». */
function quienPara(filas: FilaPersonaje[], caso: "extraccion" | "fabricas"): Quien {
  const ya = filas.filter((f) => f[caso]?.estado === "puede").map((f) => f.nombre);
  if (ya.length > 0) return { tipo: "yaPueden", nombres: ya.sort((a, b) => a.localeCompare(b)) };
  let mejor: { nombre: string; minutos: number; sp: number } | null = null;
  for (const f of filas) {
    const x = f[caso];
    if (x?.estado !== "falta" || x.minutos == null) continue;
    const c = { nombre: f.nombre, minutos: x.minutos, sp: x.sp };
    if (
      !mejor ||
      c.minutos < mejor.minutos ||
      (c.minutos === mejor.minutos && (c.sp < mejor.sp || (c.sp === mejor.sp && c.nombre.localeCompare(mejor.nombre) < 0)))
    )
      mejor = c;
  }
  return mejor ? { tipo: "menosTarda", ...mejor } : { tipo: "nadie" };
}

/** Para ordenar las filas: los que ya pueden (en algún caso), luego por el menor tiempo de sus casos;
 *  sin tiempo (sin ritmo, «no puede») después, y los que no se pudieron leer, al final del todo; a
 *  igualdad, por nombre. */
function clave(f: FilaPersonaje): [number, number] {
  if (!f.datos) return [3, 0];
  const casos = [f.extraccion, f.fabricas].filter((x): x is Falta => x != null);
  if (casos.some((x) => x.estado === "puede")) return [0, 0];
  const tiempos = casos.map((x) => (x.estado === "falta" && x.minutos != null ? x.minutos : Infinity));
  const t = tiempos.length ? Math.min(...tiempos) : Infinity;
  return [isFinite(t) ? 1 : 2, isFinite(t) ? t : 0];
}

export function calcularPersonajes(e: EntradaPersonajes, op: OpcionesPersonajes = {}): ResultadoPersonajes {
  const restar = op.restarYaTiene !== false;
  const ed = e.edificios;
  const nExt = nivelExtraccion(e.nivelesConExtractor);
  const extraccion = nExt == null ? null : { nivel: nExt };
  const A = e.avanzadas ?? 0;
  const H = e.alta ?? 0;
  // Casilla vacía (o cero de las dos): del caso de fábricas solo sale el techo de cada personaje.
  const fabricas: CasoFabricas | null =
    e.avanzadas == null && e.alta == null
      ? null
      : A + H === 0
        ? null
        : { avanzadas: A, alta: H, nivel: nivelFabricas(ed, A, H), techoNivel5: techo(ed, NIVEL_MAX, "avanzada") };

  const filas: FilaPersonaje[] = e.personajes.map((p) => {
    // Sin skills o sin colonias SIEMPRE viene su motivo (lo pone quien llama, traducido). Si no
    // viene, es un fallo de programa: se dice, no se tapa con una fila vacía.
    if ((!p.skills && !p.motivoSkills) || (p.colonias == null && !p.motivoPlanetas))
      throw new Error(`Quién puede hacerlo: al personaje ${p.id} le faltan datos sin motivo`);
    const motivos = [p.motivoSkills, p.motivoPlanetas].filter((m): m is string => !!m);
    if (motivos.length > 0 || !p.skills || p.colonias == null)
      return { id: p.id, nombre: p.nombre, motivos, datos: null, extraccion: null, fabricas: null };
    const c = p.skills;
    const nivel = (id: number) => c.skills.find((s) => s.skill_id === id)?.level ?? 0;
    const consolidacion = nivel(SKILL_CONSOLIDACION);
    const centroMando = nivel(SKILL_CENTRO_MANDO);
    const posibles = 1 + consolidacion;
    const libres = Math.max(0, posibles - p.colonias);
    const t = e.cat[String(SKILL_CONSOLIDACION)];
    const sinRitmo = !t || ritmoDeSkill(c.attributes, t.p, t.s) == null;
    return {
      id: p.id,
      nombre: p.nombre,
      motivos: [],
      datos: {
        consolidacion,
        centroMando,
        porcentaje: (consolidacion + centroMando) / 10,
        usados: p.colonias,
        posibles,
        libres,
        techoAvanzadas: techo(ed, centroMando, "avanzada"),
        sinRitmo,
        calibrado: calibracion(c, e.cat).calibrado,
      },
      extraccion: extraccion ? faltaPara(c, e.cat, libres, extraccion.nivel, restar) : null,
      fabricas: fabricas && fabricas.nivel != null ? faltaPara(c, e.cat, libres, fabricas.nivel, restar) : null,
    };
  });
  filas.sort((a, b) => {
    const [ka, ta] = clave(a);
    const [kb, tb] = clave(b);
    return ka - kb || ta - tb || a.nombre.localeCompare(b.nombre);
  });
  return {
    extraccion,
    fabricas,
    filas,
    quien: {
      extraccion: extraccion ? quienPara(filas, "extraccion") : null,
      fabricas: fabricas && fabricas.nivel != null ? quienPara(filas, "fabricas") : null,
    },
  };
}
