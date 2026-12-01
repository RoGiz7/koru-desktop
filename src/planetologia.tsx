// Planetología R1a (SPEC_PLANETOLOGIA.md): de tabla plana a dashboard de colonias.
// Tarjeta por colonia (multi-personaje) con la salud de sus extractores (countdown del PEOR),
// producción/hora real por producto y CAPACIDAD BRUTA/día valorada. Click → detalle de pins.
//
// Honestidad de los números (spec §4):
// - Extractores: ritmo REAL del pin (qty_per_cycle/cycle_time). Caducado → su línea es 0.
// - Fábricas: lo suyo es CAPACIDAD (output del esquema × fábricas), no producción garantizada:
//   no se comprueba que les lleguen los insumos, y no hay ninguna fase en marcha que lo haga.
// - ⚠️ La pantalla dice «capacidad BRUTA» y nunca «ganancia»: un usuario la leyó como lo que
//   gana (30-11). Suma la salida de TODAS las fábricas, intermedios incluidos, y una fábrica sin
//   insumos cuenta igual. Por eso tampoco lleva el emoji de dinero.
// - Valor/día: SOLO fábricas si las hay (su output es lo que exportas); si no, extracción.
//   Sumar ambos contaría el P0 dos veces (la fábrica se lo come).
// La clasificación de pins es FUNCIONAL (tiene extractor / tiene esquema / tiene contenido),
// sin listas mágicas de typeIDs.
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr, getLang } from "./i18n";
import { fmtSp, fmtIsk, typeIcon } from "./format";
import { Kpi, MultiLineProgress, DONUT_COLORS } from "./charts";
import type { Planet, PlanetDetail, PlanetPin, PiSchematic } from "./types";
import { loadJson } from "./staticJson";

/** Horas hasta una fecha ISO (negativo = pasado). null si no hay fecha. */
function hoursUntil(iso: string | null): number | null {
  if (!iso) return null;
  const ms = Date.parse(iso) - Date.now();
  return Number.isNaN(ms) ? null : ms / 3_600_000;
}

/** Clase de salud según horas restantes del peor extractor. */
function healthClass(h: number | null): string {
  if (h == null) return "";
  if (h <= 0) return "pi-dead";
  if (h <= 6) return "pi-crit";
  if (h <= 24) return "pi-warn";
  return "pi-ok";
}

function fmtHours(h: number): string {
  if (h <= 0) return tr("parado");
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}m`;
  if (h < 48) return `${Math.floor(h)}h ${Math.round((h % 1) * 60)}m`;
  return `${Math.floor(h / 24)}d ${Math.floor(h % 24)}h`;
}

// --- R1b: planificador inverso (¿qué necesito para fabricar T?) ---
// Datos: pi_schematics.json (árbol de insumos) + pi_p0_planets.json (P0 → tipos de planeta,
// verificado contra EVE University). El árbol resuelve SIEMPRE a P0 (grafo comprobado sin huecos).

/** public/pi_p0_planets.json: P0 (materia prima) ↔ tipos de planeta que la producen. */
type P0Planets = {
  p0: Record<string, { en: string; planets: string[] }>;
  planets: Record<string, { en: string; p0: number[] }>;
};

type SchemRec = Record<string, PiSchematic>;

/** Índice output typeID → id de esquema (cada producto lo fabrica un único esquema). */
function buildOutIndex(s: SchemRec): Map<number, string> {
  const m = new Map<number, string>();
  for (const [sid, v] of Object.entries(s)) m.set(v.out[0], sid);
  return m;
}

/** Tier de un producto: P0 = 0; esquema = 1 + max(tier de sus insumos). Memoizado. */
function tierOf(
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
function p0Footprint(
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

type ColonyCalc = {
  key: string;
  planet: Planet;
  detail: PlanetDetail | null;
  worst: number | null; // horas del peor extractor (null = sin extractores o sin detalle)
  extraction: { tid: number; perHour: number; dead: boolean }[];
  factories: { tid: number; perHour: number; name: string }[];
  valuePerDay: number; // capacidad/día valorada (fábricas si hay; si no, extracción)
  priced: boolean;
};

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
  const [open, setOpen] = useState<string | null>(null);
  const [planTarget, setPlanTarget] = useState<string>(""); // objetivo del planificador inverso
  const [alertHours, setAlertHours] = useState<number[] | null>(null); // umbrales de alarma (horas)
  const [alertHoursText, setAlertHoursText] = useState("");

  const [p0table, setP0table] = useState<P0Planets | null>(null);
  /** Interruptor maestro de los avisos de PI (meta "pi_alerts_on"). ON por defecto. */
  const [alertsOn, setAlertsOn] = useState(true);

  useEffect(() => {
    loadJson<Record<string, PiSchematic>>("/pi_schematics.json", {}).then(setSchematics);
    loadJson<P0Planets | null>("/pi_p0_planets.json", null).then(setP0table);
    invoke<number[]>("get_pi_alert_hours")
      .then((h) => {
        setAlertHours(h);
        setAlertHoursText(h.join(", "));
      })
      .catch(() => {});
    invoke<boolean>("get_pi_alerts_on").then(setAlertsOn).catch(() => {});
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
      .then((r) => setPrices(new Map(Object.entries(r).map(([k, v]) => [Number(k), v]))))
      .catch(() => {});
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
  const mine = useMemo(() => {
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

  // Las enfermas primero: caducados, luego por horas restantes; las sanas al final.
  const ordered = [...colonies].sort((a, b) => (a.worst ?? 1e9) - (b.worst ?? 1e9));
  const dead = colonies.filter((c) => c.worst != null && c.worst <= 0).length;
  const soon = colonies.filter((c) => c.worst != null && c.worst > 0 && c.worst <= 24).length;
  const totalValue = colonies.reduce((s, c) => s + c.valuePerDay, 0);
  const allPriced = colonies.every((c) => c.priced || c.valuePerDay === 0);

  return (
    <>
      <div className="kpis">
        <Kpi label={tr("Colonias")} value={fmtSp(planets.length)} />
        <Kpi
          label={tr("Extractores parados")}
          value={fmtSp(dead)}
          tone={dead > 0 ? "neg" : undefined}
        />
        <Kpi label={tr("Caducan en <24h")} value={fmtSp(soon)} tone={soon > 0 ? "neg" : undefined} />
        <Kpi
          label={`${tr("Capacidad bruta/día")}${allPriced ? "" : " *"}`}
          value={fmtIsk(totalValue)}
        />
      </div>
      <p className="muted small">
        {tr(
          "Capacidad bruta = lo que tus esquemas pueden producir a ciclo lleno, valorado a precio medio de mercado. Suma la salida de todas las fábricas, también la de los productos intermedios que luego consumes tú, así que no es lo que ganas. Y una fábrica cuenta aunque no le lleguen los insumos.",
        )}
        {!allPriced && ` ${tr("* Algún producto sin precio de mercado aún: sincroniza y vuelve.")}`}
      </p>

      <div className="pi-alert-cfg small">
        {/* Interruptor MAESTRO (feedback de un jugador sin PI al que le saltaba «PARADOS»):
            en OFF no suena ni notifica NADA de PI — la sección sigue enseñando el estado igual,
            el mismo contrato que el interruptor del intel. */}
        <label style={{ marginRight: "0.6rem" }}>
          <input
            type="checkbox"
            checked={alertsOn}
            onChange={async (e) => {
              const v = e.target.checked;
              setAlertsOn(v);
              try {
                await invoke("set_pi_alerts_on", { on: v });
              } catch {
                setAlertsOn(!v); // si no se pudo guardar, la UI no miente
              }
            }}
          />{" "}
          🔔 {tr("Avisos de PI")} {alertsOn ? "ON" : "OFF"}
        </label>
        <span className="muted">{tr("Avisos de extractor (horas, separadas por coma):")}</span>
        <input
          value={alertHoursText}
          onChange={(e) => setAlertHoursText(e.target.value)}
          placeholder="8, 1"
          style={{ width: "6rem" }}
        />
        <button
          onClick={async () => {
            const nums = alertHoursText
              .split(",")
              .map((s) => parseFloat(s.trim()))
              .filter((n) => !Number.isNaN(n) && n > 0);
            try {
              const saved = await invoke<number[]>("set_pi_alert_hours", { hours: nums });
              setAlertHours(saved);
              setAlertHoursText(saved.join(", "));
            } catch {
              /* saneo en backend; si falla, se queda como estaba */
            }
          }}
        >
          {tr("Guardar avisos")}
        </button>
        {alertHours && alertHours.length > 0 && (
          <span className="muted">
            {tr("Avisará a")} {alertHours.map((h) => `${h}h`).join(" · ")} {tr("y al pararse.")}
          </span>
        )}
      </div>

      <div className="medal-grid">
        {ordered.map((c) => {
          const p = c.planet;
          const cls = healthClass(c.worst);
          const isOpen = open === c.key;
          return (
            <div key={c.key} className={`pi-card ${cls}`} onClick={() => setOpen(isOpen ? null : c.key)}>
              <div className="pi-card-head">
                <img
                  src={`https://images.evetech.net/characters/${p.character_id}/portrait?size=32`}
                  alt=""
                  width={24}
                  height={24}
                  style={{ borderRadius: 4 }}
                />
                <strong>{p.system_name ?? `#${p.system_id}`}</strong>
                <span className="muted small" style={{ textTransform: "capitalize" }}>
                  {tr(p.planet_type)} · {tr("nivel")} {p.upgrade_level}
                </span>
                {c.worst != null && (
                  <span className={`pi-expiry ${cls}`} title={tr("Peor extractor")}>
                    ⏳ {fmtHours(c.worst)}
                  </span>
                )}
              </div>
              {c.detail == null ? (
                <p className="muted small">{tr("Sin detalle (aún cargando o sin acceso).")}</p>
              ) : (
                <>
                  {c.extraction.length > 0 && (
                    <div className="pi-row small">
                      ⛏️{" "}
                      {c.extraction.map((e) => (
                        <span key={e.tid} className={`pi-prod${e.dead ? " pi-dead-txt" : ""}`}>
                          {e.tid > 0 && (
                            <img src={typeIcon(e.tid, 32) ?? undefined} alt="" width={18} height={18} />
                          )}
                          {e.tid === 0
                            ? tr("sin programa")
                            : e.dead
                              ? tr("parado")
                              : `${fmtSp(Math.round(e.perHour))}/h`}
                        </span>
                      ))}
                    </div>
                  )}
                  {c.factories.length > 0 && (
                    <div className="pi-row small">
                      🏭{" "}
                      {c.factories.map((f) => (
                        <span key={f.tid} className="pi-prod" title={f.name}>
                          <img src={typeIcon(f.tid, 32) ?? undefined} alt="" width={18} height={18} />
                          {f.perHour >= 10 ? fmtSp(Math.round(f.perHour)) : f.perHour.toFixed(1)}/h
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="pi-row small muted">
                    {c.valuePerDay > 0 && (
                      <span>
                        {tr("capacidad")} {fmtIsk(c.valuePerDay)}/{tr("día")}
                        {c.priced ? "" : " *"}
                      </span>
                    )}
                    <span>
                      {c.detail.pins.length} {tr("pins")} · {c.detail.routes.length} {tr("rutas")}
                    </span>
                  </div>
                  {isOpen && <ColonyPins pins={c.detail.pins} schematics={schematics} />}
                </>
              )}
            </div>
          );
        })}
      </div>

      <PiHistorico
        subject={subject}
        planets={planets}
        schematics={schematics}
        p0table={p0table}
      />

      <ChainsExplorer
        schematics={schematics}
        p0table={p0table}
        mine={mine}
        onPick={setPlanTarget}
      />
      <InversePlanner
        schematics={schematics}
        p0table={p0table}
        mine={mine}
        target={planTarget}
        onTarget={setPlanTarget}
      />
    </>
  );
}

/* ---------- R1d: el HISTÓRICO de la PI (la película, no la foto) ---------- */

type PiProgramRow = {
  character_id: number;
  planet_id: number;
  system_id: number;
  planet_type: string | null;
  product_type_id: number | null;
  qty_per_cycle: number | null;
  cycle_time: number | null;
  install_time: string;
  expiry_time: string | null;
};
type PiHistory = {
  programs: PiProgramRow[];
  /** (día, type_id, unidades) — lo que había en los almacenes ese día. */
  storage: [string, number, number][];
  total_programs: number;
  since: string | null;
};

/** Nombre de un producto de PI. Los fabricados salen del esquema (con traducción); los 15 P0 solo
 *  tienen nombre inglés en nuestros datos — fleco conocido, no un fallo de aquí. */
function nombrePi(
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
  return p0table?.p0[String(tid)]?.en ?? String(tid);
}

/**
 * **Histórico de PI** — lo que las colonias han estado haciendo, no solo lo que hacen ahora.
 *
 * ## Por qué hay dos cosas distintas aquí y no una
 * La PI **no tiene log de eventos** en ESI: solo dice cómo está la colonia en este instante. Por eso
 * se guardan dos series con granularidades distintas, y significan cosas distintas:
 * - **Programas** = EVENTOS. Cada vez que reprogramas un extractor nace una fila. Es el histórico
 *   REAL de qué extraías y a qué ritmo, y no depende de con qué frecuencia se sondee.
 * - **Almacén** = NIVEL, una foto al día. Sube al extraer y **baja al lanzar a la aduana**, así que
 *   ⚠️ **la diferencia entre dos días NO es lo que produjiste**. Es el saldo, como una cuenta
 *   corriente. Aquí se enseña como saldo y en ningún sitio se le llama producción.
 *
 * ## La ceguera, otra vez
 * Un día sin fila no es «almacén vacío», es «Koru no estaba abierto». Por eso el eje del gráfico son
 * los **días observados** y no un calendario: dibujar los huecos como si fueran ceros convertiría
 * cada fin de semana sin jugar en un desplome que nunca ocurrió.
 */
function PiHistorico({
  subject,
  planets,
  schematics,
  p0table,
}: {
  subject?: number | "global";
  planets: Planet[] | null;
  schematics: SchemRec;
  p0table: P0Planets | null;
}) {
  const [hist, setHist] = useState<PiHistory | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    setHist(null);
    setErr(null);
    invoke<PiHistory>("get_pi_history", {
      characterId: subject === "global" || subject == null ? null : subject,
      limit: 1000,
    })
      .then(setHist)
      .catch((e) => setErr(String(e)));
  }, [subject]);

  const outIdx = useMemo(() => buildOutIndex(schematics), [schematics]);

  /** system_id → nombre, de las colonias que tienes AHORA. Un programa de una colonia que ya
   *  abandonaste no resuelve: se enseña el id en vez de inventarse un nombre. */
  const sysName = useMemo(() => {
    const m = new Map<number, string>();
    for (const p of planets ?? []) if (p.system_name) m.set(p.system_id, p.system_name);
    return m;
  }, [planets]);

  /** La serie del almacén, pivotada: un día por columna, un producto por línea. */
  const serie = useMemo(() => {
    if (!hist || hist.storage.length === 0) return null;
    const dias = [...new Set(hist.storage.map((s) => s[0]))].sort();
    const idx = new Map(dias.map((d, i) => [d, i]));
    const porTipo = new Map<number, number[]>();
    let total = 0;
    for (const [dia, tid, q] of hist.storage) {
      const arr = porTipo.get(tid) ?? new Array(dias.length).fill(0);
      arr[idx.get(dia) as number] = q;
      porTipo.set(tid, arr);
      total += q;
    }
    // Los que más pesan primero; el resto se quedan fuera del gráfico para que se lea algo.
    const orden = [...porTipo.entries()].sort(
      (a, b) => b[1].reduce((s, v) => s + v, 0) - a[1].reduce((s, v) => s + v, 0),
    );
    return { dias, orden, total };
  }, [hist]);

  if (err) return <p className="small fits-err">{tr("Histórico de PI")}: {err}</p>;
  if (!hist || hist.total_programs === 0) return null;

  const desde = hist.since ? hist.since.slice(0, 10) : null;
  const diasObservados = serie?.dias.length ?? 0;
  const programas = [...hist.programs].sort(
    (a, b) => Date.parse(b.install_time) - Date.parse(a.install_time),
  );

  return (
    <section className="pi-hist">
      <h3>{tr("Histórico de la PI")}</h3>
      {desde && (
        <p className="small muted prod-ceguera">
          {tr("Koru guarda esto desde el")} <strong>{desde}</strong>.{" "}
          {tr("Un día sin datos no es un almacén vacío: es que Koru no estaba abierto.")}
        </p>
      )}

      <div className="kpis">
        <Kpi label={tr("Programas registrados")} value={fmtSp(hist.total_programs)} />
        <Kpi label={tr("Días observados")} value={fmtSp(diasObservados)} />
        <Kpi
          label={tr("Colonias que aparecen")}
          value={fmtSp(new Set(hist.programs.map((p) => p.planet_id)).size)}
        />
      </div>

      {serie && serie.dias.length > 1 && (
        <>
          <h4>{tr("Lo que había en los almacenes")}</h4>
          <p className="small muted">{tr("Es el saldo de cada día: sube al extraer y baja al fabricar o lanzar. No es lo que extraes.")}</p>
          <MultiLineProgress
            labels={serie.dias.map((d) => d.slice(5))}
            series={serie.orden.slice(0, 8).map(([tid, values], i) => ({
              name: nombrePi(tid, schematics, outIdx, p0table),
              color: DONUT_COLORS[i % DONUT_COLORS.length],
              values,
            }))}
            fmt={fmtSp}
            /* Recta y no spline: son UNIDADES enteras, y la curva suave dibujaría existencias
               intermedias que nunca hubo. Misma regla que las gráficas de ratas. */
            straight
          />
          <p className="small muted">
            {/* Lo del saldo ya va bajo el título; aquí solo lo que dice el eje. */}
            {tr("El eje son los días con datos, no un calendario.")}
          </p>
        </>
      )}

      <button className="prod-fold" onClick={() => setAbierto((v) => !v)}>
        {abierto
          ? tr("Ocultar los programas")
          : `${tr("Ver los")} ${fmtSp(programas.length)} ${tr("programas de extracción")}`}
      </button>
      {abierto && (
        <table className="km-table">
          <thead>
            <tr>
              <th>{tr("Programado")}</th>
              <th>{tr("Sistema")}</th>
              <th>{tr("Producto")}</th>
              <th>{tr("Ritmo")}</th>
              <th>{tr("Caducó")}</th>
            </tr>
          </thead>
          <tbody>
            {programas.slice(0, 200).map((p) => {
              const ritmo =
                p.qty_per_cycle && p.cycle_time
                  ? `${fmtSp(Math.round((p.qty_per_cycle * 3600) / p.cycle_time))}/h`
                  : "—";
              return (
                <tr key={`${p.planet_id}:${p.install_time}`}>
                  <td>{p.install_time.slice(0, 16).replace("T", " ")}</td>
                  <td>{sysName.get(p.system_id) ?? p.system_id}</td>
                  <td>
                    {p.product_type_id
                      ? nombrePi(p.product_type_id, schematics, outIdx, p0table)
                      : "—"}
                  </td>
                  {/* El ritmo es el que ESI declaró AL INSTALARLO. En el juego el extractor rinde
                      menos según avanza el programa, así que esto es el ritmo de partida y no un
                      promedio: multiplicarlo por la duración daría de más. */}
                  <td title={tr("Ritmo declarado al instalar el programa, no promedio del ciclo.")}>
                    {ritmo}
                  </td>
                  <td>{p.expiry_time ? p.expiry_time.slice(0, 16).replace("T", " ") : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}

/** Explorador de cadenas P0→P4: los 68 esquemas + 15 P0 por tier, coloreados por tu estado.
 *  Verde = lo produces hoy · ámbar = tienes todos sus insumos directos (podrías añadir la
 *  fábrica / extractor) · gris = te falta. R1b (SPEC §2 "Cadenas"). */
function ChainsExplorer({
  schematics,
  p0table,
  mine,
  onPick,
}: {
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  mine: { planetTypes: Set<string>; p0: Set<number>; outputs: Set<number> };
  /// Clic en un producto P1-P4 → cargarlo en el planificador inverso.
  onPick: (sid: string) => void;
}) {
  const outIndex = useMemo(() => buildOutIndex(schematics), [schematics]);
  const p0set = useMemo(
    () => new Set<number>(p0table ? Object.keys(p0table.p0).map(Number) : []),
    [p0table],
  );

  const rows = useMemo(() => {
    if (!p0table) return [];
    const memo = new Map<number, number>();
    // ¿produces este typeID hoy? P0 = lo extraes; P1-P4 = sale de tus fábricas.
    const produces = (tid: number) => (p0set.has(tid) ? mine.p0.has(tid) : mine.outputs.has(tid));
    type Node = { tid: number; name: string; state: "green" | "amber" | "gray" };
    const out: { tier: number; nodes: Node[] }[] = [0, 1, 2, 3, 4].map((tier) => ({ tier, nodes: [] }));

    for (const [tidStr, info] of Object.entries(p0table.p0)) {
      const tid = Number(tidStr);
      const state: Node["state"] = mine.p0.has(tid)
        ? "green"
        : info.planets.some((pk) => mine.planetTypes.has(pk))
          ? "amber" // tienes el tipo de planeta, podrías poner el extractor
          : "gray";
      out[0].nodes.push({ tid, name: info.en, state });
    }
    for (const v of Object.values(schematics)) {
      const tid = v.out[0];
      const tier = tierOf(tid, schematics, outIndex, p0set, memo);
      if (tier < 1 || tier > 4) continue;
      const state: Node["state"] = mine.outputs.has(tid)
        ? "green"
        : v.in.every(([itid]) => produces(itid))
          ? "amber" // ya produces todos sus insumos directos
          : "gray";
      out[tier].nodes.push({ tid, name: getLang() === "es" ? v.n.es : v.n.en, state });
    }
    for (const r of out) r.nodes.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [schematics, p0table, mine, outIndex, p0set]);

  if (!p0table) return null;

  return (
    <div className="pi-chains">
      <h3>{tr("Cadenas P0→P4")}</h3>
      <p className="muted small">
        {tr("Lo que produces (verde), lo que podrías hacer con tus insumos (ámbar) y lo que te falta (gris).")}
      </p>
      {rows.map((row) => (
        <div key={row.tier} className="pi-chain-row">
          <span className="pi-chain-label">{`P${row.tier}`}</span>
          <div className="pi-chain-nodes">
            {row.nodes.map((n) => {
              const sid = outIndex.get(n.tid);
              const clickable = row.tier >= 1 && sid != null;
              return (
                <span
                  key={n.tid}
                  className={`pi-chip pi-chip-${n.state}${clickable ? " pi-chip-click" : ""}`}
                  title={n.name}
                  onClick={clickable ? () => onPick(sid) : undefined}
                >
                  <img src={typeIcon(n.tid, 32) ?? undefined} alt="" width={16} height={16} />
                  {n.name}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Planificador inverso: elige un producto PI y te dice qué P0 hacen falta, de qué tipos de
 *  planeta salen, y qué te falta según tus colonias actuales. R1b (SPEC §1.4 / §2). */
function InversePlanner({
  schematics,
  p0table,
  mine,
  target,
  onTarget,
}: {
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  mine: { planetTypes: Set<string>; p0: Set<number>; outputs: Set<number> };
  /// Objetivo controlado por el padre (para que el explorador de cadenas pueda cargarlo).
  target: string;
  onTarget: (sid: string) => void;
}) {
  const outIndex = useMemo(() => buildOutIndex(schematics), [schematics]);
  const p0set = useMemo(
    () => new Set<number>(p0table ? Object.keys(p0table.p0).map(Number) : []),
    [p0table],
  );

  // Opciones del selector: todos los productos P1–P4, ordenados por tier y nombre.
  const options = useMemo(() => {
    const memo = new Map<number, number>();
    const list = Object.entries(schematics).map(([sid, v]) => ({
      sid,
      name: getLang() === "es" ? v.n.es : v.n.en,
      tier: tierOf(v.out[0], schematics, outIndex, p0set, memo),
    }));
    list.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
    return list;
  }, [schematics, outIndex, p0set]);

  const plan = useMemo(() => {
    if (!target || !p0table) return null;
    const sch = schematics[target];
    if (!sch) return null;
    const foot = p0Footprint(sch.out[0], schematics, outIndex, p0set);
    const rows = [...foot.entries()]
      .map(([tid, qty]) => {
        const info = p0table.p0[String(tid)];
        const planets = info ? info.planets : [];
        return {
          tid,
          qty,
          name: info?.en ?? `#${tid}`,
          planets,
          haveP0: mine.p0.has(tid),
          havePlanet: planets.some((pk) => mine.planetTypes.has(pk)),
        };
      })
      .sort((a, b) => b.qty - a.qty);
    const neededPlanets = new Set<string>();
    for (const r of rows) for (const pk of r.planets) neededPlanets.add(pk);
    const missing = rows.filter((r) => !r.haveP0).length;
    return { sch, rows, neededPlanets, missing };
  }, [target, schematics, outIndex, p0set, p0table, mine]);

  if (Object.keys(schematics).length === 0 || !p0table) return null;

  return (
    <div className="pi-planner">
      <h3>{tr("Planificador inverso")}</h3>
      <p className="muted small">
        {tr("Elige qué quieres fabricar: te digo qué P0 hacen falta, de qué tipos de planeta salen, y qué te falta según tus colonias.")}
      </p>
      <select
        className="pi-select"
        value={target}
        onChange={(e) => onTarget(e.target.value)}
      >
        <option value="">{tr("— Elige un producto PI —")}</option>
        {options.map((o) => (
          <option key={o.sid} value={o.sid}>
            {`P${o.tier} · ${o.name}`}
          </option>
        ))}
      </select>

      {plan && (
        <div className="pi-plan">
          <div className="pi-row small">
            <strong>{tr("Receta")}:</strong>
            {plan.sch.in.map(([itid, iq]) => (
              <span key={itid} className="pi-prod">
                <img src={typeIcon(itid, 32) ?? undefined} alt="" width={18} height={18} />
                {fmtSp(iq)}
              </span>
            ))}
            <span className="muted">
              → {fmtSp(plan.sch.out[1])}/{Math.round(plan.sch.t / 60)}min
            </span>
          </div>

          <table className="pi-p0-table small">
            <thead>
              <tr>
                <th>{tr("P0 necesario")}</th>
                <th>{tr("por ciclo")}</th>
                <th>{tr("Tipos de planeta")}</th>
                <th title={tr("✓ ya lo extraes · ◐ tienes el planeta pero no ese extractor · ✗ te falta el tipo de planeta")}>
                  {tr("Tú")}
                </th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.tid} className={r.haveP0 ? "pi-ok" : r.havePlanet ? "pi-warn" : "pi-dead"}>
                  <td>
                    <img src={typeIcon(r.tid, 32) ?? undefined} alt="" width={16} height={16} />{" "}
                    {tr(r.name)}
                  </td>
                  <td>{fmtSp(Math.round(r.qty))}</td>
                  <td className="muted">{r.planets.map((pk) => tr(pk)).join(", ")}</td>
                  <td>{r.haveP0 ? "✓" : r.havePlanet ? "◐" : "✗"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="muted small">
            {tr("Cantidades por un ciclo del objetivo (ratios teóricos del árbol, no de tu producción real).")}{" "}
            {plan.missing === 0
              ? tr("Ya extraes todos los P0 que necesita.")
              : `${tr("Te faltan P0 por extraer:")} ${plan.missing}.`}
          </p>
        </div>
      )}
    </div>
  );
}

/** Detalle de pins de una colonia, agrupado FUNCIONALMENTE (sin listas mágicas de typeIDs). */
function ColonyPins({
  pins,
  schematics,
}: {
  pins: PlanetPin[];
  schematics: Record<string, PiSchematic>;
}) {
  const extractors = pins.filter((p) => p.extractor != null);
  const factories = pins.filter((p) => p.extractor == null && p.schematic_id != null);
  const storages = pins.filter(
    (p) => p.extractor == null && p.schematic_id == null && p.contents.length > 0,
  );
  return (
    <div className="pi-pins" onClick={(e) => e.stopPropagation()}>
      {extractors.length > 0 && (
        <div className="pi-pin-group small">
          <strong>⛏️ {tr("Extractores")}</strong>
          {extractors.map((p) => {
            const h = hoursUntil(p.expiry_time);
            const ex = p.extractor!;
            const programmed = !!(ex.product_type_id && ex.qty_per_cycle && ex.cycle_time);
            const cls = healthClass(programmed ? h : 0);
            return (
              <div key={p.pin_id} className={`pi-pin ${cls}`}>
                {programmed ? (
                  <>
                    <img src={typeIcon(ex.product_type_id!, 32) ?? undefined} alt="" width={18} height={18} />
                    <span>{fmtSp(Math.round((ex.qty_per_cycle! * 3600) / ex.cycle_time!))}/h</span>
                    <span className={`pi-expiry ${cls}`}>{h != null ? fmtHours(h) : "—"}</span>
                  </>
                ) : (
                  <span className="pi-dead-txt">{tr("sin programa")}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {factories.length > 0 && (
        <div className="pi-pin-group small">
          <strong>🏭 {tr("Fábricas")}</strong>
          {factories.map((p) => {
            const sch = schematics[String(p.schematic_id)];
            return (
              <div key={p.pin_id} className="pi-pin">
                {sch ? (
                  <>
                    <img src={typeIcon(sch.out[0], 32) ?? undefined} alt="" width={18} height={18} />
                    <span>{getLang() === "es" ? sch.n.es : sch.n.en}</span>
                    <span className="muted">
                      {sch.out[1]}/{Math.round(sch.t / 60)}min
                    </span>
                  </>
                ) : (
                  <span className="muted">#{p.schematic_id}</span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {storages.length > 0 && (
        <div className="pi-pin-group small">
          <strong>📦 {tr("Almacenes y launchpads")}</strong>
          {storages.map((p) => (
            <div key={p.pin_id} className="pi-pin">
              {p.contents.slice(0, 6).map((c) => (
                <span key={c.type_id} className="pi-prod" title={`${c.amount}`}>
                  <img src={typeIcon(c.type_id, 32) ?? undefined} alt="" width={16} height={16} />
                  {fmtSp(c.amount)}
                </span>
              ))}
              {p.contents.length > 6 && <span className="muted">+{p.contents.length - 6}</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
