// Fabricación — la CUENTA de fabricar, fuera de la pantalla (fase 0 de Fabricación).
//
// Puro: sin React, sin invoke, sin localStorage, sin Date.now(), sin tr(). Recibe datos y devuelve
// números. Todo lo de aquí vivía dentro de `industry.tsx` y se movió CORTANDO Y PEGANDO: ni una
// multiplicación reordenada, ni un `ceil` cambiado por un `round`. Lo comprueba
// `scripts/verificar_fabricacion.mjs` de dos formas: con los casos contrastados con el juego, y
// comparando cada función con el código de `aeb3fb3` (antes de moverla) sobre miles de entradas.
//
// ⚠️ Nada se devuelve redondeado: el redondeo lo hace la pantalla al pintar (fmtIsk, fmtSp). Un
//   módulo que redondeara cambiaría cifras (1.133,26 s no es 1.133 s, y 458,99… s con un `floor`
//   daría 458 donde el juego dice 459).

/** public/bp_tree.json — categoría y grupo de INVENTARIO del PRODUCTO de cada blueprint, con
 *  nombres ES/EN del SDE. Es la jerarquía que usa el cliente de EVE en su ventana de planos.
 *  (El árbol de MERCADO de planos NO vale: mete los supercarriers dentro de "Carriers" — la Nyx
 *  salía como portanave. Cazado por RoGiz7 y verificado en EVE Ref.) */
export type BpTree = {
  bp: Record<string, [number, number]>; // blueprintTypeID → [categoríaID, grupoID]
  cat: Record<string, { es: string; en: string }>;
  grp: Record<string, { es: string; en: string }>;
};

/** public/bp_industry.json (R3): actividad → tiempo, insumos [[tid,qty]], producto, skills.
 *  En invención (`i`) el out lleva [bpT2, runs, probabilidad] y `sk` las skills [[id, nivel]]. */
export type BpAct = { t: number; in: [number, number][]; out: number[][]; sk?: [number, number][] };
export type BpIndustry = Record<
  string,
  {
    m?: BpAct;
    i?: BpAct;
    r?: BpAct;
    c?: number;
    max?: number;
    /** `1` = plano NO publicado en el SDE: existe en los datos pero no en el juego. Se conserva
     *  para que la biblioteca resuelva el tuyo si lo tienes (hay 204 objetos publicados cuya única
     *  receta es un plano así), pero NUNCA entra en los índices producto→plano del árbol: uno de
     *  ellos, el «Test Reaction Blueprint», traía números falsos del mismo producto que la fórmula
     *  buena y habría envenenado una cadena entera sin dar error. */
    np?: number;
  }
>;

/** public/industry_rigs.json (SDE): bonos de industria de las estructuras Upwell y de sus rigs.
 *  Estructura: FACTORES ya listos (0.99 = −1 %). Rig: % BASE negativo, a multiplicar por la
 *  seguridad. `scopes` = los alcances del rig, del nombre de sus efectos del SDE (p. ej.
 *  "AllShipManufacture"): dicen a qué aplica. Son VARIOS a propósito — el 43705 tiene cuatro. */
export type IndustryRigs = {
  /** Grupos donde ENTRA la Standup Manufacturing Plant I, leídos de sus propios `canFitShipGroupNN`:
   *  1657 Citadel · 1404 Engineering Complex · 1406 Refinery. Fuera de ahí no se fabrica, punto. */
  mfg_groups: number[];
  /** Grupos donde entran los reactores Standup (Composite/Hybrid/Biochemical), de sus propios
   *  `canFitShipGroupNN`: solo 1406 Refinery. Reaccionar fuera de ahí no existe. */
  reaction_groups?: number[];
  /** Toda estructura publicada → su grupo. Sirve para descartar las que no pueden fabricar. */
  kinds: Record<string, { n: { es: string; en: string }; g: number; gn: string }>;
  structures: Record<
    string,
    {
      n: { es: string; en: string };
      mat: number | null;
      cost: number | null;
      time: number | null;
      slots: number;
      size: number;
      /** Bono de REACCIÓN de la estructura. Hoy solo existe `time`, y solo lo tiene la Tatara
       *  (0.75 = −25 %). NO hay bono de coste ni de material de reacción en ninguna. */
      react?: { time?: number };
    }
  >;
  rigs: Record<
    string,
    {
      n: { es: string; en: string };
      mat: number;
      time: number;
      cost: number;
      sec: { hi?: number; low?: number; null?: number };
      size: number;
      scopes: string[];
      /** F1d — mapeo rig→producto del CLIENTE (Hoboleaks, extract_rig_targets.py): categorías y
       *  grupos de producto a los que aplica el bono de MATERIAL. Validado por triple vía:
       *  Hoboleaks = EVE Ref = fixture real del Bantam (37181 ON [6,32] · 43705 OFF para naves).
       *  Sin `aff` (outposts) se cae al fallback por nombre de efecto (SCOPE_CAT). */
      aff?: { c: number[]; g: number[] };
      /** F-REACCIONES — bonos de reacción, en atributos DISTINTOS de los de fabricación
       *  (RefRigMatBonus/RefRigTimeBonus). **No existe rig de coste de reacción.** Y su `sec`
       *  vale null ×1.1, no ×2.1: usar el de fabricación duplicaría el bono. */
      react?: { mat?: number; time?: number };
      /** `disallowInHighSec` del SDE: reaccionar en highsec no se puede. */
      no_hi?: boolean;
    }
  >;
  /** Procedencia del mapeo `aff` (revisión del cliente y timestamp de Hoboleaks). */
  aff_meta?: { source: string; revision: number; timestamp: string };
};

/** Ficha de instalación (tabla `facility`). Es el registro del fabricante: idea de RoGiz7, y nace de
 *  un hecho concreto — los rigs y los servicios de una estructura NO se ven in-game si no eres
 *  Director, y ESI tampoco los da. Así que no hay nada que deducir: lo declara quien lo sabe.
 *  Aquí NO se guardan porcentajes; los bonos se derivan del SDE con `type_id` y `rigs` al calcular. */
export type Facility = {
  id: number;
  structure_id: number | null;
  name: string;
  system_id: number;
  type_id: number | null;
  has_mfg: boolean;
  /** ¿Laboratorio Standup (invención/copia/investigación ME-TE)? Lo declara el usuario, como has_mfg. */
  has_lab: boolean;
  /** ¿Reactor Standup? Solo cabe en refinerías (grupo 1406 del SDE), y esas no fabrican. */
  has_reactor: boolean;
  rigs: number[];
  /** Impuesto del centro en %. `null` = no lo has declarado · `0` = declaraste que no cobra nada.
   *  No son lo mismo: con el 0 declarado la ficha está COMPLETA. */
  tax: number | null;
  /** Impuesto POR ACTIVIDAD (JSON). Vacío = usa `tax` para todo, como hasta ahora.
   *  Existe porque el juego lo configura así: un laboratorio puede cobrar 1 % inventando y 0 % en
   *  ME/TE, y una refinería lista TRES impuestos de reacción (compuestas/bioquímicas/híbridas).
   *  Claves: mfg · invention · copy · me · te · reaction_comp · reaction_bio · reaction_hyb. */
  tax_by_activity: string;
  /** Módulos Standup declarados (JSON con typeIDs). NO manda en los cálculos: de él se DERIVAN
   *  las tres casillas, que siguen siendo la fuente. Vacío = ficha de siempre, sin cambios. */
  services: string;
  eligible: boolean;
  source: string; // 'esi' descubierta · 'manual' escrita a mano
  notes: string | null;
};

/** Actividades con impuesto propio en las Upwell. El orden es el de la ficha. */
export const TAX_ACTS = [
  { k: "mfg", label: "Fabricación" },
  { k: "invention", label: "Invención" },
  { k: "copy", label: "Copia" },
  { k: "me", label: "Investigación ME" },
  { k: "te", label: "Investigación TE" },
  { k: "reaction_comp", label: "Reacciones compuestas" },
  { k: "reaction_bio", label: "Reacciones bioquímicas" },
  { k: "reaction_hyb", label: "Reacciones híbridas" },
] as const;
export type TaxAct = (typeof TAX_ACTS)[number]["k"];

/** Impuesto de UNA actividad: el declarado por actividad si existe, si no el `tax` general.
 *  Devuelve `null` si no hay ninguno de los dos — que NO es lo mismo que 0 (ver `tax`). */
export function taxFor(f: { tax: number | null; tax_by_activity?: string }, act: TaxAct): number | null {
  if (f.tax_by_activity) {
    try {
      const v = (JSON.parse(f.tax_by_activity) as Record<string, unknown>)[act];
      if (typeof v === "number" && Number.isFinite(v)) return v;
    } catch {
      // JSON corrupto: no rompemos la vista, caemos al impuesto general.
    }
  }
  return f.tax;
}

/** Recargo de la CCS: 4 % del VEO, global del juego y NO configurable (verificado: 11.196 de 279.893). */
export const CCS_SURCHARGE = 0.04;

/** A qué CATEGORÍA de producto aplica cada alcance de rig. **Solo los que podemos afirmar.**
 *  `AllShipManufacture` → Nave está VERIFICADO con el fixture (Bantam, categoría 6 → 20.307 exactos).
 *  Los que no están aquí (los de tamaño concreto: Small/Medium/Large/Cap, componentes…) se marcan
 *  «sin mapear» y NO se aplican: preferimos quedarnos cortos y decirlo, a inventar un bono. */
export const SCOPE_CAT: Record<string, number[]> = {
  AllShipManufacture: [6], // Nave
  EquipmentManufacture: [7], // Módulo
  AmmoManufacture: [8], // Carga
  DroneManufacture: [18, 87], // Dron y Caza
  StructureManufacture: [65], // Estructura
};

/** Advanced Industry (−3% de tiempo por nivel): la parte de skills del tiempo de invención. */
export const ADV_INDUSTRY_SKILL = 3388;
/** Industry (−4% de tiempo de fabricación por nivel). Factores VERIFICADOS contra el fixture del
 *  Bantam: Industry V × Advanced Industry V = 0,80 × 0,85 = 0,68 (multiplicativos). */
export const INDUSTRY_SKILL = 3380;
/** Science (−5 % de tiempo por nivel en los trabajos de ciencia: copia e investigación).
 *  Verificado con el fixture del Apostle: Science V × Advanced Industry V = 0,75 × 0,85 = 0,6375,
 *  que es el «−36,3 %» que enseñó el juego. */
export const SCIENCE_SKILL = 3402;
/** Reactions (45746): −4 % de tiempo de reacción por nivel. Verificado contra el fixture del
 *  Tatara — el juego enseñó «Habilidades e implantes −20,0 %», que es exactamente el nivel V. */
export const REACTIONS_SKILL = 45746;

/** Factor de skills del tiempo de FABRICAR de un personaje: Industry (−4 %/nivel) × Advanced
 *  Industry (−3 %/nivel). Multiplicativos, no suma: verificado con el fixture del Bantam (0,68 con
 *  las dos a V; sumadas darían 0,65 y 1.083 s en vez de 1.133). Antes estaba escrito dos veces —
 *  aquí y en `pedidosCalendario.ts` — con la misma expresión; ahora vive solo aquí. */
export function skillFactor(c: { levels: Record<number, number> }): number {
  return (1 - 0.04 * (c.levels[INDUSTRY_SKILL] ?? 0)) * (1 - 0.03 * (c.levels[ADV_INDUSTRY_SKILL] ?? 0));
}

/** Multiplicador del rig según la seguridad. Los valores viven en el propio rig (`sec`), pero la
 *  BANDA se decide con la seguridad REDONDEADA a un decimal: un sistema a −0,29 cuenta como −0,3. */
export function secBand(sec: number): "hi" | "low" | "null" {
  const disp = Math.round(sec * 10) / 10;
  return disp >= 0.5 ? "hi" : disp >= 0.1 ? "low" : "null";
}

/** Bonos de la instalación ya resueltos desde el dato, listos para el cálculo. */
export type Bonos = {
  /** Factor de material de la estructura (0.99 = −1 %). 1 = sin bono (p. ej. un Fortizar). */
  strMat: number;
  /** Factor de coste del trabajo de la estructura (0.95 = −5 %). */
  strCost: number;
  /** Rigs de la ficha con su estado para ESTE producto. */
  rigs: { id: number; name: string; mat: number; eff: number; state: "on" | "off" | "unmapped" }[];
};

/** Factor de material VERIFICADO contra el juego (fixture Bantam ME10 en Sotiyo nullsec):
 *  (1−ME) × factor_estructura × Π(1 + rig_base×mult_seguridad/100) de los rigs que APLICAN.
 *  Todo sale del SDE: el 0.99 del Sotiyo, el −2,4 del rig y el ×2,1 del nullsec. Nada a mano.
 *  ⚠️ Nunca usar el % que muestra EVE: viene redondeado (−5,0 % cuando es −5,04 %) y miente. */
export function matFactor(me: number, b: Bonos | null): number {
  let f = 1 - me / 100;
  if (!b) return f;
  f *= b.strMat;
  for (const r of b.rigs) if (r.state === "on") f *= 1 + r.eff / 100;
  return f;
}

/** Cantidad real que pide EVE. `ceil`, con el mínimo de 1 por carrera. */
export function matQty(base: number, runs: number, factor: number): number {
  return Math.max(runs, Math.ceil(base * runs * factor));
}

/** F1d — bonos de FABRICACIÓN de una ficha, por producto (categoría + grupo). Sacado del BomPanel
 *  el 2026-10-19 para que Pedidos calcule con EXACTAMENTE la misma lógica verificada contra el
 *  juego, sin copiarla. `sec` = seguridad del sistema de la ficha (null = no se sabe → banda hi,
 *  como hacía el panel). Devuelve null si la ficha no tiene planta de fabricación.
 *  Comportamiento de hoy, probado: con `cat`/`grp` nulos (bp_tree sin cargar) ningún rig con `aff`
 *  aplica — la cuenta sale sin rigs, no con todos (al revés que en reacción, ver fabReaccion.ts). */
export function makeBonosFor(
  st: Facility | null,
  ir: IndustryRigs | null,
  sec: number | null,
  es: boolean,
): ((cat: number | null, grp: number | null) => Bonos) | null {
  // Sin planta de fabricación declarada (🏭) los bonos de fabricar no aplican: la ficha puede
  // ser un laboratorio puro. La invención va aparte, con su propio bloque.
  if (!st || !st.has_mfg || !ir) return null;
  const sd = st.type_id != null ? ir.structures[String(st.type_id)] : null;
  const band = sec != null ? secBand(sec) : "hi";
  return (cat: number | null, grp: number | null): Bonos => {
    const rigs = st.rigs.map((id) => {
      const r = ir.rigs[String(id)];
      if (!r) return { id, name: `#${id}`, mat: 0, eff: 0, state: "unmapped" as const };
      const eff = r.mat * (r.sec[band] ?? 1);
      // Decidir si el rig aplica a ESTE producto. Dos vías, por orden de calidad del dato:
      //   1) `aff` (SDE oficial desde el 2026-08-11, antes Hoboleaks; es la tabla con la que
      //      decide el SERVIDOR): categorías + grupos.
      //      Con aff el veredicto es BINARIO (on/off): ya no existe «unmapped» para estos rigs.
      //   2) Fallback por nombre de efecto (SCOPE_CAT), para rigs sin aff — con sus tres estados
      //      de siempre (on / off afirmado / unmapped que no aplicamos y decimos).
      let state: "on" | "off" | "unmapped";
      if (r.aff) {
        const cubre =
          (cat != null && r.aff.c.includes(cat)) || (grp != null && r.aff.g.includes(grp));
        state = cubre ? "on" : "off";
      } else {
        const conocidos = r.scopes.filter((s) => SCOPE_CAT[s]);
        const cubre = cat != null && conocidos.some((s) => SCOPE_CAT[s].includes(cat));
        state = cubre
          ? "on"
          : conocidos.length < r.scopes.length || r.scopes.length === 0
            ? "unmapped"
            : "off";
      }
      return { id, name: es ? r.n.es : r.n.en, mat: r.mat, eff, state };
    });
    // Fortizar y compañía no tienen bono de material: `null` = sin bono (factor 1), NO cero.
    return { strMat: sd?.mat ?? 1, strCost: sd?.cost ?? 1, rigs };
  };
}

/** P3 de Pedidos — factor de TIEMPO de fabricación de una ficha, por producto (categoría + grupo).
 *  Fórmula verificada en F1 contra el juego (fixture Bantam en Sotiyo de null, 18:53 al segundo):
 *  t = t_base × runs × (1 − TE/100) × skills × Π(1 + rig_tiempo × seguridad / 100) × estructura.
 *  Esto devuelve la parte de la INSTALACIÓN (rigs que aplican a ese producto × estructura); TE y
 *  skills los pone quien llama. Qué rig aplica se decide con el mismo `aff` que el material.
 *  Sin ficha o sin planta → 1 (sin bonos), que es lo honesto: no se inventa una estructura. */
export function makeTimeFor(
  st: Facility | null,
  ir: IndustryRigs | null,
  sec: number | null,
): (cat: number | null, grp: number | null) => number {
  if (!st || !st.has_mfg || !ir) return () => 1;
  const sd = st.type_id != null ? ir.structures[String(st.type_id)] : null;
  const band = sec != null ? secBand(sec) : "hi";
  return (cat, grp) => {
    let f = sd?.time ?? 1;
    for (const id of st.rigs) {
      const r = ir.rigs[String(id)];
      if (!r || !r.time) continue;
      const aplica = r.aff
        ? (cat != null && r.aff.c.includes(cat)) || (grp != null && r.aff.g.includes(grp))
        : cat != null && r.scopes.some((sc) => SCOPE_CAT[sc]?.includes(cat));
      if (aplica) f *= 1 + (r.time * (r.sec[band] ?? 1)) / 100;
    }
    return f;
  };
}

/** producto → blueprint que lo fabrica (para saber qué material es a su vez fabricable).
 *  Lo usan el árbol de Industria y el plan de Pedidos: era la misma cuenta escrita dos veces. */
export function planoPorProducto(ind: BpIndustry | null): Map<number, string> {
  const m = new Map<number, string>();
  for (const [bid, v] of Object.entries(ind ?? {})) {
    // Los planos sin publicar (`np`) siguen en el catálogo para que la biblioteca resuelva el
    // tuyo si lo tienes, pero NO pueden ser una rama del árbol: no existen en el juego, y uno
    // de ellos traía números falsos. Que un material salga «fabricable» por un plano que nadie
    // puede conseguir es peor que decir «cómpralo».
    if (v.np) continue;
    const out = v.m?.out?.[0]?.[0];
    if (out != null) m.set(out, bid);
  }
  return m;
}

/** F1d — TODOS los typeIDs alcanzables desde este plano (a cualquier profundidad): el universo
 *  de materiales del árbol, para pedir precios y adjusted de una vez (lecturas locales, sin red). */
export function tiposDelArbol(
  ind: BpIndustry | null,
  bpId: number,
  bpByProduct: Map<number, string>,
): Set<number> {
  const s = new Set<number>();
  if (!ind) return s;
  const seen = new Set<string>();
  const rec = (bpId: string) => {
    if (seen.has(bpId)) return;
    seen.add(bpId);
    const a = ind[bpId]?.m;
    if (!a) return;
    for (const [tid] of a.in) {
      s.add(tid);
      const sb = bpByProduct.get(tid);
      if (sb) rec(sb);
    }
  };
  rec(String(bpId));
  // Una FÓRMULA de reacción no tiene actividad `m`, así que el recorrido de arriba salía sin
  // añadir nada y el VEO se quedaba en 0 (no había adjusted_price de sus materiales). Sus
  // entradas se piden aparte.
  for (const [tid] of ind[String(bpId)]?.r?.in ?? []) s.add(tid);
  return s;
}

/** Una fila del árbol de materiales de fabricar. */
export type FilaArbol = {
  tid: number;
  qty: number;
  depth: number;
  subBp: string | null;
  /** ME usado para calcular los hijos de este nodo (null = no tienes el plano → estimado a 0). */
  childMe: number | null;
};

/** F1a — el árbol de materiales de fabricar `runs` del plano `bpId`, con TU ME y los bonos de TU
 *  instalación. Lo desplegado (`open`) baja un nivel; lo demás es hoja. */
export function arbolFabricar(a: {
  ind: BpIndustry | null;
  bpId: number;
  runs: number;
  /** Tu MEJOR ME por blueprint (si tienes varias copias del mismo plano). */
  meOf: Map<number, number>;
  tree: BpTree | null;
  bonosFor: ((cat: number | null, grp: number | null) => Bonos) | null;
  open: Set<number>;
  bpByProduct: Map<number, string>;
}): FilaArbol[] {
  const { ind, runs, meOf, tree, bonosFor, open, bpByProduct } = a;
  const out: FilaArbol[] = [];
  if (!ind) return out;
  const walk = (bpId: string, n: number, depth: number) => {
    const act = ind[bpId]?.m;
    if (!act) return;
    const me = meOf.get(Number(bpId));
    // F1d: los bonos se juzgan con el producto de ESTE plano (cada nodo el suyo), no con el de
    // la raíz. Un rig de componentes debe aplicar al subárbol de componentes de una nave, y el
    // de naves no debe tocar los componentes.
    const [c, g] = tree?.bp[bpId] ?? [null, null];
    const f = matFactor(me ?? 0, bonosFor ? bonosFor(c, g) : null);
    for (const [tid, base] of act.in) {
      const qty = matQty(base, n, f);
      const sb = bpByProduct.get(tid) ?? null;
      const childMe = sb ? (meOf.get(Number(sb)) ?? null) : null;
      out.push({ tid, qty, depth, subBp: sb, childMe });
      if (sb && open.has(tid)) {
        const outQty = ind[sb]?.m?.out?.[0]?.[1] ?? 1;
        walk(sb, Math.ceil(qty / outQty), depth + 1);
      }
    }
  };
  walk(String(a.bpId), runs, 0);
  return out;
}

/** --- F1b: coste del trabajo de FABRICAR, con la fórmula VERIFICADA al ISK contra el juego ---
 *  El VEO usa las cantidades BASE del blueprint (NO las de tras-ME) y el `adjusted_price`.
 *  Fixture Bantam: 279.893 × 0,0998 = 27.938 → −5% = 26.541 · +1% VEO = 2.799 · +4% VEO = 11.196
 *  → 40.536. Ojo al orden: la bonificación de estructura va sobre el BRUTO; los impuestos, sobre
 *  el VEO. `bonos` = los del producto RAÍZ (de ellos solo se usa la estructura). */
export function costeFabricar(
  act: BpAct | undefined,
  adj: Map<number, number>,
  runs: number,
  st: Facility | null,
  idx: Record<string, number> | null,
  bonos: Bonos | null,
) {
  if (!act) return null;
  let veo = 0;
  let faltan = 0;
  for (const [tid, base] of act.in) {
    const p = adj.get(tid);
    if (p == null) faltan++;
    veo += base * runs * (p ?? 0);
  }
  // Sin planta declarada no hay job de fabricación que costear en esa estructura.
  const index = st?.has_mfg ? (idx?.manufacturing ?? null) : null;
  if (index == null) return { veo, faltan, index: null as number | null };
  const bruto = veo * index;
  // La bonificación de coste de la estructura sale del SDE (Sotiyo 0.95) y va sobre el BRUTO.
  const brutoTotal = bruto * (bonos?.strCost ?? 1);
  // El impuesto lo pone el dueño: ni ESI ni SDE lo saben. Se pide el de FABRICACIÓN, que puede
  // ser distinto del general (el juego lo configura por actividad); si no está declarado aparte,
  // `taxFor` cae al general y todo sigue como siempre.
  const tax = veo * ((st ? taxFor(st, "mfg") ?? 0 : 0) / 100);
  const ccs = veo * CCS_SURCHARGE;
  return { veo, faltan, index, bruto, brutoTotal, tax, ccs, total: brutoTotal + tax + ccs };
}

/** F1d — coste de FABRICAR una unidad de un material fabricable, para el build-vs-buy por nodo:
 *  sus materiales (un nivel, valorados a MERCADO) + la tasa de su job (VEO×índice×bonif + centro
 *  + CCS), entre las unidades que salen por carrera. Decisión v1 a propósito: los hijos se valoran
 *  a mercado (no se optimiza el árbol entero recursivamente) y se dice — esperanza ≠ promesa.
 *  `est` = true si falta algún precio o no tienes el plano (ME 0 estimado).
 *
 *  ⚠️ NO es la misma tasa que `costeFabricar`, y se dejó así a propósito en la fase 0 (sacar la
 *  cuenta sin cambiar ninguna cifra). Dos diferencias, vistas y NO arregladas:
 *    · el impuesto es `st.tax`, el GENERAL, no `taxFor(st, "mfg")`: con un impuesto de fabricación
 *      declarado distinto del general, el veredicto 🔧/🛒 usa otro número que el coste de arriba;
 *    · el índice se toma sin mirar si la ficha tiene planta (`?? 0`), cuando `costeFabricar` da
 *      «sin índice» en una ficha sin fabricación.
 *  Juntarlas cambiaría el veredicto: eso se decide en su fase, no aquí. */
export function costeUnidadFabricar(
  sb: string,
  c: {
    ind: BpIndustry | null;
    meOf: Map<number, number>;
    tree: BpTree | null;
    bonosFor: ((cat: number | null, grp: number | null) => Bonos) | null;
    prices: Map<number, number>;
    adj: Map<number, number>;
    idx: Record<string, number> | null;
    bonos: Bonos | null;
    st: Facility | null;
  },
): { unit: number; est: boolean } | null {
  const { ind, meOf, tree, bonosFor, prices, adj, idx, bonos, st } = c;
  const a = ind?.[sb]?.m;
  if (!a) return null;
  const outQty = a.out?.[0]?.[1] ?? 1;
  const me = meOf.get(Number(sb));
  const [cc, g] = tree?.bp[sb] ?? [null, null];
  const f = matFactor(me ?? 0, bonosFor ? bonosFor(cc, g) : null);
  let mats = 0;
  let veo = 0;
  let est = me == null;
  for (const [tid, base] of a.in) {
    const q = matQty(base, 1, f);
    const p = prices.get(tid);
    if (p == null) est = true;
    mats += q * (p ?? 0);
    veo += base * (adj.get(tid) ?? 0);
  }
  // Tasa del sub-job con TU misma instalación (índice del sistema + bonos de la ficha elegida).
  const index = idx?.manufacturing ?? 0;
  const fee =
    veo * index * (bonos?.strCost ?? 1) + veo * ((st?.tax ?? 0) / 100) + veo * CCS_SURCHARGE;
  return { unit: (mats + fee) / outQty, est };
}

/** F1d — la LISTA DE LA COMPRA según el árbol tal y como lo tienes desplegado: lo desplegado se
 *  fabrica, las hojas se compran. Agregada por tipo (el stock se descuenta UNA vez, no por fila)
 *  → total ISK a mercado y m³ a transportar (volumen reempaquetado cuando Hoboleaks lo corrige). */
export function listaCompra(
  rows: FilaArbol[],
  open: Set<number>,
  stockUsed: Map<number, number> | null,
  prices: Map<number, number>,
  vols: Map<number, number>,
) {
  const need = new Map<number, number>();
  for (const r of rows) {
    const leaf = !r.subBp || !open.has(r.tid);
    if (!leaf) continue;
    need.set(r.tid, (need.get(r.tid) ?? 0) + r.qty);
  }
  let isk = 0;
  let m3 = 0;
  let types = 0;
  let sinPrecio = 0;
  let sinVol = 0;
  for (const [tid, n] of need) {
    const miss = Math.max(0, n - (stockUsed?.get(tid) ?? 0));
    if (miss <= 0) continue;
    types++;
    const p = prices.get(tid);
    if (p == null) sinPrecio++;
    else isk += miss * p;
    const v = vols.get(tid);
    if (v == null) sinVol++;
    else m3 += miss * v;
  }
  return { types, isk, m3, sinPrecio, sinVol };
}

/** F1d — veredicto build-vs-buy de un nodo: comprar la unidad a mercado frente a fabricarla
 *  (`costeUnidadFabricar`). El % es lo que ahorras con la opción buena, sobre la mala. Estaba
 *  dentro del JSX de la tabla. `null` si falta el coste de fabricar o el precio. */
export function veredictoNodo(
  bi: { unit: number } | null,
  price: number | undefined,
): { build: boolean; pct: number } | null {
  return bi && price != null
    ? bi.unit < price
      ? { build: true, pct: (1 - bi.unit / price) * 100 }
      : { build: false, pct: (1 - price / bi.unit) * 100 }
    : null;
}
