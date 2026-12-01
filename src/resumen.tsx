// Sección Resumen: balance del mes, ingresos/gastos por categoría con comparativa vs mes previo.
// Extraído de App.tsx. DeltaBadge (variación %) y CatTable (tabla por categoría) son internos.
import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr } from "./i18n";
import { fmtIsk, MONTH_NAMES } from "./format";
import { Donut, DONUT_COLORS, Kpi, tonoSigno } from "./charts";
import type { FinancialSummary, CategorySum } from "./types";

// Fecha (YYYY-MM-DD) de hace N días, para acotar las gráficas a una ventana reciente por defecto.
function DeltaBadge({ cur, prev, invert = false }: { cur: number; prev: number; invert?: boolean }) {
  let txt: string;
  let dir: number; // 1 sube, -1 baja, 0 igual
  if (prev === 0) {
    if (cur === 0) {
      txt = "—";
      dir = 0;
    } else {
      txt = tr("nuevo");
      dir = 1;
    }
  } else {
    const p = ((cur - prev) / Math.abs(prev)) * 100;
    const arrow = p > 0 ? "↑" : p < 0 ? "↓" : "→";
    txt = `${arrow} ${Math.abs(p).toFixed(1)}%`;
    dir = p > 0.05 ? 1 : p < -0.05 ? -1 : 0;
  }
  const good = invert ? dir < 0 : dir > 0;
  const bad = invert ? dir > 0 : dir < 0;
  const cls = good ? "delta-pos" : bad ? "delta-neg" : "delta-flat";
  return <span className={`delta ${cls}`}>{txt}</span>;
}

function CatTable({ rows, invert }: { rows: CategorySum[]; invert: boolean }) {
  if (rows.length === 0) return <p className="muted small">{tr("Sin movimientos.")}</p>;
  return (
    <table className="km-table cat-table">
      <thead>
        <tr>
          <th>{tr("Categoría")}</th>
          <th style={{ textAlign: "right" }}>ISK</th>
          <th style={{ textAlign: "right" }}>{tr("vs anterior")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td>
              <span className="cat-dot" style={{ background: DONUT_COLORS[i % DONUT_COLORS.length] }} />
              {tr(r.category)}
            </td>
            <td style={{ textAlign: "right" }}>{fmtIsk(r.isk)}</td>
            <td style={{ textAlign: "right" }}>
              <DeltaBadge cur={r.isk} prev={r.prev_isk} invert={invert} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ---- Caché de MÓDULO (vive lo que la app, muere al cerrarla) ----
// El trato de siempre (ver inventario.tsx): se pinta lo último conocido al instante y se re-pide
// DETRÁS. Esta vista ya estaba MEDIO preparada — el «· actualizando…» existe desde el principio —
// pero al salir de la pestaña se desmontaba y perdía todo, así que volver era empezar en blanco.
// Y es la primera pantalla que ves al abrir Koru.
// ⚠️ LA CLAVE. Los periodos cambian con el sujeto; el resumen cambia con el sujeto Y con el mes.
// Si el mes no entrara en la clave, elegir otro mes te pintaría el anterior como bueno y sin un
// solo error en pantalla — la peor clase de fallo, y la razón de convertir de una en una.
const cachePeriodos = new Map<string, string[]>();
const cacheResumen = new Map<string, FinancialSummary>();

export function ResumenView({ subject }: { subject: number | "global" }) {
  const isGlobal = subject === "global";
  const [periods, setPeriods] = useState<string[] | null>(null);
  const [period, setPeriod] = useState<string>("");
  const [data, setData] = useState<FinancialSummary | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    const clave = String(subject);
    // Los meses conocidos, ya: sin esto la vista se queda en «Cargando…» aunque la respuesta sea
    // idéntica a la de hace diez segundos. El mes elegido se conserva si sigue existiendo.
    const previos = cachePeriodos.get(clave);
    if (previos) {
      setPeriods(previos);
      setPeriod((p) => (p && previos.includes(p) ? p : previos[0] ?? ""));
    }
    (async () => {
      try {
        const ps = isGlobal
          ? await invoke<string[]>("get_summary_periods_global")
          : await invoke<string[]>("get_summary_periods", { characterId: subject });
        cachePeriodos.set(clave, ps); // se guarda aunque la vista ya no esté montada
        if (!alive) return;
        setPeriods(ps);
        setPeriod((p) => (p && ps.includes(p) ? p : ps[0] ?? ""));
      } catch {
        if (alive) setPeriods([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [subject]);

  useEffect(() => {
    if (!period) return;
    let alive = true;
    const clave = `${subject}|${period}`;
    const previo = cacheResumen.get(clave);
    if (previo) setData(previo);
    setBusy(true);
    (async () => {
      try {
        const d = isGlobal
          ? await invoke<FinancialSummary>("get_summary_global", { period })
          : await invoke<FinancialSummary>("get_summary", { characterId: subject, period });
        cacheResumen.set(clave, d);
        if (alive) setData(d);
      } catch {
        // Si la re-lectura falla, se BORRA lo cacheado en vez de dejarlo puesto: un número que
        // no se ha podido confirmar no puede seguir en pantalla como si nada.
        if (alive) setData(null);
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [subject, period]);

  if (periods === null) return <p className="muted">{tr("Cargando…")}</p>;
  if (periods.length === 0)
    return (
      <p className="muted small">
        {tr("Sin movimientos en el journal. Sincroniza la wallet de tus personajes (sección Wallet) para ver tu resumen.")}
      </p>
    );

  const years = [...new Set(periods.map((p) => p.slice(0, 4)))];
  const curYear = period.slice(0, 4);
  const curMonth = period.slice(5, 7);
  const monthsOfYear = periods.filter((p) => p.startsWith(curYear));

  return (
    <>
      <div className="resumen-period">
        <span className="rp-label">📅 {tr("Período")}</span>
        <select
          value={curYear}
          onChange={(e) => {
            const y = e.target.value;
            const first = periods.find((p) => p.startsWith(y));
            if (first) setPeriod(first);
          }}
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <select value={period} onChange={(e) => setPeriod(e.target.value)}>
          {monthsOfYear.map((p) => (
            <option key={p} value={p}>
              {tr(MONTH_NAMES[parseInt(p.slice(5, 7), 10) - 1])}
            </option>
          ))}
        </select>
        <span className="rp-show">
          {tr("Mostrando")} {tr(MONTH_NAMES[parseInt(curMonth, 10) - 1])} {curYear}
          {busy ? ` · ${tr("actualizando…")}` : ""}
        </span>
      </div>

      {data && (
        <>
          {/* La franja de siempre (`Kpi`). Ingresos y Gastos en NEUTRO: son totales, no juzgan
              (docs/ESTILO.md, regla 1). El juicio está en el Balance, con signo, y en el pie:
              mejor o peor que el mes anterior (en Gastos, subir es peor: `invert`). */}
          <div className="kpis">
            <Kpi
              label={tr("Balance del mes")}
              value={fmtIsk(data.net)}
              tone={tonoSigno(data.net)}
              pie={<DeltaBadge cur={data.net} prev={data.prev_net} />}
            />
            <Kpi
              label={tr("Ingresos")}
              value={fmtIsk(data.income_total)}
              pie={<DeltaBadge cur={data.income_total} prev={data.prev_income_total} />}
            />
            <Kpi
              label={tr("Gastos")}
              value={fmtIsk(data.expense_total)}
              pie={<DeltaBadge cur={data.expense_total} prev={data.prev_expense_total} invert />}
            />
          </div>

          <div className="resumen-grid">
            <div className="panel resumen-panel">
              <h4>{tr("Distribución de ingresos")}</h4>
              <Donut items={data.income_by_category.map((c) => ({ label: c.category, value: c.isk }))} fmt={fmtIsk} />
            </div>
            <div className="panel resumen-panel">
              <h4>{tr("Ingresos por categoría")}</h4>
              <CatTable rows={data.income_by_category} invert={false} />
            </div>
            <div className="panel resumen-panel">
              <h4>{tr("Distribución de gastos")}</h4>
              <Donut items={data.expense_by_category.map((c) => ({ label: c.category, value: c.isk }))} fmt={fmtIsk} />
            </div>
            <div className="panel resumen-panel">
              <h4>{tr("Gastos por categoría")}</h4>
              <CatTable rows={data.expense_by_category} invert={true} />
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* ---------- Actividad PvP (diaria + horas calientes) ---------- */
