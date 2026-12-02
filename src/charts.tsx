import { useState, useEffect } from "react";
import { fmtSp, fmtIsk, typeIcon, typeRender, daysAgo } from "./format";
import { tr } from "./i18n";
import type { NameCount } from "./types";

/** Máximo y mínimo de un array, SIN spread.
 *
 *  `Math.max(...arr)` mete un argumento por elemento en la pila de llamadas. Con un array grande
 *  lanza `RangeError: Maximum call stack size exceeded`, que en React desmonta el árbol entero y
 *  deja la ventana EN NEGRO. Y el límite no es fijo: depende de la pila disponible, así que colaba
 *  en dev y reventaba en la build de producción — un bug que solo veían los usuarios.
 *
 *  Historia real (2026-07-15): al teclear en el filtro de fechas de Minería hay un instante con el
 *  año a medias («0016»), el rango pasa a ser «del año 16 a hoy» y se generan cientos de miles de
 *  puntos diarios. Un bucle no tiene tope; el spread sí. **No volver a usar spread aquí.**
 *
 *  `seed` es el valor de partida (p. ej. 1 para que el eje nunca sea plano en 0). */
export function maxOf(arr: number[], seed: number): number {
  let m = seed;
  for (const v of arr) if (v > m) m = v;
  return m;
}
export function minOf(arr: number[], seed: number): number {
  let m = seed;
  for (const v of arr) if (v < m) m = v;
  return m;
}

// Icono de un tipo de EVE; cae a blueprint si la imagen normal falla.
export function TypeIcon({
  typeId,
  size = 32,
  className = "type-ico",
  blueprint = false,
}: {
  typeId: number;
  size?: number;
  className?: string;
  /** `true` → se pide DIRECTAMENTE la variante `bp`. El reintento de abajo ya salvaba el icono,
   *  pero antes gastaba una petición que el servidor rechaza con 400. Cuando quien llama YA SABE
   *  que es un plano (la fila trae su categoría), no hay razón para fallar primero: con muchos
   *  blueprints en el inventario eran decenas de peticiones perdidas en cada carga. */
  blueprint?: boolean;
}) {
  const url = (bp: boolean) =>
    bp ? `https://images.evetech.net/types/${typeId}/bp?size=${size}` : typeIcon(typeId, size);
  const [src, setSrc] = useState(url(blueprint));
  useEffect(() => setSrc(url(blueprint)), [typeId, size, blueprint]);
  return (
    <img
      className={className}
      src={src}
      alt=""
      loading="lazy"
      onError={() => {
        const bp = `https://images.evetech.net/types/${typeId}/bp?size=${size}`;
        if (src !== bp) setSrc(bp);
      }}
    />
  );
}

// Icono de una capa del mapa: arte real de EVE si tiene typeId, si no el emoji.
/** Icono de una capa del mapa. Tres fuentes, por orden: el ESCUDO de una facción, el icono de un
 *  typeID, o el emoji de reserva. Los escudos entran porque hay capas que NO son un objeto sino una
 *  facción entera —Incursiones ES Sansha—, y ahí un módulo cualquiera contaría peor la historia.
 *  Mismos IDs que el selector de temas (`themePicker.tsx`). */
export function OverlayIcon({
  o,
}: {
  o: { icon: string; typeId?: number; factionId?: number };
}) {
  if (o.factionId)
    return (
      <img
        src={`https://images.evetech.net/corporations/${o.factionId}/logo?size=32`}
        alt=""
        loading="lazy"
      />
    );
  return o.typeId ? <img src={typeIcon(o.typeId, 32)} alt="" loading="lazy" /> : <>{o.icon}</>;
}

// Lista top-N con icono opcional.
export function TopList({
  title,
  items,
  icon,
}: {
  title: string;
  items: NameCount[];
  icon?: "icon" | "render";
}) {
  return (
    <div className="top-list">
      <h4>{title}</h4>
      {items.length === 0 && <p className="muted small">{tr("Sin datos.")}</p>}
      <ol className={icon ? "with-ico" : ""}>
        {items.map((it) => (
          <li key={it.id}>
            {icon &&
              (icon === "render" ? (
                <img className="type-ico" src={typeRender(it.id)} alt="" loading="lazy" />
              ) : (
                <TypeIcon typeId={it.id} />
              ))}
            {it.name ?? `#${it.id}`} <span className="muted">({it.count})</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

// Paleta estable para donuts y series multilínea.
export const DONUT_COLORS = [
  "#4f9cff", "#a371f7", "#3fb950", "#d29922", "#db61a2",
  "#e5534b", "#2dd4bf", "#f0883e", "#8b949e", "#6e7681",
];

/** El tono de un margen, beneficio o balance CON SIGNO. ⚠️ Un cero no lleva color (docs/ESTILO.md,
 *  regla 1): con `>= 0 ? "pos"` un neto de exactamente 0 salía en verde, como si fuera bien. */
export function tonoSigno(v: number): "pos" | "neg" | undefined {
  return v > 0 ? "pos" : v < 0 ? "neg" : undefined;
}

/** El tono de una eficacia ISK (destruido / (destruido + perdido)). UNA función para las tres que
 *  hay (las dos de PvP y la de Actividad): antes cada una llevaba su propia condición y la de
 *  Actividad iba sin color. Sin ISK en juego la eficacia vale 0 sin significar nada (el backend
 *  devuelve 0 si no hay denominador), y salía en ROJO: ahí, neutro. Con ISK, un 0 % sí es un dato
 *  (todo lo que entró en juego se perdió) y se queda en rojo. */
export function tonoEficacia(eficacia: number, iskDestruido: number, iskPerdido: number): "pos" | "neg" | undefined {
  if (iskDestruido + iskPerdido <= 0) return undefined;
  return eficacia >= 50 ? "pos" : "neg";
}

export function Kpi({
  label,
  value,
  tone,
  pie,
}: {
  label: string;
  value: number | string;
  /** El juicio de la cifra (regla 1 de ESTILO): "pos" verde, "neg" rojo (se pierde), "ojo" ámbar
   *  (hay que mirarlo, pero no se pierde nada todavía). Sin tono, neutro: un cero no lleva color. */
  tone?: "pos" | "neg" | "ojo";
  /** Una línea pequeña debajo de la cifra (`.ko-cifra-pie`): el ISK de unas kills, la variación
   *  frente al mes anterior. Lo que no es la cifra pero la explica. */
  pie?: React.ReactNode;
}) {
  // ★ Pinta la MISMA pieza que la franja del plan (`.ko-cifra`, docs/ESTILO.md): una sola
  // definición en App.css, no dos copias que se separen con el tiempo. La etiqueta ARRIBA.
  // ⚠️ El tono va en `.ko-cifra-valor.ok` / `.mal`, NO en `kpi-pos` / `kpi-neg`: esas dos clases
  // siguen sueltas en tablas (escalaciones, fichaRun) SIN color a día de hoy, y una regla suya
  // global las encendería todas de rebote. Se deciden una a una en la tanda de tablas.
  return (
    <div className="ko-cifra">
      <span className="ko-etiqueta">{label}</span>
      <span
        className={`ko-cifra-valor${tone === "pos" ? " ok" : tone === "neg" ? " mal" : tone === "ojo" ? " ko-ojo" : ""}`}
      >{value}</span>
      {pie != null && <span className="ko-cifra-pie">{pie}</span>}
    </div>
  );
}

// Cabecera de tabla ordenable.
export function Th({
  label,
  col,
  sort,
  onSort,
}: {
  label: string;
  col: string;
  sort: { col: string; dir: 1 | -1 };
  onSort: (col: string) => void;
}) {
  const active = sort.col === col;
  return (
    <th className="th-sort" onClick={() => onSort(col)} title={tr("Ordenar")}>
      {label} <span className="th-arrow">{active ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
    </th>
  );
}

// Gráfica de barras horizontales reutilizable (SVG/CSS propio, sin dependencias).
export function Bars({
  items,
  color = "#4f9cff",
  fmt = fmtSp,
}: {
  items: { label: string; value: number }[];
  color?: string;
  fmt?: (n: number) => string;
}) {
  if (items.length === 0) return <p className="muted small">Sin datos.</p>;
  const max = maxOf(items.map((i) => i.value), 1); // spread NO: ver el comentario de maxOf
  const total = items.reduce((s, i) => s + i.value, 0);
  return (
    <div className="bars">
      {items.map((it, i) => {
        const pct = total > 0 ? (it.value / total) * 100 : 0;
        return (
          <div
            className="bar-row"
            key={i}
            title={`${it.label}: ${fmt(it.value)} · ${pct.toFixed(1)}% del total`}
          >
            <span className="bar-label">{it.label}</span>
            <span className="bar-track">
              <span
                className="bar-fill"
                style={{ width: `${Math.max((it.value / max) * 100, 1.5)}%`, background: color }}
              />
            </span>
            <span className="bar-val">{fmt(it.value)}</span>
          </div>
        );
      })}
    </div>
  );
}

// Path recto, de punto a punto. Para magnitudes de CUENTA (ratas, especiales, fallos): la spline
// sobrepasa los puntos —dibujaba 8,2 ratas faction donde hubo 8— e interpola entre ellos valores que
// nunca existieron, como media capital. Con ISK eso es una aproximación razonable; con enteros, no.
function linePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  return pts.map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
}

// Path suave (Catmull-Rom → bézier) que pasa por todos los puntos.
function smoothPath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M${pts[0].x} ${pts[0].y}`;
  let d = `M${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }
  return d;
}

// Un "paso bonito" ≥ v: 1, 2, 2,5 o 5 por una potencia de 10. Sin esto, el eje Y se dibuja en cuartos
// del máximo crudo y salen etiquetas como `438.300,75` — con decimales en unidades de daño, y tan
// largas que el margen izquierdo las recorta.
function niceStep(v: number): number {
  if (!(v > 0)) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const m = v / pow;
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return nice * pow;
}

// Extremos del eje redondeados a múltiplos del paso, y las marcas que caen dentro. El número de
// divisiones NO es fijo: forzarlo a 4 obligaba a duplicar el paso cuando hay negativos, y el eje se
// estiraba al doble de lo necesario (−50 B … 150 B para unos datos de −4 B a 76 B).
function niceScale(min: number, max: number, target = 4): { lo: number; hi: number; ticks: number[] } {
  // Todo lo que dibujamos (ISK, unidades, daño, DPS) es entero: con un recorrido diminuto, un paso
  // fraccionario solo produciría `0,25` repetidos.
  const step = Math.max(niceStep((max - min) / target || 1), max - min <= target ? 1 : 0);
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
  return { lo, hi: hi > lo ? hi : lo + step, ticks };
}

// Varias curvas suaves superpuestas. Leyenda que aísla una serie al pulsarla; soporta negativos.
export function MultiLineProgress({
  labels,
  series,
  fmt = fmtIsk,
  legend = true,
  straight = false,
}: {
  labels: string[];
  series: { name: string; color: string; values: number[]; dash?: boolean }[];
  fmt?: (n: number) => string;
  /// false = sin leyenda propia (el contenedor gestiona qué series entran).
  legend?: boolean;
  /// true = líneas rectas entre puntos, sin suavizar. Para magnitudes enteras: la spline sobrepasa e
  /// interpola valores que nunca ocurrieron. Por defecto false, así ninguna gráfica existente cambia.
  straight?: boolean;
}) {
  const path = straight ? linePath : smoothPath;
  const [iso, setIso] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const [allChips, setAllChips] = useState(false);
  if (labels.length === 0) return <p className="muted small">Sin datos.</p>;
  const vis = legend && iso ? series.filter((s) => s.name === iso) : series;
  // Con muchas series (90 menas) la leyenda se come la pantalla. Mostramos las primeras —que vienen
  // ordenadas por peso— y el resto tras un clic. La serie aislada se mantiene siempre visible.
  const CHIPS = 14;
  const overflow = series.length - CHIPS;
  const chips =
    allChips || overflow <= 0
      ? series
      : series.filter((s, i) => i < CHIPS || s.name === iso);
  const n = labels.length;
  const W = 760;
  const H = 250;
  const PADR = 14;
  const PADTOP = 14;
  const PADBOT = 26;
  const flat = vis.flatMap((s) => s.values);
  // El eje se estira a números redondos: si no, las divisiones son cuartos del máximo crudo y las
  // etiquetas salen con decimales (`438.300,75`) y demasiado largas para el margen.
  // OJO: NO usar `Math.max(...flat)`. El spread mete un argumento por elemento y con un array grande
  // revienta la pila (`RangeError: Maximum call stack size exceeded`) y deja la app EN NEGRO. Pasó
  // de verdad: al teclear en el filtro de fechas hay un instante con el año a medias («0016»), el
  // rango se vuelve «del año 16 a hoy» y salen cientos de miles de puntos. El límite depende de la
  // pila disponible, así que en dev colaba y en release petaba. Recorrer el array no tiene tope.
  const { lo: dMin, hi: dMax, ticks } = niceScale(minOf(flat, 0), maxOf(flat, 1));
  const span = dMax - dMin || 1;
  // El margen izquierdo se ajusta a la etiqueta más larga. Fijarlo recortaba `246.556.019.418` por la
  // izquierda en las gráficas de ISK, que es donde más dígitos hay.
  const yLabels = ticks.map(fmt);
  // Aquí el spread SÍ es seguro: `yLabels` son las divisiones del eje (~5), no los datos.
  const PADL = Math.min(140, 20 + Math.max(...yLabels.map((s) => s.length)) * 6.6);
  const plotW = W - PADL - PADR;
  const plotH = H - PADTOP - PADBOT;
  const baseY = PADTOP + plotH;
  const x = (i: number) => (n === 1 ? PADL + plotW / 2 : PADL + (i / (n - 1)) * plotW);
  const y = (v: number) => baseY - ((v - dMin) / span) * plotH;
  const zeroY = y(0);
  const step = Math.max(1, Math.ceil(n / 7));
  const uid = labels.length + "-" + vis.length;
  return (
    <div className="line-wrap">
      {legend && (
        <div className="multiline-legend">
          <button className={`mll-chip${iso == null ? " active" : ""}`} onClick={() => setIso(null)}>
            {tr("Todos")}
          </button>
          {chips.map((s) => (
            <button
              key={s.name}
              className={`mll-chip${iso === s.name ? " active" : ""}`}
              onClick={() => setIso((p) => (p === s.name ? null : s.name))}
              title={s.name}
            >
              <i style={{ background: s.color }} /> {s.name}
            </button>
          ))}
          {overflow > 0 && (
            <button className="mll-chip mll-more" onClick={() => setAllChips((v) => !v)}>
              {allChips ? tr("ver menos") : `+${overflow} ${tr("más")}`}
            </button>
          )}
        </div>
      )}
      <svg
        className="ml-svg"
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          {vis.map((s, si) => (
            <linearGradient key={s.name} id={`mlg-${uid}-${si}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={s.color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
          <filter id={`mlglow-${uid}`} x="-5%" y="-20%" width="110%" height="140%">
            <feDropShadow dx="0" dy="0" stdDeviation="2.2" floodColor="#000" floodOpacity="0.5" />
          </filter>
        </defs>
        {ticks.map((t, gi) => {
          const gy = y(t);
          return (
            <g key={gi}>
              <line x1={PADL} y1={gy} x2={W - PADR} y2={gy} stroke="rgba(255,255,255,0.06)" />
              <text x={PADL - 8} y={gy + 3} textAnchor="end" className="ml-ylabel">
                {yLabels[gi]}
              </text>
            </g>
          );
        })}
        {dMin < 0 && (
          <line x1={PADL} y1={zeroY} x2={W - PADR} y2={zeroY} stroke="rgba(255,255,255,0.25)" strokeDasharray="3 3" />
        )}
        {vis.length <= 2 &&
          vis.map((s, si) => (
            <path
              key={`a-${s.name}`}
              d={`${path(s.values.map((v, i) => ({ x: x(i), y: y(v) })))} L${x(n - 1).toFixed(1)} ${zeroY.toFixed(1)} L${x(0).toFixed(1)} ${zeroY.toFixed(1)} Z`}
              fill={`url(#mlg-${uid}-${si})`}
            />
          ))}
        {vis.map((s) => (
          <path
            key={s.name}
            d={path(s.values.map((v, i) => ({ x: x(i), y: y(v) })))}
            fill="none"
            stroke={s.color}
            strokeWidth={iso ? 2.6 : 2}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={s.dash ? "6 4" : undefined}
            filter={`url(#mlglow-${uid})`}
          />
        ))}
        {labels.map((lab, i) => (
          <g key={i}>
            {hover === i && (
              <line x1={x(i)} y1={PADTOP} x2={x(i)} y2={baseY} stroke="rgba(255,255,255,0.18)" />
            )}
            {hover === i &&
              vis.map((s) => (
                <circle key={s.name} cx={x(i)} cy={y(s.values[i])} r={3.6} fill={s.color} stroke="#0d121a" strokeWidth={1} />
              ))}
            <rect
              x={i === 0 ? PADL : x(i) - plotW / (n - 1) / 2}
              y={PADTOP}
              width={n === 1 ? plotW : plotW / (n - 1)}
              height={plotH}
              fill="transparent"
              onMouseEnter={() => setHover(i)}
            />
            {i % step === 0 && (
              <text
                x={x(i)}
                y={H - 8}
                textAnchor={i === 0 ? "start" : i === n - 1 ? "end" : "middle"}
                className="combo-xlabel"
              >
                {lab}
              </text>
            )}
          </g>
        ))}
      </svg>
      {hover != null && (
        <div className="combo-tip">
          <strong>{labels[hover]}</strong>
          {/* Solo las series que aportan algo en ESTE punto, de mayor a menor. Con muchas series
              (p. ej. 90 menas) listarlas todas a cero convierte el tooltip en ruido ilegible.
              La primera serie (Total/referencia) se mantiene siempre para no perder el contexto.
              OJO: `!== 0`, no `> 0`. Hay series que pueden ser NEGATIVAS (p. ej. "No ingresado"
              cuando cobras ESS atrasado) y esconderlas sería justo ocultar el dato interesante. */}
          {vis
            .map((s, si) => ({ s, si, v: s.values[hover] ?? 0 }))
            .filter((e) => e.si === 0 || e.v !== 0)
            .sort((a, b) => (a.si === 0 ? -1 : b.si === 0 ? 1 : b.v - a.v))
            .map(({ s, v }) => (
              <span key={s.name} style={{ color: s.color }}>
                {s.name}: {fmt(v)}
              </span>
            ))}
        </div>
      )}
    </div>
  );
}

export function Donut({
  items,
  fmt = (n: number) => n.toLocaleString("es-ES"),
}: {
  items: { label: string; value: number }[];
  fmt?: (n: number) => string;
}) {
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [hover, setHover] = useState<number | null>(null);
  const all = items.map((it, i) => ({ ...it, i })).filter((it) => it.value > 0);
  if (all.length === 0) return <p className="muted small">Sin datos.</p>;
  const visible = all.filter((it) => !hidden.has(it.i));
  const total = visible.reduce((s, it) => s + it.value, 0);
  const R = 60;
  const C = 2 * Math.PI * R;
  let acc = 0;
  const hovered = hover != null ? items[hover] : null;
  const hoveredPct =
    hovered && total > 0 && !hidden.has(hover as number) ? (hovered.value / total) * 100 : null;

  const toggle = (i: number) =>
    setHidden((s) => {
      const n = new Set(s);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <div className="donut-wrap">
      <div className="donut-chart">
        <svg viewBox="0 0 160 160" className="donut-svg">
          <g transform="rotate(-90 80 80)">
            {visible.map((it) => {
              const frac = total > 0 ? it.value / total : 0;
              const dash = frac * C;
              const off = -acc;
              acc += dash;
              const dim = hover != null && hover !== it.i;
              return (
                <circle
                  key={it.i}
                  cx="80"
                  cy="80"
                  r={R}
                  fill="none"
                  stroke={DONUT_COLORS[it.i % DONUT_COLORS.length]}
                  strokeWidth={hover === it.i ? 26 : 22}
                  strokeDasharray={`${dash} ${C - dash}`}
                  strokeDashoffset={off}
                  opacity={dim ? 0.35 : 1}
                  style={{ cursor: "pointer", transition: "stroke-width .1s, opacity .1s" }}
                  onMouseEnter={() => setHover(it.i)}
                  onMouseLeave={() => setHover(null)}
                >
                  <title>{`${it.label}: ${fmt(it.value)} (${((it.value / total) * 100).toFixed(1)}%)`}</title>
                </circle>
              );
            })}
          </g>
        </svg>
        <div className="donut-center">
          {hovered && hoveredPct != null ? (
            <>
              <strong>{hoveredPct.toFixed(1)}%</strong>
              <span>{hovered.label}</span>
            </>
          ) : (
            <>
              <strong>{fmt(total)}</strong>
              <span>total</span>
            </>
          )}
        </div>
      </div>
      <ul className="donut-legend">
        {all.map((it) => {
          const off = hidden.has(it.i);
          const pct = total > 0 && !off ? (it.value / total) * 100 : 0;
          return (
            <li
              key={it.i}
              className={off ? "is-off" : ""}
              title="Clic para ocultar/mostrar"
              onClick={() => toggle(it.i)}
              onMouseEnter={() => !off && setHover(it.i)}
              onMouseLeave={() => setHover(null)}
            >
              <span
                className="donut-dot"
                style={{ background: DONUT_COLORS[it.i % DONUT_COLORS.length] }}
              />
              <span className="donut-leg-label">{it.label}</span>
              <span className="donut-leg-val">{off ? "oculto" : `${fmt(it.value)} · ${pct.toFixed(0)}%`}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// Presets de rango reutilizables para todas las gráficas temporales: 90 días (defecto) · Este año ·
// selector de año concreto · Todo. Evita mostrar de golpe el acumulado histórico (poco fiel a "ahora").
export function RangePresets({
  from,
  to,
  setFrom,
  setTo,
  years,
}: {
  from: string;
  to: string;
  setFrom: (s: string) => void;
  setTo: (s: string) => void;
  years?: number[];
}) {
  const year = new Date().getUTCFullYear();
  const isAll = !from && !to;
  const pickedYear = from.endsWith("-01-01") && to.endsWith("-12-31") && from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : "";
  return (
    <div className="range-presets">
      <div className="seg seg-sm">
        <button
          className={from === daysAgo(90) && !to ? "active" : ""}
          onClick={() => {
            setFrom(daysAgo(90));
            setTo("");
          }}
        >
          {tr("90 días")}
        </button>
        <button
          className={from === `${year}-01-01` && !to ? "active" : ""}
          onClick={() => {
            setFrom(`${year}-01-01`);
            setTo("");
          }}
        >
          {tr("Este año")}
        </button>
        <button className={isAll ? "active" : ""} onClick={() => { setFrom(""); setTo(""); }}>
          {tr("Todo")}
        </button>
      </div>
      {years && years.length > 0 && (
        <select
          className="range-year"
          value={pickedYear}
          onChange={(e) => {
            const y = e.target.value;
            if (y) {
              setFrom(`${y}-01-01`);
              setTo(`${y}-12-31`);
            }
          }}
        >
          <option value="">{tr("Año…")}</option>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
