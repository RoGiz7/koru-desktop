// Fabricación · fase 3: la pestaña «En marcha» (tablero D del boceto). Pinta lo que sale de
// src/fabEnMarcha.ts, src/fabRanuras.ts y src/fabCalendario.ts: aquí no se cuenta nada.
//
//   · Cifras arriba; debajo, en Visual, una fila por personaje con su resumen de ranuras y una línea
//     de tiempo desde ahora; en Tablas, la lista en una tabla. «Lo siguiente» (la cola), en las dos.
//   · Lo que corre va en barra LLENA; lo programado, en HUECO (solo borde): «Ver lo programado».
//   · Un personaje sin trabajos sale igual, con sus ranuras. Sin ningún trabajo, la pantalla lo dice
//     y enseña igualmente las ranuras y la cola: quien no tiene nada lanzado es el caso de partida.
//
// ⚠️ Color: neutro. Verde solo en «Para recoger» (confirma que algo está listo: ESTILO, regla 1).
//   Pausado NO es ámbar: no es un dato sin leer, es un estado (decidido el 04-12).
//
// Fase 4a: cada trabajo lleva su «Para: …» y un selector para decir de qué pedido es (antes, escondido
// en el formulario de un pedido de Plan de producción). Se guarda con `order_job_set`, en la misma
// tabla. La regla de qué dice «Para:», en `paraDe` (src/fabPedidos.ts): el plan manda; lo asignado
// a un pedido cerrado no cuenta para nadie y se enseña tal cual, no como «sin objetivo».
import { useState, type ReactNode } from "react";
import { usePref } from "./usePref";
import { tr } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import { Kpi } from "./charts";
import type { ObjetivoPlan } from "./fabPlan.ts";
import type { EnMarcha, FilaEnMarcha } from "./fabEnMarcha.ts";
import type { Ranuras, RanurasPj } from "./fabRanuras.ts";
import type { Calendario, TrabajoCalendario } from "./fabCalendario.ts";
import type { Posible } from "./fabPosible.ts";
import { Instalaciones, SelectorVista, duracion, fechaCorta, runsTexto, type VistaFab } from "./fabPlanComun";
import type { Facility } from "./fabCuenta.ts";
import { ColaSiguiente } from "./fabCalendarioVista";
import type { ProductionOrder } from "./pedidosPlan";
import { aMano, asignacionDe, nombrePedido, opcionesAsignar, paraDe, valorAsignacion, type OpcionAsignar } from "./fabPedidos.ts";

type Escala = "36h" | "7d" | "todo";
const esEscala = (v: unknown): v is Escala => v === "36h" || v === "7d" || v === "todo";
const H = 3600 * 1000;

export function FabEnMarchaVista(props: {
  enMarcha: EnMarcha | null;
  ranuras: Ranuras | null;
  cal: Calendario | null;
  objetivos: ObjetivoPlan[];
  /** El plan aún no está: «para qué» no se sabe todavía. */
  planListo: boolean;
  ahora: number;
  chunkH: number;
  setChunkH: (h: number) => void;
  nombre: (t: number) => string;
  nombrePj: (id: number) => string;
  nombreObjetivo: (orderId: number | null) => string;
  skillNames: Record<string, string>;
  fabricas: Facility[];
  reactores: Facility[];
  fab: Facility | null;
  reactor: Facility | null;
  onFab: (id: number) => void;
  onReactor: (id: number) => void;
  vista: VistaFab;
  setVista: (v: VistaFab) => void;
  posible: Posible | null;
  /** Abrir esta pieza en Plan (pulsar una fila de la cola). */
  onAbrir: (tid: number, orderId: number | null) => void;
  /** Fase 4a: todos los pedidos, lo asignado a mano (null = aún no leído) y cómo guardarlo. */
  orders: ProductionOrder[];
  asignados: Map<number, number> | null;
  onAsignar: (jobId: number, valor: string) => Promise<boolean>;
  ocupado: boolean;
}) {
  const { vista, setVista } = props;
  const [escala, setEscala] = usePref<Escala>("koru-fab-escala", "36h", esEscala);
  // usePref guarda texto o número: el interruptor va como 0 / 1.
  const [verProg, setVerProg] = usePref<number>("koru-fab-ver-programado", 0, (v): v is number => v === 0 || v === 1);
  const verProgramado = verProg === 1;
  const setVerProgramado = (b: boolean) => setVerProg(b ? 1 : 0);
  const { enMarcha: em, ranuras, ahora } = props;
  if (!em || !ranuras) return <p className="muted">{tr("Cargando…")}</p>;
  const c = em.cifras;
  const recoger = em.filas.filter((f) => f.situacion === "paraRecoger");
  const para = (f: FilaEnMarcha) => {
    if (!props.planListo || !props.asignados) return "…";
    const a = asignacionDe(f.jobId, props.asignados, props.orders);
    const p = paraDe(f.objetivos, a);
    const txt =
      p.tipo === "plan"
        ? `${tr("Para")}: ${p.ids.map(props.nombreObjetivo).join(", ")}`
        : p.tipo === "cerrado"
          ? `${tr("Para")}: ${p.order ? `${nombrePedido(p.order, tr("pedido propio"), props.nombre)} (${tr("cerrado")})` : tr("un pedido que ya no existe")}`
          : p.tipo === "noLoUsa"
            ? `${tr("Para")}: ${nombrePedido(p.order, tr("pedido propio"), props.nombre)} (${tr("su plan no lo usa")})`
            : p.tipo === "ninguno"
              ? tr("De ningún pedido")
              : tr("Sin objetivo");
    return aMano(a) ? `${txt} · ${tr("asignado a mano")}` : txt;
  };
  const selector = (f: FilaEnMarcha) =>
    props.asignados ? (
      <SelectorPedido
        jobId={f.jobId}
        asignados={props.asignados}
        orders={props.orders}
        nombre={props.nombre}
        onAsignar={props.onAsignar}
        ocupado={props.ocupado}
      />
    ) : null;

  const cupo = (k: "fabricacion" | "reaccion") => `${fmtSp(c.libres[k].libres)} ${tr("de")} ${fmtSp(c.libres[k].total)}`;

  return (
    <>
      <SelectorVista vista={vista} setVista={setVista} />
      <div className="kpis">
        <Kpi
          label={tr("Trabajos")}
          value={fmtSp(c.trabajos)}
          pie={`${fmtSp(c.deFabricacion)} ${tr("de fabricación")} · ${fmtSp(c.deReaccion)} ${tr("de reacción")}`}
        />
        <Kpi
          label={tr("Para recoger")}
          value={fmtSp(c.paraRecoger)}
          tone={c.paraRecoger > 0 ? "pos" : undefined}
          pie={recoger.length === 1 ? `${props.nombre(recoger[0].tid)} · ${props.nombrePj(recoger[0].charId)}` : undefined}
        />
        <Kpi label={tr("Ranuras libres de fabricación")} value={cupo("fabricacion")} />
        <Kpi
          label={tr("Ranuras libres de reacción")}
          value={cupo("reaccion")}
          pie={c.libres.reaccion.total === 0 ? tr("ninguno de tus personajes reacciona") : undefined}
        />
        <Kpi
          label={tr("El siguiente acaba en")}
          value={c.siguiente?.fin != null ? duracion((c.siguiente.fin - ahora) / 1000) : "—"}
          pie={c.siguiente ? `${props.nombre(c.siguiente.tid)} · ${props.nombrePj(c.siguiente.charId)}` : undefined}
        />
        <Kpi
          label={tr("De tu plan")}
          value={props.planListo ? `${fmtSp(c.delPlan)} ${tr("de")} ${fmtSp(c.trabajos)}` : "…"}
          pie={props.planListo && c.fueraDelPlan > 0 ? `${fmtSp(c.fueraDelPlan)} ${tr("sin objetivo")}` : undefined}
        />
      </div>
      <Instalaciones
        fabricas={props.fabricas}
        reactores={props.reactores}
        fab={props.fab}
        reactor={props.reactor}
        onFab={props.onFab}
        onReactor={props.onReactor}
        sinReactor={props.objetivos.some((o) => o.piezas.some((p) => p.sinReactor))}
      />

      {c.trabajos === 0 && (
        <p className="muted">{tr("No tienes trabajos en marcha. Aquí están tus ranuras y lo que el plan lanzaría primero.")}</p>
      )}

      {vista === "visual" ? (
        <>
          <div className="fpl-cab">
            <span className="ko-etiqueta">{tr("Tus personajes")}</span>
            <div className="seg seg-sm">
              {(
                [
                  ["36h", "36 h"],
                  ["7d", `7 ${tr("días")}`],
                  ["todo", tr("Todo")],
                ] as [Escala, string][]
              ).map(([k, t]) => (
                <button key={k} className={escala === k ? "active" : ""} onClick={() => setEscala(k)}>
                  {t}
                </button>
              ))}
            </div>
            <label className="small">
              <input type="checkbox" checked={verProgramado} onChange={(e) => setVerProgramado(e.target.checked)} /> {tr("Ver lo programado")}
            </label>
          </div>
          {ordenPj(ranuras.porPersonaje, em.filas).map((r) => (
            <FilaPersonaje
              key={r.charId}
              r={r}
              filas={em.filas.filter((f) => f.charId === r.charId)}
              programado={verProgramado ? (props.cal?.trabajos ?? []).filter((t) => t.charId === r.charId) : []}
              escala={escala}
              ahora={ahora}
              nombre={props.nombre}
              nombreObjetivo={props.nombreObjetivo}
              para={para}
              selector={selector}
            />
          ))}
        </>
      ) : (
        em.filas.length > 0 && (
          <div className="ko-rejilla-tabla">
            <table className="km-table">
              <thead>
                <tr>
                  <th>{tr("Personaje")}</th>
                  <th>{tr("Clase")}</th>
                  <th>{tr("Qué")}</th>
                  <th className="num">{tr("Unidades")}</th>
                  <th className="num">{tr("Runs")}</th>
                  <th>{tr("Estado")}</th>
                  <th>{tr("Acaba")}</th>
                  <th>{tr("Para qué")}</th>
                </tr>
              </thead>
              <tbody>
                {em.filas.map((f) => (
                  <tr key={f.jobId}>
                    <td className="small">{props.nombrePj(f.charId)}</td>
                    <td className="small">{f.clase === "fabricacion" ? tr("Fabricación") : tr("Reacción")}</td>
                    <td>
                      <span className="ko-rejilla-cosa">
                        <img src={typeIcon(f.tid, 32)} alt="" width={20} height={20} />
                        {props.nombre(f.tid)}
                      </span>
                    </td>
                    <td className="num">{fmtSp(f.unidades)}</td>
                    <td className="num">{fmtSp(f.runs)}</td>
                    <td className="small">
                      <Situacion f={f} />
                    </td>
                    <td className="small">{f.fin != null ? fechaCorta(f.fin) : "—"}</td>
                    <td className="small">
                      <span className="fpl-para">
                        {para(f)} {selector(f)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      <ColaSiguiente
        cal={props.cal}
        objetivos={props.objetivos}
        chunkH={props.chunkH}
        setChunkH={props.setChunkH}
        nombre={props.nombre}
        nombrePj={props.nombrePj}
        nombreObjetivo={props.nombreObjetivo}
        skillNames={props.skillNames}
        ahora={ahora}
        posible={props.posible}
        onAbrir={props.onAbrir}
      />

      <p className="muted small">
        {tr("Koru lo lee solo de tus personajes: un trabajo que lanzas en el juego aparece aquí y se descuenta del plan sin que marques nada.")}{" "}
        {tr("Si un trabajo era para otro pedido, cámbialo en su fila.")}
      </p>
    </>
  );
}

/** De qué pedido es un trabajo: automático, cada pedido activo (en el orden del plan), «de ningún
 *  pedido», y el cerrado si es el que tiene guardado. Al cambiarlo se guarda en el momento. */
function SelectorPedido({
  jobId,
  asignados,
  orders,
  nombre,
  onAsignar,
  ocupado,
}: {
  jobId: number;
  asignados: Map<number, number>;
  orders: ProductionOrder[];
  nombre: (t: number) => string;
  onAsignar: (jobId: number, valor: string) => Promise<boolean>;
  ocupado: boolean;
}) {
  const [guardando, setGuardando] = useState(false);
  const actual = asignacionDe(jobId, asignados, orders);
  const texto = (o: OpcionAsignar) =>
    o.tipo === "auto"
      ? tr("Automático")
      : o.tipo === "ninguno"
        ? tr("De ningún pedido")
        : o.order
          ? `${nombrePedido(o.order, tr("pedido propio"), nombre)}${o.cerrado ? ` (${tr("cerrado")})` : ""}`
          : tr("un pedido que ya no existe");
  return (
    <select
      className="small fpl-para-sel"
      value={valorAsignacion(actual)}
      disabled={guardando || ocupado}
      aria-label={tr("De qué pedido es")}
      onChange={async (e) => {
        setGuardando(true);
        // Si falla, la sección lo dice en su franja y el selector vuelve a lo guardado (su valor
        // sale de lo leído, no de lo elegido).
        await onAsignar(jobId, e.target.value);
        setGuardando(false);
      }}
    >
      {opcionesAsignar(orders, actual).map((o) => (
        <option key={o.valor} value={o.valor}>
          {texto(o)}
        </option>
      ))}
    </select>
  );
}

/** Primero los que tienen trabajos; luego, por ranuras totales de mayor a menor; luego por nombre.
 *  Con nueve personajes sin nada, por el orden de la cuenta la cola quedaba dos pantallas abajo. */
function ordenPj(pjs: RanurasPj[], filas: FilaEnMarcha[]): RanurasPj[] {
  const con = new Set(filas.map((f) => f.charId));
  const total = (r: RanurasPj) => (r.fabricacion?.total ?? 0) + (r.reaccion?.total ?? 0);
  return [...pjs].sort(
    (a, b) => Number(con.has(b.charId)) - Number(con.has(a.charId)) || total(b) - total(a) || a.nombre.localeCompare(b.nombre),
  );
}

function Situacion({ f }: { f: FilaEnMarcha }) {
  if (f.situacion === "paraRecoger") return <span className="fpl-ok">{tr("Para recoger")}</span>;
  if (f.situacion === "pausado")
    return (
      <span title={tr("su fin se mueve mientras siga en pausa")}>
        {tr("Pausado")} <span className="muted">· {tr("su fin se mueve mientras siga en pausa")}</span>
      </span>
    );
  return <>{tr("En marcha")}</>;
}

/** «Fabricación 4 de 10 · No reacciona». Con más trabajos que ranuras (las skills leídas son viejas
 *  y ya tiene más), esa clase dice «12 trabajos con 10 ranuras: …» EN LUGAR de «12 de 10»: un
 *  «−2 libres» o un «12 de 10» se leen como un fallo de Koru, y no lo es. */
function resumenRanuras(r: RanurasPj, filas: FilaEnMarcha[]): string {
  if (!r.leido || !r.fabricacion || !r.reaccion) return tr("No se leyeron sus skills: sus ranuras no se saben");
  const parte = (k: "fabricacion" | "reaccion", label: string) => {
    const cu = r[k]!;
    const n = filas.filter((f) => f.clase === k).length;
    if (n > cu.total)
      return `${label}: ${fmtSp(n)} ${tr("trabajos con")} ${fmtSp(cu.total)} ${cu.total === 1 ? tr("ranura") : tr("ranuras")}, ${tr("las skills leídas pueden estar desfasadas")}`;
    return `${label} ${fmtSp(cu.ocupadas)} ${tr("de")} ${fmtSp(cu.total)}`;
  };
  const f = parte("fabricacion", tr("Fabricación"));
  const re = r.reacciona ? parte("reaccion", tr("Reacción")) : tr("No reacciona");
  return `${f} · ${re}`;
}

function FilaPersonaje({
  r,
  filas,
  programado,
  escala,
  ahora,
  nombre,
  nombreObjetivo,
  para,
  selector,
}: {
  r: RanurasPj;
  filas: FilaEnMarcha[];
  programado: TrabajoCalendario[];
  escala: Escala;
  ahora: number;
  nombre: (t: number) => string;
  nombreObjetivo: (orderId: number | null) => string;
  para: (f: FilaEnMarcha) => string;
  selector: (f: FilaEnMarcha) => ReactNode;
}) {
  const res = resumenRanuras(r, filas);
  // La escala: 36 h, 7 días o hasta lo último que se pinta (como poco una hora).
  const fines = [...filas.map((f) => f.fin ?? ahora), ...programado.map((t) => t.fin)];
  const ancho = escala === "36h" ? 36 * H : escala === "7d" ? 7 * 24 * H : Math.max(H, ...fines.map((f) => f - ahora));
  const pct = (ms: number) => `${Math.max(0, Math.min(100, ((ms - ahora) / ancho) * 100))}%`;
  return (
    // Sin trabajos (ni corriendo ni, con «Ver lo programado», en la cola): una sola línea.
    <div className={`fpl-pj${filas.length === 0 && programado.length === 0 ? " vacio" : ""}`}>
      <div className="fpl-pj-cab">
        <img className="fpl-retrato" src={`https://images.evetech.net/characters/${r.charId}/portrait?size=64`} alt="" width={28} height={28} />
        <span className="ko-rejilla-nombre">{r.nombre}</span>
        <span className={`small ${r.leido ? "muted" : "ko-ojo"}`}>{res}</span>
      </div>
      {filas.map((f) => (
        <div className="fpl-linea" key={f.jobId}>
          <span className="fpl-linea-que small">
            <img src={typeIcon(f.tid, 32)} alt="" width={18} height={18} /> {nombre(f.tid)} · {fmtSp(f.unidades)}
            <span className="muted"> · {para(f)}</span> {selector(f)}
            {f.situacion !== "enMarcha" && (
              <>
                {" · "}
                <Situacion f={f} />
              </>
            )}
          </span>
          <span className="fpl-pista">
            {f.situacion === "paraRecoger" ? (
              <span className="fpl-tramo recoger" style={{ left: 0 }} title={tr("Para recoger")} />
            ) : (
              <span className="fpl-tramo" style={{ left: 0, width: pct(f.fin ?? ahora) }} title={f.fin != null ? fechaCorta(f.fin) : undefined} />
            )}
          </span>
        </div>
      ))}
      {programado.map((t, i) => (
        <div className="fpl-linea" key={`p${i}`}>
          <span className="fpl-linea-que small muted">
            <img src={typeIcon(t.tid, 32)} alt="" width={18} height={18} /> {nombre(t.tid)} · {runsTexto(t.runs)}
            {t.partes > 1 && ` · ${tr("parte")} ${t.parte} ${tr("de")} ${t.partes}`} · {tr("Para")}: {nombreObjetivo(t.orderId)}
          </span>
          <span className="fpl-pista">
            {t.inicio - ahora < ancho && (
              <span
                className="fpl-tramo hueco"
                style={{ left: pct(t.inicio), width: `calc(${pct(t.fin)} - ${pct(t.inicio)})` }}
                title={`${fechaCorta(t.inicio)} → ${fechaCorta(t.fin)}`}
              />
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
