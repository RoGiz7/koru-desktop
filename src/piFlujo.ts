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
 * - Extractor con programa y sin caducar: `qty_per_cycle × 3600 / cycle_time` por hora. Caducado o
 *   sin programa: 0, y cuenta como parado.
 * - Una fábrica CUENTA solo si cada insumo de su esquema tiene una ruta que entra en su pin con ese
 *   tipo. Si le falta una: 0, no gasta, y sale marcada con los insumos sin ruta. Ojo: ESI da la
 *   colonia como estaba la última vez que se abrió en el juego; «le falta una ruta» se puede
 *   afirmar, «ahora mismo está parada», no.
 * - Por tipo T, de P0 a P4: `oferta` = extracción + salida REAL de quien lo fabrica; `demanda` = lo
 *   que pedirían a pleno ritmo las fábricas que cuentan; `proporción` = min(1, oferta / demanda).
 *   ★ El P0 se cuadra POR COLONIA (no viaja entre planetas); del P1 en adelante, en toda la red
 *   (en Global, la de todos los personajes). Ver `Nodo`.
 * - Rendimiento de una fábrica = el MÍNIMO de la proporción de sus insumos. Produce
 *   `capacidad × rendimiento` y gasta de CADA insumo `lo que pediría × rendimiento`: una fábrica
 *   frenada por un insumo gasta menos de los otros, y ese sobrante puede salir de la red.
 * - `neto` = oferta − gastado, nunca negativo y con tolerancia (un resto de coma flotante no
 *   «sale»). Lo único que se valora es lo que sale.
 * - `falta` = demanda − oferta cuando es > 0. Ya está descontada en el rendimiento: NO se resta de
 *   nada. Con ella va lo que había guardado de ese tipo (de un P0, solo en las colonias a las que
 *   les falta). Un mismo P0 puede tener «sale» y «falta» a la vez: no se compensan.
 *
 * El recorrido por tier ascendente vale aunque un P4 pida un P1: la DEMANDA a pleno ritmo no depende
 * del rendimiento de quien pide, así que se calcula antes; lo GASTADO, al final.
 *
 * ## Dos pasadas: «sostenido» y «ahora»
 * Todo lo de arriba es el SOSTENIDO: lo que la red aguanta sola a la larga. Pero hay quien juega
 * acumulando: saca el P1 de sus planetas de extracción, lo junta semanas y lo lleva a un planeta de
 * fábricas avanzadas. Con solo el sostenido, ese planeta salía a 0 («no lo produce tu red») justo
 * mientras trabaja, y eso también engaña (02-12, 11:55; corrige lo que el 02-12 se dio por
 * «aceptado a propósito»). Así que hay una segunda pasada, AHORA, que cuenta lo guardado EN la
 * colonia de cada fábrica mientras dure. Ver `pasada`. La falta («te falta») sale siempre del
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
  /** El insumo que la frena (el de menor proporción) cuando el rendimiento es < 1 y hay
   *  fábricas que cuentan. null si va a pleno ritmo o si ninguna cuenta. */
  frenadoPor: number | null;
  /** Qué parte de lo que pide de `frenadoPor` le llega (0 a 1). 0 = la red no lo produce. */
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
  /** Extractores con programa que caducan en (0, 24] horas. */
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
  /** Lo que pedirían a pleno ritmo las fábricas que cuentan. */
  demandaHora: number;
  /** Sale de la red (> 0) o 0. Nunca negativo. En un P0, la suma de lo que SOBRA en cada colonia. */
  netoHora: number;
  /** demanda − oferta cuando es > 0; 0 si no falta. En un P0, la suma de lo que FALTA en cada
   *  colonia: no se compensa con `netoHora`, porque el P0 no viaja. */
  faltaHora: number;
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
  extractores: number;
  extractoresParados: number;
  caducanPronto: number;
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
        else if (eff != null && eff <= 24) col.caducanPronto++;
        const tipo = programado ? ex.product_type_id! : null;
        const ritmo = parado ? 0 : (ex.qty_per_cycle! * 3600) / ex.cycle_time!;
        const e = ext.get(tipo) ?? { tipo, extractores: 0, porHora: 0, parado: true };
        e.extractores++;
        e.porHora += ritmo;
        e.parado = e.parado && parado;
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

  // 1) Demanda a pleno ritmo: no depende del rendimiento de nadie, así que va primero.
  const demanda = new Map<Nodo, number>();
  for (const f of vivas) for (const [i, q] of f.pideHora) sumar(demanda, nodo(f.colonia, i), q);

  // 2) De P0 a P4, en DOS pasadas con el mismo recorrido (ver `pasada`).
  const porProducto = new Map<Nodo, FabricaViva[]>();
  for (const f of vivas) {
    const k = nodo(f.colonia, f.grupo.producto);
    const l = porProducto.get(k) ?? [];
    l.push(f);
    porProducto.set(k, l);
  }
  const nodos = [...new Set<Nodo>([...extraido.keys(), ...demanda.keys(), ...porProducto.keys()])].sort(
    (a, b) => tierDe(tipoDe(a)) - tierDe(tipoDe(b)) || (a < b ? -1 : a > b ? 1 : 0),
  );

  /** Lo guardado de un insumo en una colonia, y si en «ahora» se puede tirar de ello. */
  type Decision = { dabaParaHoras: number; quedanHoras: number; sinFecha: boolean; usable: boolean };

  /**
   * Una pasada del recorrido de P0 a P4: oferta y proporción de cada nodo, y el rendimiento de
   * quien lo fabrica, que sale de las proporciones de sus insumos (de tier menor: ya calculadas).
   *
   * - `conGuardado = false` → «SOSTENIDO»: lo que la red aguanta sola a la larga.
   * - `conGuardado = true` → «AHORA»: igual, salvo que si a un insumo T de una colonia C no le
   *   llega todo por flujo y en C queda T guardado que aún no se habrá acabado, los grupos de C lo
   *   reciben entero. *Por qué (02-12, 11:55):* hay quien saca el P1 de sus planetas de extracción,
   *   lo acumula semanas y lo lleva a un planeta de fábricas avanzadas. Con solo el sostenido, ese
   *   planeta salía a 0 («no lo produce tu red») justo cuando más trabaja.
   *   Solo cuenta lo guardado EN ESA colonia: lo de otro planeta o del hangar hay que llevarlo.
   *
   * Lo que gasta del FLUJO cada fábrica es `pide × min(rendimiento, proporción del insumo)`: en el
   * sostenido es `pide × rendimiento` (el rendimiento nunca pasa de la proporción); en «ahora», la
   * parte que pasa de la proporción sale de lo guardado y no del flujo.
   */
  const pasada = (conGuardado: boolean) => {
    const oferta = new Map<Nodo, number>();
    const proporcion = new Map<Nodo, number>();
    const rend = new Map<FabricaViva, number>();
    const decisiones = new Map<string, Decision | null>(); // "colonia|insumo"
    const decidir = (ci: number, i: number, p: number): Decision | null => {
      const clave = `${ci}|${i}`;
      if (decisiones.has(clave)) return decisiones.get(clave)!;
      let d: Decision | null = null;
      const guardado = guardadoAqui[ci].get(i) ?? 0;
      if (guardado > 0) {
        // Lo que esa colonia gasta de más sobre el flujo, a pleno ritmo, en todos sus grupos que
        // usan T. Todos ven la misma proporción: el nodo es el mismo.
        let extra = 0;
        for (const f of vivas) {
          if (f.colonia !== ci) continue;
          for (const [j, q] of f.pideHora) if (j === i) extra += q * (1 - p);
        }
        const daba = guardado / extra;
        const visto = colonias[ci].planet.last_update;
        const ms = visto ? Date.parse(visto) : NaN;
        const sinFecha = Number.isNaN(ms);
        // Sin fecha no se descuenta nada: lo dice `sinFecha`, y la pantalla lo tiene que enseñar.
        const quedan = sinFecha ? daba : daba - (ahoraMs - ms) / 3_600_000;
        d = { dabaParaHoras: daba, quedanHoras: quedan, sinFecha, usable: quedan > 0 };
      }
      decisiones.set(clave, d);
      return d;
    };
    for (const k of nodos) {
      let of = extraido.get(k) ?? 0;
      for (const f of porProducto.get(k) ?? []) {
        let r = 1;
        for (const [i] of f.pideHora) {
          const p = proporcion.get(nodo(f.colonia, i)) ?? 0;
          const llega = conGuardado && p < 1 && decidir(f.colonia, i, p)?.usable ? 1 : p;
          r = Math.min(r, llega);
        }
        rend.set(f, r);
        of += f.daHora * r;
      }
      oferta.set(k, of);
      const d = demanda.get(k) ?? 0;
      // Con tolerancia: una oferta que es la demanda salvo un resto de coma flotante va a pleno.
      proporcion.set(k, d <= 0 || of >= d || esResto(d - of, d) ? 1 : of / d);
    }
    const gastado = new Map<Nodo, number>();
    for (const f of vivas) {
      const r = rend.get(f) ?? 0;
      for (const [i, q] of f.pideHora) {
        const k = nodo(f.colonia, i);
        sumar(gastado, k, q * Math.min(r, proporcion.get(k) ?? 0));
      }
    }
    return { oferta, proporcion, rend, gastado, decisiones };
  };
  const sost = pasada(false);
  const ahora = pasada(true);
  const { oferta, proporcion, rend, gastado } = sost;

  // 3) Por grupo: el rendimiento sostenido y quién lo frena, y el de «ahora» y de qué guardado tira.
  const gastadoAqui = colonias.map(() => new Map<number, number>());
  const seGastaEn = new Map<number, Set<number>>();
  for (const f of vivas) {
    const r = rend.get(f) ?? 0;
    for (const [i, q] of f.pideHora) {
      sumar(gastadoAqui[f.colonia], i, q * r);
      if (r > 0) {
        const s = seGastaEn.get(i) ?? new Set<number>();
        s.add(f.grupo.producto);
        seGastaEn.set(i, s);
      }
    }
    const g = f.grupo;
    g.ritmoHora += f.daHora * r;
    // Las fábricas de un grupo comparten esquema y colonia, y el P0 se cuadra por colonia: tienen
    // el MISMO rendimiento y el mismo insumo limitante. Basta con mirarlo en cualquiera.
    g.rendimiento = r;
    if (r < 1) {
      let peor: number | null = null;
      let min = 1;
      for (const [i] of f.pideHora) {
        const p = proporcion.get(nodo(f.colonia, i)) ?? 0;
        if (p < min) {
          min = p;
          peor = i;
        }
      }
      g.frenadoPor = peor;
      g.llega = min;
    }

    const ra = ahora.rend.get(f) ?? 0;
    g.ritmoAhoraHora += f.daHora * ra;
    g.rendimientoAhora = ra;
    g.tiraDeGuardado = [];
    g.guardadoAgotado = [];
    for (const [i] of f.pideHora) {
      const d = ahora.decisiones.get(`${f.colonia}|${i}`);
      if (!d) continue;
      if (!d.usable) g.guardadoAgotado.push({ insumo: i, dabaParaHoras: d.dabaParaHoras });
      // Solo si de verdad trabaja: un grupo que se queda a 0 por OTRO insumo no tira de nada, y
      // decir «de lo guardado · da para N» de una fábrica parada sería mentira.
      else if (ra > 0)
        g.tiraDeGuardado.push({
          insumo: i,
          dabaParaHoras: d.dabaParaHoras,
          quedanHoras: d.quedanHoras,
          sinFecha: d.sinFecha,
        });
    }
  }

  // 4) El balance por producto: la suma de sus nodos. ⚠️ Lo que sale y lo que falta se suman
  //    POR SEPARADO y no se compensan: el P0 que le sobra a una colonia no tapa el que le falta a
  //    otra, porque no viaja. La pantalla enseña los dos.
  const porTipo = new Map<number, Nodo[]>();
  for (const k of nodos) {
    const l = porTipo.get(tipoDe(k)) ?? [];
    l.push(k);
    porTipo.set(tipoDe(k), l);
  }
  const guardadoTotal = (t: number) => guardadoAqui.reduce((s, m) => s + (m.get(t) ?? 0), 0);
  const orden = [...tipos].sort((a, b) => tierDe(a) - tierDe(b) || a - b);
  const productos: PiProducto[] = orden.map((t) => {
    let of = 0;
    let ga = 0;
    let de = 0;
    let netoHora = 0;
    let faltaHora = 0;
    let guardadoFalta = 0;
    let netoAhoraHora = 0;
    for (const k of porTipo.get(t) ?? []) {
      const oa = ahora.oferta.get(k) ?? 0;
      const netoA = oa - (ahora.gastado.get(k) ?? 0);
      if (netoA > 0 && !esResto(netoA, oa)) netoAhoraHora += netoA;
      const o = oferta.get(k) ?? 0;
      const g = gastado.get(k) ?? 0;
      const d = demanda.get(k) ?? 0;
      of += o;
      ga += g;
      de += d;
      const neto = o - g;
      if (neto > 0 && !esResto(neto, o)) netoHora += neto;
      const falta = d - o;
      if (falta > 0 && !esResto(falta, d)) {
        faltaHora += falta;
        const ci = coloniaDe(k);
        guardadoFalta += ci == null ? guardadoTotal(t) : (guardadoAqui[ci].get(t) ?? 0);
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

  // 5) La última columna de cada colonia: su excedente local y a qué otras colonias va. Un P0 no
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
    extractores: 0,
    extractoresParados: 0,
    caducanPronto: 0,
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
