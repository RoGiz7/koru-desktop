// Fabricación — la CUENTA de los trabajos de ciencia: INVENTAR y COPIAR (fase 0 de Fabricación).
//
// Puro: sin React, sin invoke, sin Date.now(), sin tr(). Movido de `industry.tsx` (InventionBlock y
// BomPanel) cortando y pegando; lo comprueba `scripts/verificar_fabricacion.mjs` contra el código
// de `aeb3fb3` y contra los casos del juego (Hammerhead I → II, Apostle, Antimatter Charge L).
//
// Las dos actividades comparten la capa CTB del 2 % del VEO, y los rigs de laboratorio. El bucle de
// esos rigs estaba escrito tres veces (coste y tiempo de invención, y la copia), con las mismas
// operaciones en el mismo orden; ahora es `factorRigsLab`, y la prueba A confirma que da lo mismo
// bit a bit.
//
// ⚠️ VISTO Y NO TOCADO (cambiaría cifras): el filtro de «rig de laboratorio» es `mat === 0` y coste
//   o tiempo distinto de 0. Eso mete también rigs de TIEMPO de fabricación (p. ej. el 37148, M-Set
//   de drones) y los de UNA sola actividad científica en las demás (un rig de copia abarata la
//   invención). Y el tiempo de copia CON rigs y estructura está sin contrastar con el juego: el
//   fixture que hay (459 s / 45.900 s) cuadra sin ficha.

import {
  secBand,
  taxFor,
  CCS_SURCHARGE,
  ADV_INDUSTRY_SKILL,
  SCIENCE_SKILL,
  type BpAct,
  type BpIndustry,
  type Facility,
  type IndustryRigs,
} from "./fabCuenta.ts";

/** Probabilidad de invención — fórmula estándar de la comunidad (la que usan Ravworks/IPH):
 *  base × (1 + encriptación/40 + Σciencias/30) × decryptor. El juego ENSEÑA la probabilidad final
 *  en la ventana de industria, así que esto es CONTRASTABLE a simple vista — si tu pantalla dice
 *  otra cosa, la fórmula está mal y hay que arreglarla, no discutirle al juego. */
export function inventionProb(base: number, enc: number, sciSum: number, decMult: number): number {
  return base * (1 + enc / 40 + sciSum / 30) * decMult;
}

/** Factor de los rigs de LABORATORIO de una ficha, para el coste o para el tiempo.
 *  Los rigs de laboratorio aplican SIN filtro de producto (Hoboleaks: entradas cost/time sin
 *  filterID = universales). Rig de laboratorio = no toca material (mat 0) y sí da ese bono. */
export function factorRigsLab(
  rigs: number[],
  ir: IndustryRigs | null,
  band: "hi" | "low" | "null",
  campo: "cost" | "time",
): number {
  let f = 1;
  for (const id of rigs) {
    const r = ir?.rigs[String(id)];
    if (r && r.mat === 0 && r[campo] !== 0) f *= 1 + (r[campo] * (r.sec[band] ?? 1)) / 100;
  }
  return f;
}

/** VEO de invención — CANDIDATO a calibrar: materiales BASE de 1 run del BP T2 × adjusted.
 *  El fixture real dio VEO 263.050 (HH I→HH II): el panel lo enseña para compararlo en vivo. */
export function veoInvencion(ind: BpIndustry, t2bp: number | null | undefined, adjInv: Map<number, number>): number {
  return (t2bp != null ? (ind[String(t2bp)]?.m?.in ?? []) : []).reduce(
    (a, [tid, q]) => a + q * (adjInv.get(tid) ?? 0),
    0,
  );
}

/** ---- F2b: la tasa del job de invención, con la fórmula VERIFICADA AL ISK contra el fixture
 *  (HH I→HH II, 739 ISK): CTB = 2% del VEO → bruto = CTB × índice(invention) → bonificaciones
 *  MULTIPLICATIVAS de rigs de lab (× banda de seguridad) y estructura → + impuestos SOBRE el CTB
 *  (centro + CCS 4%). El VEO es el único CANDIDATO sin verificar (materiales del T2 a adjusted).
 *  `labSec` = seguridad del sistema del laboratorio (null = sin cargar → banda alta, ×1). */
export function costeInvencion(
  lab: Facility | null,
  ir: IndustryRigs | null,
  labIdx: Record<string, number> | null,
  veoInv: number,
  labSec: number | null,
) {
  if (!lab || !ir || labIdx?.invention == null || veoInv <= 0) return null;
  const ctb = veoInv * 0.02;
  const band = labSec != null ? secBand(labSec) : "hi";
  // Solo cuentan los rigs de laboratorio que dan bono de coste.
  const f = factorRigsLab(lab.rigs, ir, band, "cost");
  const sd = lab.type_id != null ? ir.structures[String(lab.type_id)] : null;
  const brutoTotal = ctb * labIdx.invention * f * (sd?.cost ?? 1);
  // Impuesto de INVENCIÓN: el fixture de RoGiz7 destapó un laboratorio que cobra 1 % inventando
  // y 0 % en ME/TE, así que el general no siempre vale. `taxFor` cae al general si no se declaró.
  const taxes = ctb * ((taxFor(lab, "invention") ?? 0) / 100 + CCS_SURCHARGE);
  // Desglose para el tooltip: espejo del tooltip del juego, para cazar desviaciones al vuelo.
  return {
    total: brutoTotal + taxes,
    ctb,
    idx: labIdx.invention,
    rigF: f,
    strF: sd?.cost ?? 1,
    strKnown: sd != null,
    taxes,
    nRigs: lab.rigs.length,
  };
}

/** Tiempo por intento, en segundos SIN redondear: base × (1 − 3%·Advanced Industry) × rigs de
 *  tiempo × estructura. Verificado al segundo contra el fixture (15900×0,85×0,496×0,70 = 1:18:12).
 *  Implantes no contemplados (el juego los mete en la misma línea de skills). */
export function tiempoInvencion(
  act: BpAct,
  lab: Facility | null,
  ir: IndustryRigs | null,
  labSec: number | null,
  lvls: Map<number, number>,
): number | null {
  if (!lab || !ir) return null;
  const band = labSec != null ? secBand(labSec) : "hi";
  const f = factorRigsLab(lab.rigs, ir, band, "time");
  const sd = lab.type_id != null ? ir.structures[String(lab.type_id)] : null;
  const ai = lvls.get(ADV_INDUSTRY_SKILL) ?? 0;
  return act.t * (1 - 0.03 * ai) * f * (sd?.time ?? 1);
}

/** Niveles que entran en la probabilidad: la suma de las skills de ENCRIPTACIÓN y la de las
 *  CIENCIAS. Generalizado: 1 encriptación + N ciencias (102 invenciones del catálogo no siguen el
 *  1+2 exacto). `nivel` = el nivel de cada skill (del simulador, o del personaje). */
export function nivelesInvencion(
  skIds: number[],
  encSet: Set<number>,
  nivel: (s: number) => number,
): { encLvl: number; sciSum: number } {
  const encLvl = skIds.filter((s) => encSet.has(s)).reduce((a, s) => a + nivel(s), 0);
  const sciSum = skIds.filter((s) => !encSet.has(s)).reduce((a, s) => a + nivel(s), 0);
  return { encLvl, sciSum };
}

/** Lo que cuestan los datacores de UN intento a mercado, y si falta el precio de alguno. */
export function costeDatacores(
  ins: [number, number][] | undefined,
  prices: Map<number, number>,
): { attemptBase: number; missingPrice: boolean } {
  const attemptBase = (ins ?? []).reduce((a, [tid, q]) => a + q * (prices.get(tid) ?? 0), 0);
  const missingPrice = (ins ?? []).some(([tid]) => prices.get(tid) == null);
  return { attemptBase, missingPrice };
}

/** Una fila de decryptor (o «sin decryptor», con id null y multiplicadores neutros). */
export type FilaDecryptor = { id: number | null; prob: number; me: number; te: number; runs: number };
export type ContextoDecryptor = {
  baseProb: number;
  baseRuns: number;
  encLvl: number;
  sciSum: number;
  attemptBase: number;
  prices: Map<number, number>;
  /** Tasa del job por intento (0 si no se sabe: sin laboratorio). */
  feeTotal: number;
};

/** Probabilidad, coste por intento y runs del BPC de una fila de decryptor. La tasa del job entra
 *  en TODOS los intentos por igual (no cambia el ranking entre decryptors, sí el número honesto). */
export function cuentaDecryptor(r: FilaDecryptor, c: ContextoDecryptor) {
  const p = inventionProb(c.baseProb, c.encLvl, c.sciSum, r.prob);
  const attempt = c.attemptBase + (r.id != null ? (c.prices.get(r.id) ?? 0) : 0) + c.feeTotal;
  const runs = c.baseRuns + r.runs;
  return { p, attempt, runs };
}

/** Coste por run del BPC resultante (Infinity si la fila no puede dar nada). */
export function costePorRun(r: FilaDecryptor, c: ContextoDecryptor): number {
  const { p, attempt, runs } = cuentaDecryptor(r, c);
  return p > 0 && runs > 0 ? attempt / (p * runs) : Infinity;
}

/** La mejor fila por coste/run (solo comparable si hay precios). Con empate gana la primera. */
export function mejorDecryptor<T extends FilaDecryptor>(rows: T[], c: ContextoDecryptor): T {
  return rows.reduce((a, b) => (costePorRun(b, c) < costePorRun(a, c) ? b : a), rows[0]);
}

/** CADENA HACIA ATRÁS: «quiero N unidades T2» → BPCs → intentos → RUNS DE BPC T1 A COPIAR.
 *  La regla la fija la documentación oficial: «se utilizará UNA iteración de producción con
 *  licencia por cada iteración de invención, independientemente de si el trabajo tiene éxito o
 *  no» → un intento = una RUN del BPC T1 (no la copia entera), y se gasta aunque falle.
 *  Todo esto es ESPERANZA, no promesa. `null` si la fila no puede dar nada. */
export function cadenaT2(
  want: number,
  p: number,
  runsPorBpc: number,
  porRun: number,
): { porBpc: number; bpcs: number; intentos: number } | null {
  const porBpc = runsPorBpc * porRun;
  if (!(p > 0) || porBpc <= 0) return null;
  const bpcs = Math.ceil(want / porBpc);
  const intentos = Math.ceil(bpcs / p);
  return { porBpc, bpcs, intentos };
}

/** Qué comprar/transportar en el modo invención: los datacores que faltan contra el stock que
 *  manda (el de la instalación si se conoce), con su ISK a mercado y sus m³. */
export function datacoresQueFaltan(
  ins: [number, number][] | undefined,
  stock: Map<number, number>,
  prices: Map<number, number>,
  vols: Map<number, number>,
) {
  let isk = 0;
  let m3 = 0;
  const missing = (ins ?? [])
    .map(([tid, q]) => ({ tid, q, miss: Math.max(0, q - (stock.get(tid) ?? 0)) }))
    .filter((x) => x.miss > 0);
  for (const x of missing) {
    isk += x.miss * (prices.get(x.tid) ?? 0);
    m3 += x.miss * (vols.get(x.tid) ?? 0);
  }
  return { missing, isk, m3 };
}

/** Coste y tiempo del trabajo de COPIA.
 *
 *  ⚠️ La copia NO usa la fórmula de fabricación: es un «trabajo de ciencia» y comparte fórmula
 *  con la INVENCIÓN — con su capa CTB del 2 %. VERIFICADO AL ISK contra el juego (Apostle
 *  Blueprint, 1 copia × 1 run, un Sotiyo laboratorio en seguridad nula que cobra 0 % copiando):
 *
 *      VEO 2.853.005.600 → CTB 2 % = 57.060.112
 *      bruto = CTB × índice(copying) 14,0107 % = 7.994.500
 *      × rig 0,748 × estructura 0,95 = 5.680.891   (el juego TRUNCA, no redondea)
 *      + CCS 4 % DEL CTB = 2.282.404
 *      = 7.963.295  ✓ clavado
 *
 *  El impuesto de centro ni salía en su tooltip porque ese lab cobra 0 % en copia — la prueba en
 *  vivo de que el impuesto por actividad hacía falta.
 *
 *  El VEO es un CANDIDATO (materiales de 1 run del propio plano a `adjusted`), igual que lo fue
 *  el de invención hasta que se contrastó: se enseña para compararlo con el tooltip. Y su escala
 *  con varias copias/runs está SIN verificar — el fixture era de 1×1.
 *
 *  `copyT` = tiempo base de copia POR RUN copiada (el `c` del SDE). Verificado con el fixture del
 *  Apostle: 1 copia × 1 run usó exactamente los 1.600.000 s del SDE. La documentación lo confirma —
 *  «la duración se calcula en función del número TOTAL de producciones con licencia».
 *
 *  Skills: el MÁXIMO de cada skill entre todos tus personajes, cada una por su lado (puede juntar
 *  la Science de uno con la Advanced Industry de otro) y sin mirar requisitos. Comportamiento de
 *  hoy, distinto del de reacción; no se ha unificado. Sin personajes cargados, nivel 0. */
export function costeCopia(a: {
  copyT: number;
  act: BpAct | undefined;
  adj: Map<number, number>;
  copies: number;
  runsPerCopy: number;
  buildChars: { levels: Record<number, number> }[] | null;
  st: Facility | null;
  ir: IndustryRigs | null;
  /** Seguridad del sistema de la ficha (null = sin cargar → banda alta, ×1). */
  sec: number | null;
  /** Índice de COPIA del sistema de la instalación. ESI lo llama `copying`. */
  labIdxCopy: number | null;
}) {
  const { copyT, act, adj, copies, runsPerCopy, buildChars, st, ir, labIdxCopy } = a;
  if (!copyT || !act) return null;
  const totalRuns = Math.max(1, copies) * Math.max(1, runsPerCopy);
  // VEO por run con licencia, y el total escalado por ellas. La escala con las runs es la
  // hipótesis coherente con lo ÚNICO verificado: el TIEMPO escala exactamente con las runs
  // totales (fixture Antimatter Charge L: 1×1 = 459 s, 10×10 = 45.900 s, ×100 clavado). El
  // coste con varias runs sigue sin contrastar — el fixture del Apostle era de 1×1.
  const veoRun = act.in.reduce((a, [tid, q]) => a + q * (adj.get(tid) ?? 0), 0);
  const veo = veoRun * totalRuns;
  const lvls = new Map<number, number>();
  for (const c of buildChars ?? [])
    for (const [k, v] of Object.entries(c.levels))
      lvls.set(Number(k), Math.max(lvls.get(Number(k)) ?? 0, v));
  // Skills de copia: Science −5 %/nivel × Advanced Industry −3 %/nivel (0,75 × 0,85 = el
  // «−36,3 %» que enseñó el juego con ambas a V).
  const skillF =
    (1 - 0.05 * (lvls.get(SCIENCE_SKILL) ?? 0)) * (1 - 0.03 * (lvls.get(ADV_INDUSTRY_SKILL) ?? 0));
  const sd = st?.type_id != null ? ir?.structures[String(st.type_id)] : null;
  const band = a.sec != null ? secBand(a.sec) : "hi";
  // Rigs de LABORATORIO: los que no tocan material (mat 0) y sí coste o tiempo. Aplican sin
  // filtro de producto, igual que en invención.
  const rigCost = factorRigsLab(st?.rigs ?? [], ir, band, "cost");
  const rigTime = factorRigsLab(st?.rigs ?? [], ir, band, "time");
  const time = copyT * totalRuns * skillF * rigTime * (sd?.time ?? 1);
  const index = st?.has_lab ? (labIdxCopy ?? null) : null;
  if (index == null) return { veo, totalRuns, time, index: null as number | null };
  const ctb = veo * 0.02;
  const bruto = Math.trunc(ctb * index * rigCost * (sd?.cost ?? 1));
  const tax = ctb * ((taxFor(st!, "copy") ?? 0) / 100);
  const ccs = ctb * CCS_SURCHARGE;
  return { veo, totalRuns, time, index, ctb, bruto, tax, ccs, total: bruto + tax + ccs };
}
