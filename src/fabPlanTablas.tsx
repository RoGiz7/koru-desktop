// Fabricación · Plan, vista Tablas (tablero C del boceto): el MISMO plan que Visual, en filas, y dos
// listas para actuar: qué comprar y qué mover. No es otra cuenta: todo sale de las piezas de
// `fabPlan` (con «Todos juntos», de `juntarObjetivos`, R14). Lo único que se multiplica aquí es
// cantidad × precio y cantidad × volumen, y eso tampoco se hace aquí: las dos listas, sus sumas y el
// texto que se copia salen de src/fabListas.ts, lo mismo que las cifras del resumen.
//
// «Copiar lista» deja una línea por pieza, «nombre<TAB>cantidad»: la compra múltiple del juego lo
// acepta (probado por RoGiz7, 04-12). El nombre es el inglés de `market_types.json`.
import { tr } from "./i18n";
import { fmtIsk, fmtSp, typeIcon } from "./format";
import type { Pieza } from "./fabPlan.ts";
import type { OwnedBp } from "./pedidosPlan";
import { BotonCopiar, ConteoEstados, ETAPAS, FAMILIAS, SelectorVia, duracion, etapaTexto, familiaTexto, viaTexto } from "./fabPlanComun";
import { compraDelPlan, moverDelPlan, textoCompra } from "./fabListas.ts";

/** El precio POR UNIDAD de la lista de la compra. Por debajo de 1.000 ISK, con dos decimales: con
 *  `fmtIsk` el Pyerite salía «15» y el total no era cantidad × 15 (en minerales, un 3 % de
 *  redondeo). De 1.000 para arriba, como `fmtIsk`. `fmtIsk` no se toca: es de todo Koru. */
function precioUnidad(n: number): string {
  return Math.abs(n) < 1000 ? n.toFixed(2) : fmtIsk(n);
}

export function FabPlanTablas(props: {
  /** Todas las piezas del alcance (el objetivo o Todos juntos). */
  piezas: Pieza[];
  /** Las que pasan el filtro: la tabla de piezas solo enseña estas. */
  visibles: Pieza[];
  nombre: (t: number) => string;
  vols: Map<number, number>;
  precios: Map<number, number> | null;
  preciosError: boolean;
  bpByProduct: Map<number, string>;
  reactByProduct: Map<number, string>;
  owned: Map<number, OwnedBp>;
  onVia: (tid: number, via: string) => void;
  guardando: number | null;
  onAbrir: (tid: number) => void;
  onDonde: (nombre: string) => void;
  onError: (que: string) => (e: unknown) => void;
}) {
  const { piezas, visibles, nombre } = props;
  const n0 = (v: number) => (v === 0 ? <span className="fpl-raya">—</span> : fmtSp(v));

  // Grupos: cada etapa, y la materia prima partida por familia.
  const grupos: { k: string; titulo: string; filas: Pieza[]; todas: Pieza[] }[] = [];
  for (const et of ETAPAS) {
    if (et !== "materia") {
      grupos.push({ k: et, titulo: etapaTexto(et), filas: visibles.filter((p) => p.etapa === et), todas: piezas.filter((p) => p.etapa === et) });
      continue;
    }
    for (const fa of FAMILIAS)
      grupos.push({
        k: `materia-${fa}`,
        titulo: `${etapaTexto(et)} · ${familiaTexto(fa)}`,
        filas: visibles.filter((p) => p.etapa === et && p.familia === fa),
        todas: piezas.filter((p) => p.etapa === et && p.familia === fa),
      });
  }

  // ---- Las dos listas para actuar: de src/fabListas.ts, como las cifras del resumen ----
  const lc = compraDelPlan(piezas, props.precios, props.vols);
  const compra = lc.filas;
  const lm = moverDelPlan(piezas, props.vols);
  const mover = lm.filas;

  const precioTexto = (v: number | null, fmt: (n: number) => string = fmtIsk) =>
    props.preciosError ? "—" : props.precios == null ? "…" : v == null ? `— (${tr("sin precio")})` : fmt(v);

  return (
    <>
      {/* ---- Piezas ---- */}
      <div className="ko-rejilla-tabla">
        <table className="km-table fpl-tabla">
          <thead>
            <tr>
              <th>{tr("Pieza")}</th>
              <th>{tr("De dónde sale")}</th>
              <th className="num">{tr("Necesitas")}</th>
              <th className="num">{tr("Aquí")}</th>
              <th className="num">{tr("En nave")}</th>
              <th className="num">{tr("Fuera")}</th>
              <th className="num">{tr("En marcha")}</th>
              <th className="num">{tr("Falta")}</th>
              <th className="num">{tr("Runs")}</th>
              <th className="num">{tr("Trabajo")}</th>
            </tr>
          </thead>
          {grupos.map((g) => {
            if (g.filas.length === 0) return null;
            const trabajo = g.todas.reduce((s, p) => s + (p.trabajoSeg ?? 0), 0);
            return (
              <tbody key={g.k}>
                <tr className="fpl-grupo">
                  <td colSpan={10}>
                    <span className="ko-etiqueta">{g.titulo}</span> <ConteoEstados piezas={g.todas} />
                    {trabajo > 0 && <span className="fpl-conteo small"> · {duracion(trabajo)} {tr("de trabajo")}</span>}
                  </td>
                </tr>
                {g.filas.map((p) => (
                  <tr
                    key={p.tid}
                    className="fpl-fila"
                    tabIndex={0}
                    aria-label={nombre(p.tid)}
                    onClick={() => props.onAbrir(p.tid)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") props.onAbrir(p.tid);
                    }}
                  >
                    <td>
                      <span className="ko-rejilla-cosa">
                        <img src={typeIcon(p.tid, 32)} alt="" width={20} height={20} />
                        {nombre(p.tid)}
                      </span>
                    </td>
                    <td className="fpl-tabla-via">
                      {p.etapa === "casco" ? (
                        viaTexto(p.via)
                      ) : (
                        <SelectorVia p={p} bpByProduct={props.bpByProduct} reactByProduct={props.reactByProduct} owned={props.owned} onVia={props.onVia} guardando={props.guardando} />
                      )}
                    </td>
                    <td className="num">{fmtSp(p.necesita)}</td>
                    <td className="num">{n0(p.aqui)}</td>
                    <td className="num">{n0(p.nave)}</td>
                    <td className="num">{n0(p.fuera)}</td>
                    <td className="num">{n0(p.enMarcha)}</td>
                    <td className={`num${p.falta === 0 ? " fpl-ok" : ""}`}>{fmtSp(p.falta)}</td>
                    <td className="num">{n0(p.runs)}</td>
                    <td className="num">
                      {p.runs === 0 ? <span className="fpl-raya">—</span> : p.trabajoSeg == null ? tr("nadie puede") : duracion(p.trabajoSeg)}
                    </td>
                  </tr>
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
      {visibles.length === 0 && <p className="muted">{tr("Ninguna pieza con este filtro.")}</p>}

      {/* ---- Lista de la compra ---- */}
      <div className="fpl-cab" id="fpl-lista-compra" tabIndex={-1}>
        <span className="ko-etiqueta">{tr("Lista de la compra")}</span>
        <span className="muted small">
          {fmtSp(compra.length)} {compra.length === 1 ? tr("tipo") : tr("tipos")} · {tr("a venta en Jita")} · {tr("lo que ya tienes está descontado")}
        </span>
        {compra.length > 0 && <BotonCopiar texto={textoCompra(lc, nombre)} onError={props.onError} />}
      </div>
      {compra.length === 0 ? (
        <p className="muted small">{tr("Nada con vía Comprar a lo que le falte algo.")}</p>
      ) : (
        <div className="ko-rejilla-tabla">
          <table className="km-table">
            <thead>
              <tr>
                <th>{tr("Qué")}</th>
                <th className="num">{tr("Cantidad")}</th>
                <th className="num">m³</th>
                <th className="num">{tr("Precio")}</th>
                <th className="num">{tr("Total")}</th>
              </tr>
            </thead>
            <tbody>
              {compra.map((c) => (
                <tr key={c.tid} className="fpl-fila" tabIndex={0} onClick={() => props.onAbrir(c.tid)} onKeyDown={(e) => e.key === "Enter" && props.onAbrir(c.tid)}>
                  <td>
                    <span className="ko-rejilla-cosa">
                      <img src={typeIcon(c.tid, 32)} alt="" width={20} height={20} />
                      {nombre(c.tid)}
                    </span>
                  </td>
                  <td className="num">{fmtSp(c.cantidad)}</td>
                  <td className="num">{c.m3 != null ? fmtSp(Math.ceil(c.m3)) : "—"}</td>
                  <td className="num">{precioTexto(c.precio, precioUnidad)}</td>
                  <td className="num">{precioTexto(c.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>{tr("Total")}</td>
                <td />
                <td className="num">
                  {fmtSp(Math.ceil(lc.m3))}
                  {lc.sinVol > 0 && ` (${tr("sin contar")} ${fmtSp(lc.sinVol)})`}
                </td>
                <td />
                <td className="num">
                  {props.preciosError ? "—" : props.precios == null ? "…" : `≈ ${fmtIsk(lc.total)} ISK`}
                  {props.precios != null && lc.sinPrecio > 0 && ` (${fmtSp(lc.sinPrecio)} ${tr("sin precio")})`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* ---- Hay que mover ---- */}
      <div className="fpl-cab" id="fpl-lista-mover" tabIndex={-1}>
        <span className="ko-etiqueta">{tr("Hay que mover")}</span>
      </div>
      {mover.length === 0 ? (
        <p className="muted small">{tr("El plan no cuenta con nada de otra estación ni de dentro de una nave.")}</p>
      ) : (
        <div className="ko-rejilla-tabla">
          <table className="km-table">
            <thead>
              <tr>
                <th>{tr("Qué")}</th>
                <th className="num">{tr("En otra estación")}</th>
                <th className="num">{tr("Dentro de una nave")}</th>
                <th className="num">m³</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {mover.map((p) => {
                const m3 = p.m3;
                return (
                  <tr key={p.tid}>
                    <td>
                      <span className="ko-rejilla-cosa">
                        <img src={typeIcon(p.tid, 32)} alt="" width={20} height={20} />
                        {nombre(p.tid)}
                      </span>
                    </td>
                    <td className="num">{n0(p.fuera)}</td>
                    <td className="num">{n0(p.nave)}</td>
                    <td className="num">{m3 != null ? fmtSp(Math.ceil(m3)) : "—"}</td>
                    <td>
                      <button className="linklike small" onClick={() => props.onDonde(nombre(p.tid))}>
                        {tr("Ver dónde")}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <td>{tr("Total")}</td>
                <td />
                <td />
                <td className="num">
                  {fmtSp(Math.ceil(lm.m3))}
                  {lm.sinVol > 0 && ` (${tr("sin contar")} ${fmtSp(lm.sinVol)})`}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </>
  );
}
