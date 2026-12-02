// Planetología: el armazón. Carga los datos (colonias con su detalle, esquemas, precios) y
// reparte la sección en pestañas: Producción (por defecto), Posible, Cadenas e Histórico. Lo de
// dentro de cada pestaña vive en su fichero (piProduccion, piPosibleVista, piCadenas, piHistorico);
// lo común, en piComun.
// La pestaña elegida se recuerda (`koru-pi-pestana`).
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr } from "./i18n";
import type { Character, Planet, PlanetDetail, PiSchematic } from "./types";
import { loadJson } from "./staticJson";
import { usePref } from "./usePref";
import { buildOutIndex, nombrePi, umbralCaducidad, type P0Planets, type PiMio } from "./piComun";
import { calcularPiFlujo, type PiFlujo } from "./piFlujo";
import { descodificarIndicePlanetas, type IndicePlanetasCrudo } from "./planetas";
import { PiProduccion } from "./piProduccion";
import { calcularPosible, type FalloHangar } from "./piPosible";
import { PiPosibleVista } from "./piPosibleVista";
import { esFaltaPermiso } from "./errores";
import { PiCadenas } from "./piCadenas";
import { PiHistorico } from "./piHistorico";

type PestanaPi = "produccion" | "posible" | "cadenas" | "historico";
const PESTANAS: PestanaPi[] = ["produccion", "posible", "cadenas", "historico"];
const esPestana = (v: unknown): v is PestanaPi => PESTANAS.includes(v as PestanaPi);
/** El rótulo, con `tr` de LITERALES y al pintar: `tr(variable)` se lo salta audit_i18n, y fuera
 *  de la función se quedaría en el idioma del arranque. */
const rotulo = (p: PestanaPi) =>
  p === "produccion"
    ? tr("Producción")
    : p === "posible"
      ? tr("Posible")
      : p === "cadenas"
        ? tr("Cadenas")
        : tr("Histórico");

/** Lo que hay de PI en los hangares de los personajes de la vista (get_pi_hangar_stock). */
type Hangares = {
  porPersonaje: Map<number, Map<number, number>>;
  fallos: FalloHangar[];
  cargando: boolean;
  /** Ya llegó una lectura (aunque ahora se esté pidiendo otra). */
  leido: boolean;
};
/** Cuántos personajes a la vez: ESI va con su propio ritmo, y nueve de golpe no lo acortan. */
const HANGARES_A_LA_VEZ = 3;

export function PlanetologiaView({
  planets,
  busy,
  syncTick,
  subject,
  characters,
}: {
  planets: Planet[] | null;
  busy: boolean;
  /// Latido de App: cada auto-sync refresca detalles (ETag: los 304 son gratis).
  syncTick?: number;
  /// Personaje activo o "global". El histórico se pide por personaje; las colonias ya vienen
  /// filtradas de App, pero `get_pi_history` necesita saberlo explícitamente.
  subject?: number | "global";
  /** Los personajes, para el nombre de cada grupo de colonias en Global. */
  characters: Character[];
}) {
  const [details, setDetails] = useState<Map<string, PlanetDetail>>(new Map());
  /** null = aún cargando; {} = la lectura falló (loadJson devuelve el vacío): no son lo mismo. */
  const [schematics, setSchematics] = useState<Record<string, PiSchematic> | null>(null);
  const [prices, setPrices] = useState<Map<number, number>>(new Map());
  /** La carga de precios FALLÓ (no es lo mismo que «aún sin precio»: eso es que el mercado no se ha
   *  sincronizado). Antes un `.catch(() => {})` lo tragaba, y el valor salía como si no hubiera
   *  precio, mandando a sincronizar a quien ya había sincronizado. */
  const [preciosError, setPreciosError] = useState<string | null>(null);
  const [p0table, setP0table] = useState<P0Planets | null>(null);
  /** planet_id → índice en su sistema, para «Jita IV». Se pide AQUÍ, al abrir Planetología, y no
   *  al arrancar la app: son 200 KB que solo sirven en esta sección. */
  const [indicePlanetas, setIndicePlanetas] = useState<Map<number, number> | null>(null);
  const [indiceError, setIndiceError] = useState<string | null>(null);
  const [pestana, setPestana] = usePref<PestanaPi>("koru-pi-pestana", "produccion", esPestana);
  /** Las horas de aviso de PI: la mayor es el umbral de «caducan pronto» (12.3). Viven aquí porque
   *  la cuenta (`calcularPiFlujo`) las necesita; Producción las enseña y las cambia. */
  const [alertHours, setAlertHours] = useState<number[] | null>(null);
  const [avisosError, setAvisosError] = useState<string | null>(null);
  const [hangares, setHangares] = useState<Hangares>({ porPersonaje: new Map(), fallos: [], cargando: false, leido: false });
  /** Los personajes de la vista: en Global, todos; si no, el elegido. Sus hangares son los que
   *  cuentan en Posible. */
  const personajesVista = useMemo(
    () => (subject == null || subject === "global" ? characters.map((c) => c.character_id) : [subject]),
    [subject, characters],
  );
  const clavePersonajes = personajesVista.join(",");
  const umbral = umbralCaducidad(alertHours);

  useEffect(() => {
    // Si no se pueden leer, se cuenta con 8 h y se DICE (antes era un catch vacío).
    invoke<number[]>("get_pi_alert_hours")
      .then(setAlertHours)
      .catch((e) => setAvisosError(String(e)));
    loadJson<Record<string, PiSchematic>>("/pi_schematics.json", {}).then(setSchematics);
    loadJson<P0Planets | null>("/pi_p0_planets.json", null).then(setP0table);
    // Si no se puede leer, las colonias salen como antes (sistema, tipo y nivel) y se DICE: sin el
    // aviso, la falta de los números parecería que es así.
    loadJson<IndicePlanetasCrudo | null>("/planet_index.json", null).then((c) => {
      if (!c) return setIndiceError(tr("no se pudo leer"));
      try {
        setIndicePlanetas(descodificarIndicePlanetas(c));
      } catch (e) {
        setIndiceError(String(e));
      }
    });
  }, []);

  // Detalle de cada colonia (≤6 por personaje; get_cached con ETag → refresco barato).
  useEffect(() => {
    if (!planets || planets.length === 0) {
      setDetails(new Map());
      return;
    }
    let alive = true;
    (async () => {
      const m = new Map<string, PlanetDetail>();
      await Promise.all(
        planets
          .filter((p) => p.planet_id > 0)
          .map(async (p) => {
            try {
              const d = await invoke<PlanetDetail>("get_planet_detail", {
                characterId: p.character_id,
                planetId: p.planet_id,
              });
              m.set(`${p.character_id}:${p.planet_id}`, d);
            } catch {
              /* sin scope/red: la tarjeta queda sin detalle, honesta */
            }
          }),
      );
      if (alive) setDetails(m);
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [planets, syncTick]);

  // Precios de los productos visibles (extraídos + fabricados), del prices_map local.
  useEffect(() => {
    const ids = new Set<number>();
    for (const d of details.values()) {
      for (const pin of d.pins) {
        if (pin.extractor?.product_type_id) ids.add(pin.extractor.product_type_id);
        const sch = pin.schematic_id != null ? schematics?.[String(pin.schematic_id)] : undefined;
        // También los insumos: un P0 que falta y nadie extrae necesita precio para «si lo compras».
        if (sch) {
          ids.add(sch.out[0]);
          for (const [i] of sch.in) ids.add(i);
        }
      }
    }
    if (ids.size === 0) return;
    invoke<Record<number, number>>("get_type_prices", { ids: [...ids] })
      .then((r) => {
        setPrices(new Map(Object.entries(r).map(([k, v]) => [Number(k), v])));
        setPreciosError(null);
      })
      .catch((e) => setPreciosError(String(e)));
  }, [details, schematics]);

  // Los hangares, SOLO al abrir Posible (Producción no los espera): personaje a personaje, para que
  // el que falla se sepa y no se cuente como «0 en hangares» (B7). Lo anterior se queda en pantalla
  // mientras llega lo nuevo. ⚠️ No `get_assets_detail_global`: se salta en silencio al personaje
  // que falla, y resuelve nombres que aquí no se enseñan (lo lento).
  useEffect(() => {
    if (pestana !== "posible" || !schematics) return;
    const ids = [...new Set(Object.values(schematics).map((s) => s.out[0]))];
    const cola = clavePersonajes ? clavePersonajes.split(",").map(Number) : [];
    let vivo = true;
    setHangares((h) => ({ ...h, cargando: true }));
    const porPersonaje = new Map<number, Map<number, number>>();
    const fallos: FalloHangar[] = [];
    const trabajador = async () => {
      for (let pj = cola.shift(); pj != null; pj = cola.shift()) {
        try {
          const r = await invoke<{ unidades: Record<string, number>; completa: boolean }>("get_pi_hangar_stock", {
            characterId: pj,
            ids,
          });
          porPersonaje.set(pj, new Map(Object.entries(r.unidades).map(([k, v]) => [Number(k), v])));
          if (!r.completa) fallos.push({ personaje: pj, motivo: "incompleta" });
        } catch (e) {
          fallos.push({ personaje: pj, motivo: esFaltaPermiso(e) ? "permiso" : "error", detalle: String(e) });
        }
      }
    };
    Promise.all(Array.from({ length: Math.min(HANGARES_A_LA_VEZ, cola.length) }, trabajador)).then(() => {
      if (vivo) setHangares({ porPersonaje, fallos, cargando: false, leido: true });
    });
    return () => {
      vivo = false;
    };
  }, [pestana, schematics, clavePersonajes]);

  /** La cuenta de la red (src/piFlujo.ts). Si lanza (un ciclo en los esquemas: dato roto), se
   *  ENSEÑA el error: una pestaña en blanco o a ceros diría que no produces nada. */
  const flujo = useMemo((): { ok: PiFlujo } | { error: string } | null => {
    if (!planets || !schematics) return null;
    try {
      const entrada = planets.map((p) => ({
        planet: p,
        detalle: details.get(`${p.character_id}:${p.planet_id}`) ?? null,
      }));
      return { ok: calcularPiFlujo(entrada, schematics, prices, Date.now(), umbral) };
    } catch (e) {
      return { error: String(e) };
    }
  }, [planets, details, schematics, prices, umbral]);

  /** Posible (src/piPosible.ts): solo con la pestaña abierta. */
  const posible = useMemo(() => {
    if (pestana !== "posible" || !planets || !schematics || !flujo || !("ok" in flujo)) return null;
    const outIdx = buildOutIndex(schematics);
    const nombre = (t: number) => nombrePi(t, schematics, outIdx, p0table);
    const r = calcularPosible({
      productos: flujo.ok.productos,
      colonias: planets.map((p) => ({ planet: p, detalle: details.get(`${p.character_id}:${p.planet_id}`) ?? null })),
      esquemas: schematics,
      p0table,
      precios: prices,
      personajesVista,
      hangares: { porPersonaje: hangares.porPersonaje, fallos: hangares.fallos, cargando: !hangares.leido },
      nombre,
    });
    return { r, nombre };
  }, [pestana, planets, schematics, flujo, details, p0table, prices, personajesVista, hangares]);

  // Lo que TÚ tienes hoy: tipos de planeta, P0 que extraes, productos que fabricas.
  // Alimenta el diff del planificador inverso ("te falta X").
  // Sale de la misma cuenta que Producción: P0 = el de cualquier extractor con programa (también
  // caducado, como antes); productos = los de cualquier fábrica con esquema conocido, tenga ruta o no.
  const mine: PiMio = useMemo(() => {
    const planetTypes = new Set<string>();
    const p0 = new Set<number>();
    const outputs = new Set<number>();
    for (const p of planets ?? []) if (p.planet_type) planetTypes.add(p.planet_type);
    if (flujo && "ok" in flujo)
      for (const c of flujo.ok.colonias) {
        for (const e of c.extraccion) if (e.tipo != null) p0.add(e.tipo);
        for (const g of c.grupos) outputs.add(g.producto);
      }
    return { planetTypes, p0, outputs };
  }, [planets, flujo]);

  if (!planets) return <p className="muted">{busy ? tr("Cargando colonias…") : tr("Sin datos.")}</p>;
  if (planets.length === 0)
    return <p className="muted small">{tr("No tienes colonias de Planetary Interaction.")}</p>;

  return (
    <>
      <div className="tabs bp-subtabs">
        {PESTANAS.map((p) => (
          <button key={p} className={`tab ${pestana === p ? "active" : ""}`} onClick={() => setPestana(p)}>
            {rotulo(p)}
          </button>
        ))}
      </div>

      {pestana === "produccion" &&
        (schematics == null || flujo == null ? (
          <p className="muted">{tr("Cargando colonias…")}</p>
        ) : Object.keys(schematics).length === 0 ? (
          <div className="ko-franja ojo">{tr("No se pudieron leer los esquemas de PI (pi_schematics.json).")}</div>
        ) : "error" in flujo ? (
          <div className="ko-franja ojo">{flujo.error}</div>
        ) : (
          <PiProduccion
            indicePlanetas={indicePlanetas}
            indiceError={indiceError}
            flujo={flujo.ok}
            detalles={details}
            schematics={schematics}
            p0table={p0table}
            characters={characters}
            preciosError={preciosError}
            alertHours={alertHours}
            setAlertHours={setAlertHours}
            avisosError={avisosError}
            setAvisosError={setAvisosError}
          />
        ))}
      {pestana === "posible" &&
        (schematics == null || flujo == null ? (
          <p className="muted">{tr("Cargando colonias…")}</p>
        ) : Object.keys(schematics).length === 0 ? (
          <div className="ko-franja ojo">{tr("No se pudieron leer los esquemas de PI (pi_schematics.json).")}</div>
        ) : "error" in flujo ? (
          <div className="ko-franja ojo">{flujo.error}</div>
        ) : (
          posible && (
            <PiPosibleVista
              r={posible.r}
              nombre={posible.nombre}
              characters={characters}
              indicePlanetas={indicePlanetas}
              preciosError={preciosError}
            />
          )
        ))}
      {pestana === "cadenas" && <PiCadenas schematics={schematics ?? {}} p0table={p0table} mine={mine} />}
      {pestana === "historico" && (
        <PiHistorico
          subject={subject}
          planets={planets}
          schematics={schematics ?? {}}
          p0table={p0table}
        />
      )}
    </>
  );
}
