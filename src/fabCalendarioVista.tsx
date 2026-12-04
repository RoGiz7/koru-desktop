// Fabricación · fase 3: lo que se PINTA del calendario (src/fabCalendario.ts). Aquí no se cuenta
// nada: la cola, las fechas y los bloqueos salen de `calendarioDelPlan`. Tres piezas:
//   · `ColaSiguiente`: «Lo siguiente», la cola de trabajos a lanzar, en las dos vistas de En marcha;
//   · `FechaObjetivoTexto`: «Listo hacia el …» (o por qué no hay fecha) en la tarjeta de Plan;
//   · `porQueNoSeLanza`: el texto de un bloqueo, el mismo en la cola y en la tarjeta.
//
// ⚠️ Lo que espera a una pieza que nadie puede lanzar NO se programa («bloqueado», decidido el 04-12):
//   sale en un bloque aparte al final de la cola, diciendo a qué espera. Programarlo como si el
//   material ya estuviera daría fechas que no existen.
import { useMemo, useState } from "react";
import { tr } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import type { ObjetivoPlan, Pieza } from "./fabPlan.ts";
import type { Calendario, DadoPorPuesto, FechaObjetivo, TrabajoCalendario } from "./fabCalendario.ts";
import { fechaCorta, skillsTexto } from "./fabPlanComun";
import type { Posible } from "./fabPosible.ts";

/** Las piezas que nadie puede lanzar de las que cuelga `tid` (ella misma, si es una). */
function aQueEspera(o: ObjetivoPlan, tid: number, nadie: Set<number>): Pieza[] {
  const enPlan = new Map(o.piezas.map((p) => [p.tid, p]));
  const out = new Map<number, Pieza>();
  const visto = new Set<number>();
  const ir = (t: number) => {
    if (visto.has(t)) return;
    visto.add(t);
    const p = enPlan.get(t);
    if (!p) return;
    if (nadie.has(t)) {
      out.set(t, p);
      return;
    }
    for (const m of p.materiales) ir(m.tid);
  };
  ir(tid);
  return [...out.values()];
}

/** «espera a X, que nadie puede lanzar: pide …» (o, si es ella, «nadie puede lanzarla: pide …»). */
export function porQueNoSeLanza(o: ObjetivoPlan, f: FechaObjetivo, tid: number, nombre: (t: number) => string, skillNames: Record<string, string>): string {
  const nadie = new Set(f.nadie);
  if (nadie.has(tid)) {
    const p = o.piezas.find((x) => x.tid === tid);
    return `${tr("nadie puede lanzarla: pide")} ${skillsTexto(p?.pideSkills ?? null, skillNames)}`;
  }
  return aQueEspera(o, tid, nadie)
    .map((p) => `${tr("espera a")} ${nombre(p.tid)}, ${tr("que nadie puede lanzar: pide")} ${skillsTexto(p.pideSkills, skillNames)}`)
    .join(" · ");
}

/** En la tarjeta del objetivo: «Listo hacia el 24 oct 11:18 · ✓» o «Sin fecha: nadie puede lanzar
 *  <pieza>», con la pieza pulsable. Las skills NO van aquí (era demasiado texto para una tarjeta):
 *  están en la tesela, en la pieza abierta y en «No se pueden programar». */
export function FechaObjetivoTexto({
  o,
  f,
  nombre,
  onAbrirPieza,
}: {
  o: ObjetivoPlan;
  f: FechaObjetivo | undefined;
  nombre: (t: number) => string;
  onAbrirPieza: (tid: number) => void;
}) {
  if (!f) return null;
  if (f.fin == null) {
    return (
      <span className="ko-rejilla-nota">
        {tr("Sin fecha: nadie puede lanzar")}{" "}
        {f.nadie.map((tid, i) => (
          <span key={tid}>
            {i > 0 && ", "}
            <button
              className="linklike"
              onClick={(e) => {
                // La tarjeta entera también es pulsable (elige el objetivo): este clic es solo de la pieza.
                e.stopPropagation();
                onAbrirPieza(tid);
              }}
            >
              {nombre(tid)}
            </button>
          </span>
        ))}
      </span>
    );
  }
  // Con fecha de entrega: a tiempo o cuántos días tarde, como Pedidos (el día de entrega entero cuenta).
  let veredicto: React.ReactNode = null;
  if (o.order.due_date) {
    const limite = Date.parse(`${o.order.due_date}T23:59:59Z`);
    if (isFinite(limite))
      veredicto =
        f.fin <= limite ? (
          <span className="fpl-ok"> · ✓</span>
        ) : (
          <span className="ko-mal">
            {" "}
            · {fmtSp(Math.ceil((f.fin - limite) / 86_400_000))} {tr("días tarde")}
          </span>
        );
  }
  return (
    <span className="ko-rejilla-nota">
      {tr("Listo hacia el")} {fechaCorta(f.fin)}
      {veredicto}
    </span>
  );
}

/** «Material de fuera» de una fila de la cola. ⚠️ La regla C4 da lo de fuera por puesto para la
 *  FECHA, y por eso la cola dice «ya» de trabajos que hoy no se pueden lanzar: esta columna dice qué
 *  falta conseguir antes. Lo que sale de un trabajo anterior de la cola no cuenta: para eso está el
 *  orden. */
function deFueraTexto(posible: Posible | null, t: TrabajoCalendario, nombre: (t: number) => string): string {
  const x = posible?.trabajos.find((p) => p.tid === t.tid && p.objetivo === t.orderId);
  if (!x) return "—";
  const fuera = x.cortos.filter((c) => c.deFuera);
  if (fuera.length === 0) return tr("lo tienes");
  if (fuera.length === 1) return `${tr("te falta")} ${nombre(fuera[0].tid)}`;
  return `${tr("te faltan")} ${fmtSp(fuera.length)} ${tr("tipos")}`;
}

/** Lo dado por puesto, sumado en todos los objetivos. */
function sumaPuesto(cal: Calendario): DadoPorPuesto {
  const s: DadoPorPuesto = { comprar: 0, traer: 0, otrasVias: 0, sinDecidir: 0 };
  for (const f of cal.fechas) for (const k of Object.keys(s) as (keyof DadoPorPuesto)[]) s[k] += f.puesto[k];
  return s;
}

const LIMITE = 20;

/** «Lo siguiente»: la cola del calendario. Encima, el selector de trocear y lo que se da por puesto;
 *  debajo, lo bloqueado. */
export function ColaSiguiente({
  cal,
  objetivos,
  chunkH,
  setChunkH,
  nombre,
  nombrePj,
  nombreObjetivo,
  skillNames,
  ahora,
  posible,
  onAbrir,
}: {
  cal: Calendario | null;
  objetivos: ObjetivoPlan[];
  chunkH: number;
  setChunkH: (h: number) => void;
  nombre: (t: number) => string;
  nombrePj: (id: number) => string;
  nombreObjetivo: (orderId: number | null) => string;
  skillNames: Record<string, string>;
  ahora: number;
  /** De aquí sale «Material de fuera» (los cortos de cada pieza, para sus runs enteras). */
  posible: Posible | null;
  onAbrir: (tid: number, orderId: number | null) => void;
}) {
  const [todos, setTodos] = useState(false);
  // El calendario da los trabajos por su fin; aquí se leen como «qué lanzar y cuándo»: por el
  // inicio, y las partes de una misma pieza juntas y en orden (por su fin, la «parte 2» salía antes
  // que la «parte 1»). Cada pieza se coloca donde acaba la primera de sus partes de ese inicio.
  const cola = useMemo(() => {
    const ts = cal?.trabajos ?? [];
    const clave = (t: TrabajoCalendario) => `${t.inicio}|${t.orderId}|${t.tid}`;
    const primerFin = new Map<string, number>();
    for (const t of ts) primerFin.set(clave(t), Math.min(primerFin.get(clave(t)) ?? Infinity, t.fin));
    return [...ts].sort(
      (a, b) => a.inicio - b.inicio || primerFin.get(clave(a))! - primerFin.get(clave(b))! || a.tid - b.tid || a.parte - b.parte,
    );
  }, [cal]);
  const visibles = todos ? cola : cola.slice(0, LIMITE);
  const puesto = cal ? sumaPuesto(cal) : null;
  const conseguir = puesto ? puesto.comprar + puesto.traer + puesto.otrasVias : 0;
  const bloqueos = cal
    ? cal.fechas.flatMap((f, i) => [...f.nadie, ...f.bloqueadas].map((tid) => ({ f, o: objetivos[i], tid })))
    : [];
  return (
    <div className="fpl-pieza-bloque" id="fpl-cola">
      <div className="fpl-cab">
        <span className="ko-etiqueta">{tr("Lo siguiente")}</span>
        <label className="small">
          {tr("Trocear trabajos largos en partes de")}{" "}
          <select value={chunkH} onChange={(e) => setChunkH(Number(e.target.value))}>
            <option value={0}>{tr("no trocear")}</option>
            <option value={12}>12 h</option>
            <option value={24}>1 {tr("día")}</option>
            <option value={72}>3 {tr("días")}</option>
            <option value={168}>7 {tr("días")}</option>
          </select>
        </label>
      </div>
      {puesto && (
        <p className="muted small">
          {tr("Las fechas cuentan desde que tengas lo que falta por comprar, sacar de otras vías o traer")} ({fmtSp(conseguir)}{" "}
          {conseguir === 1 ? tr("tipo") : tr("tipos")}).
          {puesto.sinDecidir > 0 && ` ${tr("No cuentan")} ${fmtSp(puesto.sinDecidir)} ${puesto.sinDecidir === 1 ? tr("pieza sin decidir") : tr("piezas sin decidir")}.`}
        </p>
      )}
      {!cal ? (
        <p className="muted small">{tr("Cargando…")}</p>
      ) : cola.length === 0 ? (
        <p className="muted small">{tr("Nada que programar: el plan no tiene trabajos por lanzar que alguien pueda lanzar.")}</p>
      ) : (
        <div className="ko-rejilla-tabla">
          <table className="km-table">
            <thead>
              <tr>
                <th>{tr("Qué")}</th>
                <th>{tr("Quién")}</th>
                <th>{tr("Empieza")}</th>
                <th>{tr("Acaba")}</th>
                <th className="num">{tr("Runs")}</th>
                <th>{tr("Material de fuera")}</th>
                <th>{tr("Para qué")}</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((t, i) => (
                <tr
                  key={i}
                  className="fpl-fila"
                  tabIndex={0}
                  onClick={() => onAbrir(t.tid, t.orderId)}
                  onKeyDown={(e) => e.key === "Enter" && onAbrir(t.tid, t.orderId)}
                >
                  <td>
                    <span className="ko-rejilla-cosa">
                      <img src={typeIcon(t.tid, 32)} alt="" width={20} height={20} />
                      {nombre(t.tid)}
                    </span>
                    {t.partes > 1 && (
                      <span className="muted small">
                        {" "}
                        · {tr("parte")} {t.parte} {tr("de")} {t.partes}
                      </span>
                    )}
                    {t.sinPlano && <span className="muted small"> · {tr("sin plano tuyo: estimado")}</span>}
                  </td>
                  <td className="small">{nombrePj(t.charId)}</td>
                  <td className="small">{t.inicio <= ahora ? tr("ya") : fechaCorta(t.inicio)}</td>
                  <td className="small">{fechaCorta(t.fin)}</td>
                  <td className="num">{fmtSp(t.runs)}</td>
                  <td className="small">{deFueraTexto(posible, t, nombre)}</td>
                  <td className="small">{nombreObjetivo(t.orderId)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {cola.length > LIMITE && (
        <button className="linklike small" onClick={() => setTodos(!todos)}>
          {todos ? tr("Ver menos") : `${tr("Ver los")} ${fmtSp(cola.length)}`}
        </button>
      )}
      {bloqueos.length > 0 && (
        <div className="fpl-pieza-bloque">
          <span className="ko-etiqueta">{tr("No se pueden programar")}</span>
          <ul className="fpl-lista small">
            {bloqueos.map(({ f, o, tid }) => (
              <li key={`${f.orderId}-${tid}`}>
                <strong>{nombre(tid)}</strong> ({nombreObjetivo(f.orderId)}): {porQueNoSeLanza(o, f, tid, nombre, skillNames)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
