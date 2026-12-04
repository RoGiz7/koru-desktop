// Fabricación · fase 3: la pestaña «Posible» (tablero E del boceto). Pinta lo que sale de
// src/fabPosible.ts: aquí no se cuenta nada.
//
// ★ UNA SOLA FORMA, sin Visual / Tablas. Lo que se lee aquí son frases por trabajo (qué plano, cuántas
//   runs, quién con ranura, dónde está lo que falta): unas teselas dirían lo mismo, en otro sitio de
//   la pantalla, sin barra ni dibujo que aporte nada. El brief pedía decirlo en vez de forzar dos
//   pantallas iguales (04-12).
// ⚠️ «Puedes lanzar ya» es NEUTRO: verde solo para lo cubierto.
import { tr } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import { Kpi } from "./charts";
import type { ObjetivoPlan } from "./fabPlan.ts";
import type { Donde, DondeResto, Posible, TrabajoPosible } from "./fabPosible.ts";
import type { Ranuras } from "./fabRanuras.ts";
import type { OwnedBp } from "./pedidosPlan";
import type { Facility } from "./fabCuenta.ts";
import { Instalaciones, duracion, fechaCorta, planoTexto, runsTexto, skillsTexto, viaTexto } from "./fabPlanComun";

export function FabPosibleVista(props: {
  posible: Posible | null;
  ranuras: Ranuras | null;
  objetivos: ObjetivoPlan[];
  owned: Map<number, OwnedBp>;
  ahora: number;
  nombre: (t: number) => string;
  nombrePj: (id: number) => string;
  nombreObjetivo: (orderId: number | null) => string;
  skillNames: Record<string, string>;
  onAbrir: (tid: number, orderId: number | null) => void;
  onIrPlan: () => void;
  fabricas: Facility[];
  reactores: Facility[];
  fab: Facility | null;
  reactor: Facility | null;
  onFab: (id: number) => void;
  onReactor: (id: number) => void;
}) {
  const { posible, ranuras, nombre } = props;
  if (!posible || !ranuras) return <p className="muted">{tr("Cargando…")}</p>;
  const de = (g: TrabajoPosible["grupo"]) => posible.trabajos.filter((t) => t.grupo === g);
  // Lo más profundo primero; a igual profundidad, lo que más tarda.
  const ya = de("ya").sort((a, b) => b.profundidad - a.profundidad || (b.seg ?? 0) - (a.seg ?? 0));
  const uno = de("uno").sort((a, b) => b.profundidad - a.profundidad || (b.seg ?? 0) - (a.seg ?? 0));
  const varios = de("varios");
  const nadie = de("nadie");
  const sinPlano = de("sinPlano");
  const t = ranuras.totales;
  const pieza = (x: TrabajoPosible) => props.objetivos.find((o) => (o.order.id ?? null) === x.objetivo)?.piezas.find((p) => p.tid === x.tid);
  const variosObj = props.objetivos.length > 1;

  const que = (x: TrabajoPosible) => (
    <>
      <span className="ko-rejilla-cosa">
        <img src={typeIcon(x.tid, 32)} alt="" width={20} height={20} />
        {nombre(x.tid)}
      </span>
      {variosObj && <span className="muted small"> · {tr("para")} {props.nombreObjetivo(x.objetivo)}</span>}
    </>
  );
  const fila = (x: TrabajoPosible) => ({
    className: "fpl-fila",
    tabIndex: 0,
    onClick: () => props.onAbrir(x.tid, x.objetivo),
    onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && props.onAbrir(x.tid, x.objetivo),
  });

  return (
    <>
      <div className="kpis">
        <Kpi label={tr("Puedes lanzar ya")} value={fmtSp(ya.length)} />
        <Kpi label={tr("A falta de un material")} value={fmtSp(uno.length)} />
        <Kpi label={tr("Les faltan varios")} value={fmtSp(varios.length)} />
        <Kpi label={tr("Ranuras libres de fabricación")} value={`${fmtSp(t.fabricacion.libres)} ${tr("de")} ${fmtSp(t.fabricacion.total)}`} />
        <Kpi label={tr("Ranuras libres de reacción")} value={`${fmtSp(t.reaccion.libres)} ${tr("de")} ${fmtSp(t.reaccion.total)}`} />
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

      {posible.trabajos.length === 0 && <p className="muted">{tr("El plan no tiene trabajos por lanzar.")}</p>}

      {/* ---- Puedes lanzar ya ---- */}
      <div className="fpl-pieza-bloque">
        <span className="ko-etiqueta">{tr("Puedes lanzar ya")}</span>
        {ya.length === 0 ? (
          <p className="muted small">{tr("Ningún trabajo del plan tiene ya todo el material aquí.")}</p>
        ) : (
          <div className="ko-rejilla-tabla">
            <table className="km-table">
              <thead>
                <tr>
                  <th>{tr("Qué")}</th>
                  <th>{tr("Con qué plano")}</th>
                  <th className="num">{tr("Runs")}</th>
                  <th className="num">{tr("Tarda")}</th>
                  <th>{tr("Quién puede")}</th>
                </tr>
              </thead>
              <tbody>
                {ya.map((x) => (
                  <tr key={`${x.objetivo}-${x.tid}`} {...fila(x)}>
                    <td>{que(x)}</td>
                    <td className="small">{planoTexto(x.receta != null ? props.owned.get(x.receta) : undefined)}</td>
                    <td className="num">
                      {fmtSp(x.runsPosibles)}
                      {x.runsPosibles < x.runs && <span className="muted"> {tr("de")} {fmtSp(x.runs)}</span>}
                    </td>
                    <td className="num">{x.seg != null ? duracion(x.seg) : "—"}</td>
                    <td className="small">{quienTexto(x, props.nombrePj, props.ahora)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="muted small">
          {tr("Cada trabajo está contado por separado, con todo el material para él solo. Si dos piden lo mismo, al lanzar uno baja el otro.")}
        </p>
        <p className="muted small">{tr("No se mira dónde está el plano: tiene que estar en la instalación.")}</p>
      </div>

      {/* ---- A falta de un material ---- */}
      <div className="fpl-pieza-bloque">
        <span className="ko-etiqueta">{tr("A falta de un material")}</span>
        {uno.length === 0 ? (
          <p className="muted small">{tr("Ninguno.")}</p>
        ) : (
          <div className="ko-rejilla-tabla">
            <table className="km-table">
              <thead>
                <tr>
                  <th>{tr("Qué")}</th>
                  <th>{tr("Le falta")}</th>
                  <th className="num">{tr("Cuánto")}</th>
                  <th>{tr("Dónde está")}</th>
                </tr>
              </thead>
              <tbody>
                {uno.map((x) => {
                  const c = x.cortos[0];
                  return (
                    <tr key={`${x.objetivo}-${x.tid}`} {...fila(x)}>
                      <td>{que(x)}</td>
                      <td>
                        <span className="ko-rejilla-cosa">
                          <img src={typeIcon(c.tid, 32)} alt="" width={20} height={20} />
                          {nombre(c.tid)}
                        </span>
                      </td>
                      <td className="num">{fmtSp(c.falta)}</td>
                      <td className="small">{x.donde ? dondeTexto(x.donde, nombre) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---- Les faltan varios, nadie, sin plano ---- */}
      <div className="fpl-pieza-bloque small">
        {varios.length > 0 && (
          <p>
            {fmtSp(varios.length)} {varios.length === 1 ? tr("trabajo espera a varios materiales.") : tr("trabajos esperan a varios materiales.")}{" "}
            <button className="linklike" onClick={props.onIrPlan}>
              {tr("Verlos en Plan")}
            </button>
          </p>
        )}
        {nadie.length > 0 && (
          <p>
            {fmtSp(nadie.length)} {nadie.length === 1 ? tr("trabajo que nadie de tus personajes puede lanzar") : tr("trabajos que nadie de tus personajes puede lanzar")}:{" "}
            {nadie
              .map((x) => {
                const p = pieza(x);
                return `${nombre(x.tid)} (${tr("pide")} ${skillsTexto(p?.pideSkills ?? null, props.skillNames)})`;
              })
              .join(" · ")}
          </p>
        )}
        {sinPlano.length > 0 && (
          <p>
            {fmtSp(sinPlano.length)} {sinPlano.length === 1 ? tr("trabajo del plan es de un plano que no tienes.") : tr("trabajos del plan son de planos que no tienes.")}
          </p>
        )}
      </div>
    </>
  );
}

/** «Fabricante A · Fabricante B», o si nadie tiene ranura: quién la libera primero y cuándo. */
function quienTexto(x: TrabajoPosible, nombrePj: (id: number) => string, ahora: number): string {
  if (x.quienYa.length) return x.quienYa.map((q) => nombrePj(q.charId)).join(" · ");
  const p = x.primeroQueLibera;
  if (!p) return tr("Nadie con ranura libre");
  return p.cuando <= ahora
    ? `${tr("Nadie con ranura libre: recoge un trabajo de")} ${nombrePj(p.charId)}`
    : `${tr("Nadie con ranura libre: la primera la libera")} ${nombrePj(p.charId)}, ${fechaCorta(p.cuando)}`;
}

/** El texto de «dónde está lo que falta» (1.3 del brief, solo lo primero que aplica). */
function dondeTexto(d: Donde, nombre: (t: number) => string): string {
  switch (d.tipo) {
    case "traer": {
      const partes = [
        d.enOtraEstacion > 0 ? `${fmtSp(d.enOtraEstacion)} ${tr("en otra estación")}` : null,
        d.enNave > 0 ? `${fmtSp(d.enNave)} ${tr("dentro de una nave")}` : null,
      ].filter(Boolean);
      if (d.llega || !d.resto) return `${partes.join(` ${tr("y")} `)}: ${d.llega ? tr("con eso llega") : tr("con eso no llega")}`;
      // Lo de fuera no cubre: la frase sigue con de dónde sale lo demás.
      return `${partes.join(` ${tr("y")} `)}; ${tr("el resto")}, ${restoTexto(d.resto, nombre)}`;
    }
    default:
      return restoTexto(d, nombre, true);
  }
}

/** El texto de una pista que no es «traer»: sola (con mayúscula) o detrás de «el resto,». */
function restoTexto(d: DondeResto, nombre: (t: number) => string, solo = false): string {
  switch (d.tipo) {
    case "enMarcha":
      return `${fmtSp(d.unidades)} ${tr("en marcha")}${d.fin != null ? `, ${tr("acaba")} ${fechaCorta(d.fin)}` : ""}`;
    case "trabajo":
      return `${solo ? tr("Sale de") : tr("sale de")} ${nombre(d.tid)} (${runsTexto(d.runs)}), ${d.sePuedeYa ? tr("que puedes lanzar ya") : tr("que aún no puedes lanzar")}`;
    case "comprar":
      return solo ? tr("Está en la lista de la compra") : tr("está en la lista de la compra");
    case "via":
      return `${solo ? tr("Sale de") : tr("sale de")} ${viaTexto(d.via)}`;
    case "sin":
      return solo ? tr("Sin decidir de dónde sale") : tr("sin decidir");
  }
}
