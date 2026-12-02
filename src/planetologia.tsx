// Planetología: el armazón. Carga los datos (colonias con su detalle, esquemas, precios) y
// reparte la sección en pestañas: Producción (por defecto), Cadenas e Histórico. Lo de dentro de
// cada pestaña vive en su fichero (piProduccion, piCadenas, piHistorico); lo común, en piComun.
// La pestaña elegida se recuerda (`koru-pi-pestana`).
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr, getLang } from "./i18n";
import type { Planet, PlanetDetail, PiSchematic } from "./types";
import { loadJson } from "./staticJson";
import { usePref } from "./usePref";
import { hoursUntil, type ColonyCalc, type P0Planets, type PiMio } from "./piComun";
import { PiProduccion } from "./piProduccion";
import { PiCadenas } from "./piCadenas";
import { PiHistorico } from "./piHistorico";

type PestanaPi = "produccion" | "cadenas" | "historico";
const PESTANAS: PestanaPi[] = ["produccion", "cadenas", "historico"];
const esPestana = (v: unknown): v is PestanaPi => PESTANAS.includes(v as PestanaPi);
/** El rótulo, con `tr` de LITERALES y al pintar: `tr(variable)` se lo salta audit_i18n, y fuera
 *  de la función se quedaría en el idioma del arranque. */
const rotulo = (p: PestanaPi) =>
  p === "produccion" ? tr("Producción") : p === "cadenas" ? tr("Cadenas") : tr("Histórico");

export function PlanetologiaView({
  planets,
  busy,
  syncTick,
  subject,
}: {
  planets: Planet[] | null;
  busy: boolean;
  /// Latido de App: cada auto-sync refresca detalles (ETag: los 304 son gratis).
  syncTick?: number;
  /// Personaje activo o "global". El histórico se pide por personaje; las colonias ya vienen
  /// filtradas de App, pero `get_pi_history` necesita saberlo explícitamente.
  subject?: number | "global";
}) {
  const [details, setDetails] = useState<Map<string, PlanetDetail>>(new Map());
  const [schematics, setSchematics] = useState<Record<string, PiSchematic>>({});
  const [prices, setPrices] = useState<Map<number, number>>(new Map());
  /** La carga de precios FALLÓ (no es lo mismo que «aún sin precio»: eso es que el mercado no se ha
   *  sincronizado). Antes un `.catch(() => {})` lo tragaba, y el valor salía como si no hubiera
   *  precio, mandando a sincronizar a quien ya había sincronizado. */
  const [preciosError, setPreciosError] = useState<string | null>(null);
  const [p0table, setP0table] = useState<P0Planets | null>(null);
  const [pestana, setPestana] = usePref<PestanaPi>("koru-pi-pestana", "produccion", esPestana);

  useEffect(() => {
    loadJson<Record<string, PiSchematic>>("/pi_schematics.json", {}).then(setSchematics);
    loadJson<P0Planets | null>("/pi_p0_planets.json", null).then(setP0table);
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
        const sch = pin.schematic_id != null ? schematics[String(pin.schematic_id)] : undefined;
        if (sch) ids.add(sch.out[0]);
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

  const colonies: ColonyCalc[] = useMemo(() => {
    if (!planets) return [];
    return planets.map((p) => {
      const key = `${p.character_id}:${p.planet_id}`;
      const detail = details.get(key) ?? null;
      const extraction = new Map<number, { perHour: number; dead: boolean }>();
      const factories = new Map<number, { perHour: number; name: string }>();
      let worst: number | null = null;
      if (detail) {
        for (const pin of detail.pins) {
          const ex = pin.extractor;
          // Un pin CON extractor_details es un extractor, tenga programa o no. ESI deja todos
          // sus campos opcionales: sin programa (o caducado hace tiempo) viene sin producto ni
          // ritmo — y eso ES un extractor parado, no algo que esconder (nos pasó en vivo:
          // colonia con extractor sin programa parecía "solo fábricas").
          if (ex) {
            const h = hoursUntil(pin.expiry_time);
            const programmed = !!(ex.product_type_id && ex.qty_per_cycle && ex.cycle_time);
            // Sin programa y sin fecha = parado a todos los efectos (peor caso: 0h).
            const eff = h ?? (programmed ? null : 0);
            if (eff != null && (worst == null || eff < worst)) worst = eff;
            if (programmed) {
              const dead = eff != null && eff <= 0;
              const rate = dead ? 0 : (ex.qty_per_cycle! * 3600) / ex.cycle_time!;
              const e = extraction.get(ex.product_type_id!) ?? { perHour: 0, dead: true };
              extraction.set(ex.product_type_id!, {
                perHour: e.perHour + rate,
                dead: e.dead && dead,
              });
            } else {
              // Chip "sin programa" con clave 0: visible, honesto, y cuenta como parado.
              const e = extraction.get(0) ?? { perHour: 0, dead: true };
              extraction.set(0, { perHour: e.perHour, dead: true });
            }
          }
          const sch = pin.schematic_id != null ? schematics[String(pin.schematic_id)] : undefined;
          if (sch && sch.t > 0) {
            const [tid, qty] = sch.out;
            const f = factories.get(tid) ?? { perHour: 0, name: "" };
            factories.set(tid, {
              perHour: f.perHour + (qty * 3600) / sch.t,
              name: getLang() === "es" ? sch.n.es : sch.n.en,
            });
          }
        }
      }
      const fList = [...factories.entries()].map(([tid, f]) => ({ tid, ...f }));
      const eList = [...extraction.entries()].map(([tid, e]) => ({ tid, ...e }));
      // Valor/día: fábricas si las hay (sumar extracción contaría el P0 dos veces).
      const base = fList.length > 0 ? fList : eList.map((e) => ({ tid: e.tid, perHour: e.perHour }));
      let priced = base.length > 0;
      let valuePerDay = 0;
      for (const b of base) {
        const pr = prices.get(b.tid);
        if (pr == null) priced = false;
        valuePerDay += b.perHour * 24 * (pr ?? 0);
      }
      return { key, planet: p, detail, worst, extraction: eList, factories: fList, valuePerDay, priced };
    });
  }, [planets, details, schematics, prices]);

  // Lo que TÚ tienes hoy: tipos de planeta, P0 que extraes, productos que fabricas.
  // Alimenta el diff del planificador inverso ("te falta X").
  const mine: PiMio = useMemo(() => {
    const planetTypes = new Set<string>();
    const p0 = new Set<number>();
    const outputs = new Set<number>();
    for (const c of colonies) {
      if (c.planet.planet_type) planetTypes.add(c.planet.planet_type);
      for (const e of c.extraction) if (e.tid > 0) p0.add(e.tid);
      for (const f of c.factories) outputs.add(f.tid);
    }
    return { planetTypes, p0, outputs };
  }, [colonies]);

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

      {pestana === "produccion" && (
        <PiProduccion
          planets={planets}
          colonies={colonies}
          schematics={schematics}
          preciosError={preciosError}
        />
      )}
      {pestana === "cadenas" && <PiCadenas schematics={schematics} p0table={p0table} mine={mine} />}
      {pestana === "historico" && (
        <PiHistorico
          subject={subject}
          planets={planets}
          schematics={schematics}
          p0table={p0table}
        />
      )}
    </>
  );
}
