// ENTRENO — la cuenta del tiempo de entrenamiento de una skill, pura y compartida.
//
// Nació en src/planEstudios.tsx (Plan de estudios) y se sacó aquí TAL CUAL en la fase 3B de
// Planetología («Quién puede hacerlo»: cuánto le falta a cada personaje para llevar un planeta más).
// ⚠️ No se reescribe: dos cuentas del tiempo acabarían diciendo cosas distintas del mismo personaje.
// scripts/verificar_entreno.mjs compara esto con la versión de antes de Estudios (git) y exige las
// mismas cifras.
//
// ⚠️ Estudios no sabe nada de clones alfa, así que esto tampoco: no cuenta su tope de SP.

export type SkillState = { skill_id: number; level: number; sp: number };
export type CharSkillState = {
  character_id: number;
  character_name: string;
  total_sp: number;
  rate_sp_min: number | null;
  /** [carisma, inteligencia, memoria, percepción, voluntad] */
  attributes: [number, number, number, number, number] | null;
  training_skill_id: number | null;
  skills: SkillState[];
};

/** id de atributo del dogma → posición en el array que manda el backend. */
export const POS_ATTR: Record<number, number> = { 164: 0, 165: 1, 166: 2, 167: 3, 168: 4 };

/** SP/min de UNA skill: primario + secundario/2, la fórmula del juego.
 *
 *  ⚠️ Cada skill entrena con SU par de atributos, así que usar un único ritmo para todo el plan es
 *  una simplificación — medida contra el juego con un plan real, se quedaba corta un 0,7 % por las
 *  skills de mando (van por carisma). Poco, pero puede no serlo con atributos desiguales. */
export function ritmoDeSkill(attrs: CharSkillState["attributes"], p: number, s: number): number | null {
  if (!attrs) return null;
  const ip = POS_ATTR[p];
  const is = POS_ATTR[s];
  if (ip == null || is == null) return null;
  return attrs[ip] + attrs[is] / 2;
}

/** `public/skill_training.json`: { typeID: { r: rango, p: primario, s: secundario, g: grupo } } */
export type SkillTraining = Record<string, { r: number; p: number; s: number; g: number }>;

/** Los niveles de skill en EVE se escriben en romanos, siempre. Un «4» a secas es de hoja de
 *  cálculo; un «IV» es del juego. */
export const ROMANO = ["", "I", "II", "III", "IV", "V"];

/** SP acumulados necesarios para TENER un nivel. La fórmula del juego, contrastada contra los
 *  valores conocidos de una skill de rango 1 (250 · 1.414 · 8.000 · 45.255 · 256.000) y contra una
 *  skill real en pantalla (Signature Focusing V = 1.280.000 = rango 5 × 250 × 2^10). */
export function spDeNivel(rango: number, nivel: number): number {
  return Math.round(rango * 250 * Math.pow(2, 2.5 * (nivel - 1)));
}

/** ★ CALIBRACIÓN. El modelo por atributos da el ritmo de CADA skill; el servidor nos da el ritmo
 *  REAL de la que se entrena ahora. Dividiendo uno por otro sale un factor que recoge lo que el
 *  modelo no ve —implantes y boosters— y se aplica al resto. Si no hay nada entrenando, no hay
 *  factor: se usa el modelo puro (factor 1, `calibrado: false`) y la pantalla dice que es una
 *  estimación. Nunca al revés: no se inventa un ritmo donde no hay medición. */
export function calibracion(c: CharSkillState, cat: SkillTraining): { factor: number; calibrado: boolean } {
  let factor = 1;
  let calibrado = false;
  if (c.rate_sp_min && c.training_skill_id != null) {
    const t = cat[String(c.training_skill_id)];
    const base = t ? ritmoDeSkill(c.attributes, t.p, t.s) : null;
    if (base && base > 0) {
      factor = c.rate_sp_min / base;
      calibrado = true;
    }
  }
  return { factor, calibrado };
}

/** Minutos de «d h» / «h m» (la de Estudios). */
export function duracion(min: number): string {
  if (!isFinite(min) || min <= 0) return "—";
  const d = Math.floor(min / 1440);
  const h = Math.floor((min - d * 1440) / 60);
  if (d >= 1) return `${d} d ${h} h`;
  const m = Math.round(min - h * 60);
  return `${h} h ${m} m`;
}
