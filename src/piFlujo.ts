/**
 * La cuenta de Planetología: lo que la red de colonias SOSTIENE sola, por tipo de producto.
 *
 * Módulo PURO: sin React, sin `invoke`, sin `tr()`. Entra lo que ya hay (colonias con su detalle de
 * ESI, esquemas, precios y la hora) y sale la cuenta entera; la pantalla solo pinta.
 * `scripts/verificar_pi.mjs` lo carga TAL CUAL.
 *
 * ## Por qué no es «salida del esquema × fábricas» (la regla vieja, hasta la 0.60.0)
 * Aquello era CAPACIDAD y en pantalla se leía como producción (reportes del 27 y 28-11):
 * - una fábrica sin insumos salía como si produjera;
 * - en una cadena P1 → P2 → P3 → P4 el mismo material se valoraba hasta cuatro veces;
 * - y (paso 0 del brief, 02-12) aunque se mire la ruta de entrada, eso NO basta: con los
 *   extractores caducados, las fábricas básicas siguen teniendo su ruta y «vendían» el 100 % del
 *   P1. La falta de insumo hay que ARRASTRARLA hacia arriba, eslabón a eslabón.
 *
 * ## La regla
 * - Extractor con programa y sin caducar: la MEDIA por hora de su programa entero (`mediaExtractor`),
 *   la misma cifra que el juego llama «Promedio por hora». ⚠️ NO `qty_per_cycle × 3600 / cycle_time`:
 *   `qty_per_cycle` es la BASE de la fórmula del cliente, no lo que sale por ciclo, y esa cuenta daba
 *   entre un 28 y un 35 % de más en programas de un día (02-12). Caducado o sin programa: 0, y
 *   cuenta como parado.
 * - Una fábrica CUENTA solo si cada insumo de su esquema tiene una ruta que entra en su pin con ese
 *   tipo. Si le falta una: 0, no gasta, y sale marcada con los insumos sin ruta. Ojo: ESI da la
 *   colonia como estaba la última vez que se abrió en el juego; «le falta una ruta» se puede
 *   afirmar, «ahora mismo está parada», no.
 * - Cada tipo se cuadra en un NODO: `oferta` = extracción + salida REAL de quien lo fabrica, y lo
 *   gastado no puede pasar de ahí. ★ El P0 se cuadra POR COLONIA (no viaja entre planetas); del P1 en adelante, en toda la red
 *   (en Global, la de todos los personajes). Ver `Nodo`.
 * - El ritmo de cada fábrica sale de un LLENADO (ver `llenar`): todas suben juntas y se quedan en
 *   el nivel en que se agota un insumo suyo. Cumple: en ningún nodo se gasta más de lo que hay;
 *   ninguna se queda por debajo del pleno sin un insumo agotado; las frenadas por el mismo nodo
 *   van al mismo nivel; y si el productor de un nodo sube, las que lo gastan suben con él.
 *   Gasta de CADA insumo `lo que pediría × ritmo`: una fábrica frenada por un insumo gasta menos
 *   de los otros, y ese sobrante puede salir de la red.
 * - `neto` = oferta − gastado, nunca negativo y con tolerancia (un resto de coma flotante no
 *   «sale»). Lo único que se valora es lo que sale.
 * - `falta` = lo que le falta a cada fábrica frenada para ir a pleno, apuntado al insumo que la
 *   frena, y marcada de raíz o arrastrada. NO se resta de nada. Con ella va lo que había guardado
 *   de ese tipo (de un P0, solo en las colonias a las que les falta). Un mismo P0 puede tener
 *   «sale» y «falta» a la vez: no se compensan.
 *
 * ⚠️ Lo que NO se hace (02-12): repartir cada insumo a pleno ritmo entre todas las que lo piden (la
 * que no podía trabajar se llevaba su parte y ese resto «salía» al lado de una frenada), ni la
 * «demanda útil» repetida hasta estabilizarse (oscilaba con un P2 a medias de sus dos P1, y
 * amortiguada dejaba «te falta» sin sentido). El llenado es exacto y termina siempre.
 *
 * ## Dos pasadas: «sostenido» y «ahora»
 * Todo lo de arriba es el SOSTENIDO: lo que la red aguanta sola a la larga. Pero hay quien juega
 * acumulando: saca el P1 de sus planetas de extracción, lo junta semanas y lo lleva a un planeta de
 * fábricas avanzadas. Con solo el sostenido, ese planeta salía a 0 («no lo produce tu red») justo
 * mientras trabaja, y eso también engaña (02-12, 11:55; corrige lo que el 02-12 se dio por
 * «aceptado a propósito»). Así que hay una segunda pasada, AHORA, que cuenta lo guardado EN la
 * colonia de cada fábrica mientras dure: se decide con el reparto del sostenido y se repite el
 * llenado con ese insumo sin frenar (ver `llenar` y `Fijo`). La falta («te falta») sale siempre del
 * sostenido. Lo que haya en otro planeta o en el hangar no cuenta: hay que llevarlo.
 */
import type { Planet, PlanetDetail, PiSchematic } from "./types";

// ---------- Entrada ----------

export type PiColoniaEntrada = {
  planet: Planet;
  /** null = sin detalle (cargando, sin permiso o sin red). La colonia sale, pero sin cuenta. */
  detalle: PlanetDetail | null;
};

// ---------- Salida ----------

/** Extracción de una colonia, agregada por producto. `tipo` null = extractor sin programa. */
export type PiExtraccion = {
  tipo: number | null;
  extractores: number;
  porHora: number;
  /** Todos los extractores de ese producto están caducados o sin programa. */
  parado: boolean;
  /** Algún extractor sin `install_time` (o sin caducidad): su ritmo es la base de ESI, no la media
   *  del programa, y va de más. La pantalla lo pone con «≈». */
  ritmoAprox: boolean;
  /** Lo que pedirían a pleno ritmo las fábricas de ESTA colonia que cuentan (0 si nadie lo gasta
   *  aquí). Con `porHora`: «El extractor da para el N % de las fábricas». */
  pideHora: number;
};

/** Las fábricas de una colonia que tienen el mismo esquema. */
export type PiGrupoFabricas = {
  esquemaId: number;
  /** typeID de lo que fabrica. */
  producto: number;
  tier: number;
  fabricas: number;
  /** Las que tienen ruta de entrada para TODOS sus insumos. Solo estas cuentan. */
  conRuta: number;
  /** Salida por hora a pleno ritmo de las que cuentan. */
  capacidadHora: number;
  /** 0 a 1. Si ninguna cuenta, 0. */
  rendimiento: number;
  /** capacidadHora × rendimiento: lo que de verdad sale de estas fábricas. */
  ritmoHora: number;
  /** El insumo que la frena: uno agotado en el que ella va arriba del todo (si son varios, primero
   *  el que no tiene oferta). null si va a pleno ritmo o si ninguna fábrica cuenta. */
  frenadoPor: number | null;
  /** El nodo de `frenadoPor` no tiene oferta: «No lo produce tu red» (si no hay guardado). */
  frenadoSinOferta: boolean;
  /** La parte de lo que necesita que le llega de verdad (0 a 1): «Le llega el N %». */
  llega: number;
  /** Insumos que no tienen ruta de entrada en alguna de sus fábricas. */
  insumosSinRuta: number[];
  /** Fábricas de este grupo sin alguna ruta de entrada (fabricas − conRuta). */
  sinRuta: number;
  /** «Ahora»: el rendimiento contando lo guardado en ESTA colonia (0 a 1). */
  rendimientoAhora: number;
  /** «Ahora»: capacidadHora × rendimientoAhora. */
  ritmoAhoraHora: number;
  /** Insumos que en «ahora» salen de lo guardado (solo si el grupo trabaja). */
  tiraDeGuardado: PiTiraDeGuardado[];
  /** Insumos con algo guardado que, a este ritmo, ya se habrá acabado: no suben el «ahora». */
  guardadoAgotado: { insumo: number; dabaParaHoras: number }[];
};

/** Un insumo que en «ahora» sale de lo guardado en la colonia. */
export type PiTiraDeGuardado = {
  insumo: number;
  /** Horas que daba lo guardado, cuando se vio la colonia, al gasto de más sobre el flujo. */
  dabaParaHoras: number;
  /** dabaParaHoras − horas desde `last_update`. Si `sinFecha`, no se descuenta nada (= dabaPara). */
  quedanHoras: number;
  /** La colonia no trae `last_update`: `quedanHoras` no descuenta lo pasado. */
  sinFecha: boolean;
};

/** Lo que una colonia produce de más que ella misma no gasta: orientación, no contabilidad. */
export type PiExcedente = {
  tipo: number;
  porHora: number;
  /** Claves de las OTRAS colonias de la vista que gastan este tipo. Vacío = nadie lo gasta. */
  vaA: string[];
};

export type PiColonia = {
  /** `${character_id}:${planet_id}`, la misma clave que el resto de la pantalla. */
  clave: string;
  planet: Planet;
  conDetalle: boolean;
  /** Horas del peor extractor (negativo o 0 = parado); null = sin extractores o sin detalle. */
  peorHoras: number | null;
  extractores: number;
  extractoresParados: number;
  /** Extractores con programa que caducan en (0, umbral] horas. */
  caducanPronto: number;
  extraccion: PiExtraccion[];
  grupos: PiGrupoFabricas[];
  /** Pins con esquema que no está en `pi_schematics.json`: no se cuentan, pero se dicen. */
  fabricasEsquemaDesconocido: number;
  excedentes: PiExcedente[];
};

/** Balance de la red para un tipo de producto. Todo por HORA salvo lo que diga «Dia». */
export type PiProducto = {
  tipo: number;
  tier: number;
  /** Oferta: extracción + salida real de las fábricas que lo producen. */
  producidoHora: number;
  /** Lo que gastan de verdad las fábricas que lo usan (ya con su rendimiento). */
  gastadoHora: number;
  /** Lo que pedirían a pleno ritmo las fábricas que cuentan. Solo informa: el reparto no sale de
   *  aquí, sale del llenado. */
  demandaHora: number;
  /** Sale de la red (> 0) o 0. Nunca negativo. En un P0, la suma de lo que SOBRA en cada colonia. */
  netoHora: number;
  /** «Te falta»: la suma, en las fábricas que este insumo frena, de lo que les falta para ir a
   *  pleno (lo que pedirían × (1 − su ritmo)). No es demanda − oferta. En un P0 no se compensa con
   *  `netoHora`, porque el P0 no viaja. */
  faltaHora: number;
  /** La falta viene de más abajo: el nodo tiene productores y alguno va frenado (falta el P1 porque
   *  falta el P0). La pantalla enseña en «Te falta» solo las de raíz. */
  faltaArrastrada: boolean;
  /** La parte de `faltaHora` que hay que TRAER DE FUERA: todo, salvo el P0 que le falta a una
   *  colonia CON algún extractor (brief, 12.2). Ese no se compra: lo explica su extractor, en su
   *  fila. Con la media buena del extractor (12.1) es lo normal en una red sana que el extractor dé
   *  menos de lo que piden sus fábricas, y contarlo aquí encendería «Te falta» para siempre.
   *  Del P1 en adelante, igual que `faltaHora`. */
  faltaFueraHora: number;
  /** Como `faltaArrastrada`, contando solo la parte de fuera. */
  faltaFueraArrastrada: boolean;
  /** faltaFueraHora × 24 × precio; null si falta de fuera y no hay precio. */
  valorFaltaFueraDia: number | null;
  /** Como `guardado`, pero de las colonias a las que les falta de fuera (en un P0, las que no
   *  tienen extractor; del P1 en adelante, igual que `guardado`). */
  guardadoFueraFalta: number;
  /** Unidades guardadas (último vistazo en el juego). Si falta y es P0: solo las de las colonias a
   *  las que les falta. Si no: las de todas las colonias de la vista. */
  guardado: number;
  /** Productos que lo gastan de verdad (rendimiento > 0). */
  seGastaEn: number[];
  /** Fábricas que lo fabricarían pero no cuentan por falta de ruta. */
  fabricasSinRuta: number;
  precio: number | null;
  /** netoHora × 24 × precio; null si sale y no hay precio. 0 si no sale. */
  valorDia: number | null;
  /** faltaHora × 24 × precio (lo que costaría comprarlo); null si falta y no hay precio. */
  valorFaltaDia: number | null;
  /** «Ahora»: lo que sale contando lo guardado. Puede ser MENOR que `netoHora` (una fábrica que
   *  tira de lo guardado gasta más de sus otros insumos). La falta no tiene «ahora»: es sostenida. */
  netoAhoraHora: number;
  valorAhoraDia: number | null;
};

export type PiTotales = {
  colonias: number;
  /** ISK/día de lo que sale, sumando solo lo que tiene precio. */
  saleValorDia: number;
  /** false = algo sale sin precio: `saleValorDia` se queda corto y la pantalla lo tiene que decir. */
  saleTodoConPrecio: boolean;
  faltaValorDia: number;
  faltaTodoConPrecio: boolean;
  /** Nº de productos con falta > 0. */
  productosQueFaltan: number;
  /** Nº de productos con falta de raíz, contando el P0 de las colonias con extractor. */
  productosQueFaltanRaiz: number;
  /** Nº de productos con falta de raíz QUE HAY QUE TRAER DE FUERA: la cifra «Te falta» (12.2). */
  productosQueFaltanFuera: number;
  /** ISK/día de lo que falta de fuera (solo lo que tiene precio). */
  faltaFueraValorDia: number;
  faltaFueraTodoConPrecio: boolean;
  extractores: number;
  extractoresParados: number;
  caducanPronto: number;
  /** El umbral de «caducan pronto» con el que se contó (horas): el rótulo lo dice. */
  umbralCaducaHoras: number;
  /** Pins de fábrica sin alguna ruta de entrada. */
  fabricasSinRuta: number;
  fabricasEsquemaDesconocido: number;
  /** «Ahora»: ISK/día de lo que sale contando lo guardado (solo lo que tiene precio). */
  ahoraValorDia: number;
  ahoraTodoConPrecio: boolean;
  /** false = algún grupo tira de lo guardado: «ahora» da otra cosa que el sostenido. */
  ahoraIgualQueSostenido: boolean;
  /** Las horas que quedan del guardado que antes se acaba; null si nadie tira de guardado. */
  ahoraDuracionMinHoras: number | null;
  /** Algún guardado del que se tira es de una colonia sin `last_update`: la duración no descuenta. */
  ahoraSinFecha: boolean;
};

export type PiFlujo = {
  colonias: PiColonia[];
  /** Todos los tipos que tocan la red, ordenados por tier y typeID. */
  productos: PiProducto[];
  totales: PiTotales;
};

// ---------- Utilidades exportadas ----------

/** Las constantes de la fórmula del extractor: `ecuDecayFactor` (atributo 1683) y `ecuNoiseFactor`
 *  (1687) del SDE, valores por defecto; ningún tipo de ECU los cambia (build 3766037).
 *  ⚠️ `scripts/extract_industry_sde.py` las lee DE AQUÍ y las compara con el SDE al regenerar: si FC
 *  las cambia, la regeneración falla en vez de dejar una media que no cuadra con el juego. */
export const ECU_DECAY = 0.012;
export const ECU_RUIDO = 0.8;

/** El ritmo de un extractor, contado como lo cuenta el cliente del juego. */
export type RitmoExtractor = {
  /** Unidades por hora, de media en el programa entero. */
  mediaHora: number;
  /** Lo que da el programa entero; null si no se puede contar (sin fechas). */
  total: number | null;
  ciclos: number | null;
  /** Sin `install_time` o sin caducidad no hay nº de ciclos: `mediaHora` es la base de ESI por
   *  hora, la cuenta vieja, que va de más. */
  aprox: boolean;
};

/**
 * La media por hora de un programa de extracción (developers.eveonline.com/docs/guides/pi/).
 * `base` es `qty_per_cycle` de ESI: NO es lo que sale en cada ciclo. Cada ciclo `i` (0 a n−1) da
 * `floor(ancho × base / (1 + t·decae) × (1 + ruido·r))`, con `t = (i + 0,5) × ancho`,
 * `ancho = cycle_time / 900` y `r` un ruido de cosenos ≥ 0; n = duración / cycle_time.
 * Comprobado contra las cifras del juego con ciclos de 15 min (cuatro programas de un día, a la
 * unidad: los casos fijos de verificar_pi.mjs). Con ciclos más largos, solo con la documentación.
 *
 * Es la media del programa ENTERO y no el ciclo de ahora: la cifra «Promedio por hora» del juego,
 * que cualquiera puede comprobar, y el almacén amortigua el pico del principio.
 */
export function mediaExtractor(
  base: number,
  cycleTime: number,
  installIso: string | null,
  expiryIso: string | null,
): RitmoExtractor {
  const ini = installIso ? Date.parse(installIso) : NaN;
  const fin = expiryIso ? Date.parse(expiryIso) : NaN;
  const n = Math.round((fin - ini) / 1000 / cycleTime);
  if (!(n >= 1)) return { mediaHora: (base * 3600) / cycleTime, total: null, ciclos: null, aprox: true };
  let total = 0;
  for (let i = 0; i < n; i++) total += cicloExtractor(base, cycleTime, i);
  return { mediaHora: total / ((n * cycleTime) / 3600), total, ciclos: n, aprox: false };
}

/**
 * Lo que da el ciclo `i` (desde 0) de un programa: LA fórmula, la única. `mediaExtractor` suma
 * estos; no hay otra copia de la cuenta.
 * Comprobado a la unidad contra la «Producción del ciclo actual» de la ventana del juego (cinco
 * programas, 02-12). ⚠️ El juego enseña como «actual» el ciclo `floor(transcurrido / cycle_time) − 1`
 * (convención de la documentación oficial): a 1 h 34 min de iniciar, el de índice 5, no el 6.
 */
export function cicloExtractor(base: number, cycleTime: number, i: number): number {
  const ancho = cycleTime / 900;
  const fase = Math.pow(base, 0.7);
  const t = (i + 0.5) * ancho;
  const decae = base / (1 + t * ECU_DECAY);
  const ruido = Math.max((Math.cos(fase + t / 12) + Math.cos(fase / 2 + t / 5) + Math.cos(t / 2)) / 3, 0);
  return Math.floor(ancho * decae * (1 + ECU_RUIDO * ruido));
}

/** ¿Es un resto de coma flotante frente a `escala`? (1e-9 relativo, con suelo de 1). */
export function esResto(x: number, escala: number): boolean {
  return Math.abs(x) <= 1e-9 * Math.max(1, Math.abs(escala));
}

/**
 * Tier de cada producto que fabrica algún esquema (P1 = 1 … P4 = 4); lo que no fabrica ninguno es
 * P0. Sale del grafo de esquemas, sin listas a mano.
 * ⚠️ Un ciclo en los esquemas es un dato roto: se LANZA, no se devuelve un tier inventado.
 */
export function tiersPi(esquemas: Readonly<Record<string, PiSchematic>>): Map<number, number> {
  const fabrica = new Map<number, PiSchematic>();
  for (const s of Object.values(esquemas)) fabrica.set(s.out[0], s);
  const memo = new Map<number, number>();
  const enCurso = new Set<number>();
  const tier = (t: number): number => {
    const m = memo.get(t);
    if (m != null) return m;
    const s = fabrica.get(t);
    if (!s) return 0;
    if (enCurso.has(t)) throw new Error(`pi_schematics: ciclo en el tipo ${t}`);
    enCurso.add(t);
    let mx = 0;
    for (const [i] of s.in) mx = Math.max(mx, tier(i));
    enCurso.delete(t);
    memo.set(t, mx + 1);
    return mx + 1;
  };
  for (const s of Object.values(esquemas)) tier(s.out[0]);
  return memo;
}

// ---------- La cuenta ----------

/** Una fábrica que cuenta, con lo que pediría y daría a pleno ritmo. Interna. */
type FabricaViva = {
  colonia: number; // índice en `colonias`
  grupo: PiGrupoFabricas;
  pideHora: [number, number][]; // [insumo, por hora a pleno ritmo] de UNA fábrica
  daHora: number; // salida por hora a pleno ritmo de UNA fábrica
};

/**
 * Un NODO del balance: dónde se cuadra un tipo.
 * ★ El P0 se cuadra POR COLONIA (`"3|2268"`) y del P1 en adelante en toda la red (`"R|2393"`).
 * *Por qué (02-12):* sumando el P0 de toda la red, lo que le sobraba a una colonia «alimentaba» las
 * fábricas de otra que iba corta, y el P0 no se lleva de un planeta a otro: con dos colonias del
 * mismo P0 (una extrae 20.000/h y pide 12.000, la otra extrae 4.000 y pide 12.000) salían 160 P1/h
 * cuando de verdad son 106,7, y los 8.000/h que le sobran a la primera no salían por ningún lado.
 * El P1 y lo de arriba sí viajan (un personaje hace el P1 y otro lo gasta): esos, en toda la red.
 */
type Nodo = string;

export function calcularPiFlujo(
  entrada: readonly PiColoniaEntrada[],
  esquemas: Readonly<Record<string, PiSchematic>>,
  precios: ReadonlyMap<number, number>,
  ahoraMs: number,
  /** «Caducan pronto»: horas. Lo decide quien llama (la mayor de las horas de aviso del usuario,
   *  brief 12.3); el motor no lo lee de ningún sitio. Con 24 h fijas, quien pone programas de un día
   *  tenía todos «a menos de 24 h» desde el minuto uno: una alarma perpetua. */
  umbralCaducaHoras: number,
): PiFlujo {
  const tiers = tiersPi(esquemas);
  const tierDe = (t: number) => tiers.get(t) ?? 0;
  const nodo = (colonia: number, t: number): Nodo => (tierDe(t) === 0 ? `${colonia}|${t}` : `R|${t}`);
  const tipoDe = (n: Nodo) => Number(n.slice(n.indexOf("|") + 1));
  /** Índice de la colonia de un nodo de P0; null si es de la red. */
  const coloniaDe = (n: Nodo) => (n.startsWith("R|") ? null : Number(n.slice(0, n.indexOf("|"))));
  const sumar = <K>(m: Map<K, number>, k: K, v: number) => m.set(k, (m.get(k) ?? 0) + v);

  const extraido = new Map<Nodo, number>(); // por hora
  const guardadoAqui: Map<number, number>[] = []; // por colonia: tipo → unidades
  const sinRutaPorProducto = new Map<number, number>();
  const vivas: FabricaViva[] = [];
  /** "colonia|insumo" → lo que pide UN ciclo de la fábrica de esa colonia que menos pide de él. */
  const cicloMin = new Map<string, number>();
  const colonias: PiColonia[] = [];
  const tipos = new Set<number>();

  for (const { planet, detalle } of entrada) {
    const col: PiColonia = {
      clave: `${planet.character_id}:${planet.planet_id}`,
      planet,
      conDetalle: detalle != null,
      peorHoras: null,
      extractores: 0,
      extractoresParados: 0,
      caducanPronto: 0,
      extraccion: [],
      grupos: [],
      fabricasEsquemaDesconocido: 0,
      excedentes: [],
    };
    const ci = colonias.length;
    colonias.push(col);
    const guardado = new Map<number, number>();
    guardadoAqui.push(guardado);
    if (!detalle) continue;

    const ext = new Map<number | null, PiExtraccion>();
    const grupos = new Map<number, PiGrupoFabricas>();
    for (const pin of detalle.pins) {
      for (const c of pin.contents) {
        sumar(guardado, c.type_id, c.amount);
        tipos.add(c.type_id);
      }

      const ex = pin.extractor;
      // Un pin CON extractor_details es un extractor, tenga programa o no: sin programa (o
      // caducado hace tiempo) ESI deja todos sus campos vacíos, y eso ES un extractor parado.
      if (ex) {
        col.extractores++;
        const programado = !!(ex.product_type_id && ex.qty_per_cycle && ex.cycle_time);
        const h = pin.expiry_time ? (Date.parse(pin.expiry_time) - ahoraMs) / 3_600_000 : null;
        const horas = h != null && !Number.isNaN(h) ? h : null;
        // Sin programa y sin fecha = parado a todos los efectos (peor caso: 0 h).
        const eff = horas ?? (programado ? null : 0);
        if (eff != null && (col.peorHoras == null || eff < col.peorHoras)) col.peorHoras = eff;
        const parado = !programado || (eff != null && eff <= 0);
        if (parado) col.extractoresParados++;
        else if (eff != null && eff <= umbralCaducaHoras) col.caducanPronto++;
        const tipo = programado ? ex.product_type_id! : null;
        const r = parado
          ? null
          : mediaExtractor(ex.qty_per_cycle!, ex.cycle_time!, pin.install_time, pin.expiry_time);
        const ritmo = r?.mediaHora ?? 0;
        const e = ext.get(tipo) ?? { tipo, extractores: 0, porHora: 0, parado: true, ritmoAprox: false, pideHora: 0 };
        e.extractores++;
        e.porHora += ritmo;
        e.parado = e.parado && parado;
        if (r?.aprox) e.ritmoAprox = true;
        ext.set(tipo, e);
        if (tipo != null) {
          sumar(extraido, nodo(ci, tipo), ritmo);
          tipos.add(tipo);
        }
      }

      if (pin.schematic_id == null) continue;
      const s = esquemas[String(pin.schematic_id)];
      if (!s || !(s.t > 0)) {
        col.fabricasEsquemaDesconocido++;
        continue;
      }
      const g = grupos.get(pin.schematic_id) ?? {
        esquemaId: pin.schematic_id,
        producto: s.out[0],
        tier: tierDe(s.out[0]),
        fabricas: 0,
        conRuta: 0,
        capacidadHora: 0,
        rendimiento: 0,
        ritmoHora: 0,
        frenadoPor: null,
        frenadoSinOferta: false,
        llega: 1,
        insumosSinRuta: [],
        sinRuta: 0,
        rendimientoAhora: 0,
        ritmoAhoraHora: 0,
        tiraDeGuardado: [],
        guardadoAgotado: [],
      };
      grupos.set(pin.schematic_id, g);
      g.fabricas++;
      tipos.add(s.out[0]);
      for (const [i] of s.in) tipos.add(i);
      const faltan = s.in
        .map(([i]) => i)
        .filter(
          (i) =>
            !detalle.routes.some((r) => r.destination_pin_id === pin.pin_id && r.content_type_id === i),
        );
      if (faltan.length > 0) {
        g.sinRuta++;
        sumar(sinRutaPorProducto, s.out[0], 1);
        for (const i of faltan) if (!g.insumosSinRuta.includes(i)) g.insumosSinRuta.push(i);
        continue;
      }
      g.conRuta++;
      for (const [i, q] of s.in) {
        const k = `${ci}|${i}`;
        cicloMin.set(k, Math.min(cicloMin.get(k) ?? Infinity, q));
      }
      const daHora = (s.out[1] * 3600) / s.t;
      g.capacidadHora += daHora;
      vivas.push({
        colonia: ci,
        grupo: g,
        pideHora: s.in.map(([i, q]) => [i, (q * 3600) / s.t]),
        daHora,
      });
    }
    col.extraccion = [...ext.values()];
    col.grupos = [...grupos.values()];
  }

  // 1) Las UNIDADES del llenado: cada grupo de fábricas que cuentan (colonia + esquema). Todas las
  //    fábricas de un grupo son iguales y ven los mismos nodos, así que van siempre al mismo ritmo.
  type Unidad = {
    colonia: number;
    grupo: PiGrupoFabricas;
    /** Insumos: tipo, índice de su nodo y lo que pide el grupo entero por hora a pleno ritmo. */
    ins: { tipo: number; nodo: number; pide: number }[];
    out: number; // índice del nodo que produce
    da: number; // por hora a pleno ritmo, el grupo entero
  };
  const indice = new Map<Nodo, number>();
  const claves: Nodo[] = [];
  const nid = (k: Nodo) => {
    let i = indice.get(k);
    if (i == null) {
      i = claves.length;
      indice.set(k, i);
      claves.push(k);
    }
    return i;
  };
  const porGrupo = new Map<PiGrupoFabricas, Unidad>();
  for (const f of vivas) {
    let u = porGrupo.get(f.grupo);
    if (!u) {
      u = {
        colonia: f.colonia,
        grupo: f.grupo,
        ins: f.pideHora.map(([i]) => ({ tipo: i, nodo: nid(nodo(f.colonia, i)), pide: 0 })),
        out: nid(nodo(f.colonia, f.grupo.producto)),
        da: 0,
      };
      porGrupo.set(f.grupo, u);
    }
    const uu = u;
    f.pideHora.forEach(([, q], x) => (uu.ins[x].pide += q));
    uu.da += f.daHora;
  }
  const unidades = [...porGrupo.values()];
  for (const k of extraido.keys()) nid(k);
  const N = claves.length;
  const E = claves.map((k) => extraido.get(k) ?? 0);
  /** Lo más que podría llegar a haber en cada nodo: la escala de su tolerancia. */
  const escala = E.slice();
  for (const u of unidades) escala[u.out] += u.da;
  const consumidores: number[][] = claves.map(() => []);
  const productores: number[][] = claves.map(() => []);
  unidades.forEach((u, ui) => {
    productores[u.out].push(ui);
    for (const c of u.ins) consumidores[c.nodo].push(ui);
  });
  const agotado = (h: number[], n: number) => h[n] <= 1e-9 * Math.max(1, escala[n]);

  /** En «ahora», (unidad → insumo → por hora) que sale de lo guardado: ese insumo no la frena, y del
   *  flujo toma una cantidad FIJA, la misma que en el sostenido. */
  type Fijo = Map<number, Map<number, number>>;

  /**
   * EL LLENADO (02-12, 12:30; sustituye a la «demanda útil» con repetición, que oscilaba).
   *
   * Todas las unidades suben JUNTAS de 0 a pleno ritmo (nivel L). Cuando un nodo se agota y sigue
   * gastándose más deprisa de lo que se produce, las que lo gastan se quedan en ese nivel; las demás
   * siguen subiendo. Así, las frenadas por el mismo nodo quedan al mismo nivel (reparto parejo), y
   * una fábrica que no puede trabajar se queda en 0 desde el principio y no se lleva nada.
   *
   * ⚠️ Con eso solo NO basta: si el productor de un nodo sigue subiendo después de que las que lo
   * gastan se hayan quedado quietas, el nodo vuelve a tener material y ellas se quedarían abajo
   * con él al lado. Por eso después vienen RONDAS: toda unidad por debajo del pleno que no tenga
   * ningún insumo agotado vuelve a subir, desde donde está, con el mismo llenado (las más bajas
   * primero). Se repite hasta que no queda ninguna así: es la propiedad 2 del brief, y la prueba la
   * comprueba sobre redes al azar.
   *
   * Exacto: sin tolerancia de convergencia. Cada paso para en el punto exacto en que se agota un
   * nodo, llega una unidad que esperaba o se llega a pleno. Determinista: mismo orden siempre.
   * Si pasara del tope de pasos, LANZA: nunca da por buena una cuenta a medias.
   */
  const llenar = (fijo: Fijo) => {
    const r = new Array<number>(unidades.length).fill(0);
    const frena = (ui: number, x: number) => !fijo.get(ui)?.has(x);
    const consumo = (ui: number, x: number) => fijo.get(ui)?.get(x) ?? unidades[ui].ins[x].pide * r[ui];
    const holguras = () => {
      const h = E.slice();
      unidades.forEach((u, ui) => {
        h[u.out] += u.da * r[ui];
        u.ins.forEach((c, x) => (h[c.nodo] -= consumo(ui, x)));
      });
      return h;
    };
    const tope = 20 * (unidades.length + N) + 100;
    let pasos = 0;
    const subir = (V: number[]) => {
      const quietas = new Set<number>();
      let L = Math.min(...V.map((u) => r[u]));
      for (;;) {
        if (++pasos > tope) throw new Error("piFlujo: el llenado no termina (pasa del tope de pasos)");
        if (L >= 1) break;
        const h = holguras();
        let R = V.filter((u) => !quietas.has(u) && r[u] <= L + 1e-12);
        let pend: number[];
        // Las que gastan un nodo agotado que, con ellas subiendo, iría a menos: se quedan quietas.
        // Al quitar una cambian las pendientes de los demás nodos, así que se repite hasta que no
        // sale ninguna.
        for (;;) {
          const p = new Array<number>(N).fill(0);
          for (const u of R) {
            p[unidades[u].out] += unidades[u].da;
            unidades[u].ins.forEach((c, x) => {
              if (frena(u, x)) p[c.nodo] -= c.pide;
            });
          }
          const baja = (n: number) => p[n] < -1e-12 * Math.max(1, escala[n]);
          const malas = R.filter((u) =>
            unidades[u].ins.some((c, x) => frena(u, x) && agotado(h, c.nodo) && baja(c.nodo)),
          );
          if (malas.length === 0) {
            pend = p;
            break;
          }
          for (const u of malas) quietas.add(u);
          R = R.filter((u) => !quietas.has(u));
        }
        const esperando = V.filter((u) => !quietas.has(u) && r[u] > L + 1e-12);
        if (R.length === 0 && esperando.length === 0) break;
        let dL = 1 - L;
        for (const u of esperando) dL = Math.min(dL, r[u] - L);
        if (R.length > 0)
          for (let n = 0; n < N; n++)
            if (pend[n] < 0 && !agotado(h, n)) dL = Math.min(dL, h[n] / -pend[n]);
        L = Math.min(1, L + dL);
        for (const u of R) r[u] = L;
      }
    };
    subir(unidades.map((_, u) => u));
    for (;;) {
      if (++pasos > tope) throw new Error("piFlujo: el llenado no termina (pasa del tope de pasos)");
      const h = holguras();
      // Por debajo del pleno y sin ningún insumo (de los que la frenan) agotado: puede trabajar más.
      const V = unidades
        .map((_, u) => u)
        .filter(
          (u) =>
            r[u] < 1 - 1e-12 &&
            !unidades[u].ins.some((c, x) => frena(u, x) && agotado(h, c.nodo)),
        );
      if (V.length === 0) break;
      subir(V);
    }
    const h = holguras();
    const oferta = E.slice();
    const gasto = new Array<number>(N).fill(0);
    unidades.forEach((u, ui) => {
      oferta[u.out] += u.da * r[ui];
      u.ins.forEach((c, x) => (gasto[c.nodo] += consumo(ui, x)));
    });
    return { r, h, oferta, gasto, frena };
  };

  // 2) SOSTENIDO: el llenado con la red sola.
  const sost = llenar(new Map());

  // 3) Lo guardado, decidido con el reparto del sostenido: para un insumo agotado que frena a
  //    alguna unidad de la colonia C, si en C hay guardado, cuánto daba y cuánto le queda.
  type Decision = { dabaParaHoras: number; quedanHoras: number; sinFecha: boolean; usable: boolean };
  const decisiones = new Map<string, Decision>(); // "colonia|insumo"
  unidades.forEach((u, ui) => {
    if (sost.r[ui] >= 1 - 1e-12) return;
    for (const c of u.ins) {
      const clave = `${u.colonia}|${c.tipo}`;
      if (decisiones.has(clave) || !agotado(sost.h, c.nodo)) continue;
      const guardado = guardadoAqui[u.colonia].get(c.tipo) ?? 0;
      // ⚠️ Las MIGAJAS no cuentan (brief, 12.4): lo guardado que no llega a UN ciclo de una fábrica
      //    de esta colonia no la hace trabajar ni un ciclo. Contado, cada fila decía «Lo guardado ya
      //    se habrá acabado» por 186-2.600 unidades de un P0 que se pide de 3.000 en 3.000. Ni tira,
      //    ni deja nota: como si no hubiera nada.
      if (guardado <= 0 || guardado < (cicloMin.get(clave) ?? Infinity)) continue;
      // Lo que esa colonia gasta de más sobre lo que le llega por flujo, a pleno ritmo, en todos
      // sus grupos que usan T.
      let extra = 0;
      unidades.forEach((v, vi) => {
        if (v.colonia !== u.colonia) return;
        for (const d of v.ins) if (d.tipo === c.tipo) extra += d.pide * (1 - sost.r[vi]);
      });
      const daba = guardado / extra;
      const visto = colonias[u.colonia].planet.last_update;
      const ms = visto ? Date.parse(visto) : NaN;
      const sinFecha = Number.isNaN(ms);
      // Sin fecha no se descuenta nada: lo dice `sinFecha`, y la pantalla lo tiene que enseñar.
      const quedan = sinFecha ? daba : daba - (ahoraMs - ms) / 3_600_000;
      decisiones.set(clave, { dabaParaHoras: daba, quedanHoras: quedan, sinFecha, usable: quedan > 0 });
    }
  });

  // 4) AHORA: el mismo llenado, con los insumos que tiran de lo guardado sin frenar.
  const fijo: Fijo = new Map();
  unidades.forEach((u, ui) => {
    if (sost.r[ui] >= 1 - 1e-12) return;
    u.ins.forEach((c, x) => {
      if (!decisiones.get(`${u.colonia}|${c.tipo}`)?.usable) return;
      const m = fijo.get(ui) ?? new Map<number, number>();
      m.set(x, c.pide * sost.r[ui]);
      fijo.set(ui, m);
    });
  });
  const ahora = llenar(fijo);

  // 5) Por grupo, y «te falta» por fábrica: lo que le falta a cada unidad frenada para ir a pleno,
  //    apuntado al insumo que la frena. La frena un insumo AGOTADO en el que ella está arriba del
  //    todo (ninguna otra que lo gasta va más alta): si otra va más alta en ese nodo, a esta la
  //    frena otra cosa. Si la frenan dos a la vez, a los dos.
  const falta = new Array<number>(N).fill(0);
  const gastadoAqui = colonias.map(() => new Map<number, number>());
  const seGastaEn = new Map<number, Set<number>>();
  unidades.forEach((u, ui) => {
    const r = sost.r[ui];
    const g = u.grupo;
    g.rendimiento = r;
    g.ritmoHora = u.da * r;
    u.ins.forEach((c) => {
      sumar(gastadoAqui[u.colonia], c.tipo, c.pide * r);
      if (r > 0) {
        const s = seGastaEn.get(c.tipo) ?? new Set<number>();
        s.add(g.producto);
        seGastaEn.set(c.tipo, s);
      }
    });
    if (r < 1 - 1e-12) {
      const agotados = u.ins.filter((c) => agotado(sost.h, c.nodo));
      let frenan = agotados.filter((c) => consumidores[c.nodo].every((v) => sost.r[v] <= r + 1e-9));
      if (frenan.length === 0) frenan = agotados;
      // Primero el que no tiene oferta: es el que explica «No lo produce tu red».
      frenan = [...frenan].sort((a, b) => sost.oferta[a.nodo] - sost.oferta[b.nodo] || a.tipo - b.tipo);
      for (const c of frenan) falta[c.nodo] += c.pide * (1 - r);
      if (frenan.length > 0) {
        g.frenadoPor = frenan[0].tipo;
        g.frenadoSinOferta = agotado(sost.oferta, frenan[0].nodo);
      }
      g.llega = r;
    }

    const ra = ahora.r[ui];
    g.rendimientoAhora = ra;
    g.ritmoAhoraHora = u.da * ra;
    for (const c of u.ins) {
      const d = decisiones.get(`${u.colonia}|${c.tipo}`);
      if (!d) continue;
      if (!d.usable) g.guardadoAgotado.push({ insumo: c.tipo, dabaParaHoras: d.dabaParaHoras });
      // Solo si de verdad trabaja: de una fábrica parada, «de lo guardado · da para N» sería mentira.
      else if (ra > 0 && fijo.get(ui)?.size)
        g.tiraDeGuardado.push({
          insumo: c.tipo,
          dabaParaHoras: d.dabaParaHoras,
          quedanHoras: d.quedanHoras,
          sinFecha: d.sinFecha,
        });
    }
  });
  /** Una falta es ARRASTRADA si el nodo tiene productores y alguno va frenado (falta el P1 porque
   *  falta el P0): la pantalla la enseña como consecuencia, no como otra falta más. */
  const arrastrada = (n: number) => productores[n].some((p) => sost.r[p] < 1 - 1e-12);
  const demandaPlena = new Array<number>(N).fill(0);
  for (const u of unidades) for (const c of u.ins) demandaPlena[c.nodo] += c.pide;
  colonias.forEach((col, ci) => {
    for (const e of col.extraccion) {
      const n = e.tipo == null ? undefined : indice.get(nodo(ci, e.tipo));
      if (n != null) e.pideHora = demandaPlena[n];
    }
  });

  // 6) El balance por producto: la suma de sus nodos. ⚠️ Lo que sale y lo que falta se suman
  //    POR SEPARADO y no se compensan: el P0 que le sobra a una colonia no tapa el que le falta a
  //    otra, porque no viaja. La pantalla enseña los dos.
  const porTipo = new Map<number, number[]>();
  claves.forEach((k, n) => {
    const l = porTipo.get(tipoDe(k)) ?? [];
    l.push(n);
    porTipo.set(tipoDe(k), l);
  });
  const guardadoTotal = (t: number) => guardadoAqui.reduce((s, m) => s + (m.get(t) ?? 0), 0);
  const orden = [...tipos].sort((a, b) => tierDe(a) - tierDe(b) || a - b);
  const productos: PiProducto[] = orden.map((t) => {
    let of = 0;
    let ga = 0;
    let de = 0;
    let netoHora = 0;
    let faltaHora = 0;
    let faltaArrastrada = true;
    let faltaFueraHora = 0;
    let faltaFueraArrastrada = true;
    let guardadoFalta = 0;
    let guardadoFueraFalta = 0;
    let netoAhoraHora = 0;
    for (const n of porTipo.get(t) ?? []) {
      const netoA = ahora.oferta[n] - ahora.gasto[n];
      if (netoA > 0 && !esResto(netoA, ahora.oferta[n])) netoAhoraHora += netoA;
      of += sost.oferta[n];
      ga += sost.gasto[n];
      de += demandaPlena[n];
      const neto = sost.oferta[n] - sost.gasto[n];
      if (neto > 0 && !esResto(neto, sost.oferta[n])) netoHora += neto;
      if (falta[n] > 0 && !esResto(falta[n], demandaPlena[n])) {
        faltaHora += falta[n];
        if (!arrastrada(n)) faltaArrastrada = false;
        const ci = coloniaDe(claves[n]);
        if (ci == null || colonias[ci].extractores === 0) {
          faltaFueraHora += falta[n];
          if (!arrastrada(n)) faltaFueraArrastrada = false;
        }
        const g = ci == null ? guardadoTotal(t) : (guardadoAqui[ci].get(t) ?? 0);
        guardadoFalta += g;
        if (ci == null || colonias[ci].extractores === 0) guardadoFueraFalta += g;
      }
    }
    const precio = precios.get(t) ?? null;
    return {
      tipo: t,
      tier: tierDe(t),
      producidoHora: of,
      gastadoHora: ga,
      demandaHora: de,
      netoHora,
      faltaHora,
      faltaArrastrada: faltaHora > 0 && faltaArrastrada,
      faltaFueraHora,
      faltaFueraArrastrada: faltaFueraHora > 0 && faltaFueraArrastrada,
      guardadoFueraFalta: faltaFueraHora > 0 ? guardadoFueraFalta : guardadoTotal(t),
      valorFaltaFueraDia: faltaFueraHora === 0 ? 0 : precio == null ? null : faltaFueraHora * 24 * precio,
      // Con un P0 que falta, lo guardado que lo acompaña es el de las colonias a las que les falta:
      // lo de otra colonia no les sirve, por lo mismo que su extracción.
      guardado: faltaHora > 0 ? guardadoFalta : guardadoTotal(t),
      seGastaEn: [...(seGastaEn.get(t) ?? [])].sort((a, b) => a - b),
      fabricasSinRuta: sinRutaPorProducto.get(t) ?? 0,
      precio,
      valorDia: netoHora === 0 ? 0 : precio == null ? null : netoHora * 24 * precio,
      valorFaltaDia: faltaHora === 0 ? 0 : precio == null ? null : faltaHora * 24 * precio,
      netoAhoraHora,
      valorAhoraDia: netoAhoraHora === 0 ? 0 : precio == null ? null : netoAhoraHora * 24 * precio,
    };
  });

  // 7) La última columna de cada colonia: su excedente local y a qué otras colonias va. Un P0 no
  //    va a ninguna: si sobra, sale.
  colonias.forEach((col, ci) => {
    if (!col.conDetalle) return;
    const aqui = new Map<number, number>();
    for (const e of col.extraccion) if (e.tipo != null) sumar(aqui, e.tipo, e.porHora);
    for (const g of col.grupos) sumar(aqui, g.producto, g.ritmoHora);
    for (const [t, prod] of aqui) {
      const exc = prod - (gastadoAqui[ci].get(t) ?? 0);
      if (!(exc > 0) || esResto(exc, prod)) continue;
      const vaA =
        tierDe(t) === 0
          ? []
          : colonias
              .filter((_, j) => j !== ci && !esResto(gastadoAqui[j].get(t) ?? 0, 1))
              .map((c) => c.clave);
      col.excedentes.push({ tipo: t, porHora: exc, vaA });
    }
    col.excedentes.sort((a, b) => tierDe(b.tipo) - tierDe(a.tipo) || a.tipo - b.tipo);
  });

  const totales: PiTotales = {
    colonias: colonias.length,
    saleValorDia: 0,
    saleTodoConPrecio: true,
    faltaValorDia: 0,
    faltaTodoConPrecio: true,
    productosQueFaltan: 0,
    productosQueFaltanRaiz: 0,
    productosQueFaltanFuera: 0,
    faltaFueraValorDia: 0,
    faltaFueraTodoConPrecio: true,
    extractores: 0,
    extractoresParados: 0,
    caducanPronto: 0,
    umbralCaducaHoras,
    fabricasSinRuta: 0,
    fabricasEsquemaDesconocido: 0,
    ahoraValorDia: 0,
    ahoraTodoConPrecio: true,
    ahoraIgualQueSostenido: true,
    ahoraDuracionMinHoras: null,
    ahoraSinFecha: false,
  };
  for (const p of productos) {
    if (p.valorAhoraDia == null) totales.ahoraTodoConPrecio = false;
    else totales.ahoraValorDia += p.valorAhoraDia;
    if (p.valorDia == null) totales.saleTodoConPrecio = false;
    else totales.saleValorDia += p.valorDia;
    if (p.faltaHora > 0) totales.productosQueFaltan++;
    if (p.faltaHora > 0 && !p.faltaArrastrada) totales.productosQueFaltanRaiz++;
    if (p.faltaFueraHora > 0 && !p.faltaFueraArrastrada) totales.productosQueFaltanFuera++;
    if (p.valorFaltaFueraDia == null) totales.faltaFueraTodoConPrecio = false;
    else totales.faltaFueraValorDia += p.valorFaltaFueraDia;
    if (p.valorFaltaDia == null) totales.faltaTodoConPrecio = false;
    else totales.faltaValorDia += p.valorFaltaDia;
  }
  for (const c of colonias) {
    totales.extractores += c.extractores;
    totales.extractoresParados += c.extractoresParados;
    totales.caducanPronto += c.caducanPronto;
    totales.fabricasEsquemaDesconocido += c.fabricasEsquemaDesconocido;
    for (const g of c.grupos) {
      totales.fabricasSinRuta += g.sinRuta;
      for (const t of g.tiraDeGuardado) {
        totales.ahoraIgualQueSostenido = false;
        if (t.sinFecha) totales.ahoraSinFecha = true;
        if (totales.ahoraDuracionMinHoras == null || t.quedanHoras < totales.ahoraDuracionMinHoras)
          totales.ahoraDuracionMinHoras = t.quedanHoras;
      }
    }
  }

  return { colonias, productos, totales };
}
