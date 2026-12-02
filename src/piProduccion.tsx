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
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr, getLang } from "./i18n";
import { fmtSp, fmtIsk, typeIcon } from "./format";
import { Kpi } from "./charts";
import type { Planet, PlanetPin, PiSchematic } from "./types";
import { fmtHours, healthClass, hoursUntil, type ColonyCalc } from "./piComun";

/** La pestaña Producción: cifras, avisos y tarjetas de colonia, como estaban. */
export function PiProduccion({
  planets,
  colonies,
  schematics,
  preciosError,
}: {
  planets: Planet[];
  colonies: ColonyCalc[];
  schematics: Record<string, PiSchematic>;
  /** La carga de precios falló: se dice, y no se confunde con «sin precio». */
  preciosError: string | null;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [alertHours, setAlertHours] = useState<number[] | null>(null); // umbrales de alarma (horas)
  const [alertHoursText, setAlertHoursText] = useState("");
  /** Interruptor maestro de los avisos de PI (meta "pi_alerts_on"). ON por defecto. */
  const [alertsOn, setAlertsOn] = useState(true);

  useEffect(() => {
    invoke<number[]>("get_pi_alert_hours")
      .then((h) => {
        setAlertHours(h);
        setAlertHoursText(h.join(", "));
      })
      .catch(() => {});
    invoke<boolean>("get_pi_alerts_on").then(setAlertsOn).catch(() => {});
  }, []);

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
        {!allPriced && !preciosError && ` ${tr("* Algún producto sin precio de mercado aún: sincroniza y vuelve.")}`}
      </p>
      {preciosError && (
        <div className="ko-franja ojo">
          {tr("No se pudieron cargar los precios")}: {preciosError}
        </div>
      )}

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
    </>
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
