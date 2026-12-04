// Fabricación · Plan, vista Tablas (tablero C del boceto): el MISMO plan que Visual, en filas, y dos
// listas para actuar: qué comprar y qué mover. No es otra cuenta: todo sale de las piezas de
// `fabPlan` (con «Todos juntos», de `juntarObjetivos`, R14). Lo único que se multiplica aquí es
// cantidad × precio y cantidad × volumen, como la cifra «A comprar».
//
// ⚠️ «Copiar lista» deja una línea por pieza, «nombre<TAB>cantidad»: el formato que acepta la compra
//   múltiple del juego. NO está probado en el juego (lo prueba RoGiz7). El nombre es el inglés de
//   `market_types.json`, el mismo que sale en el resto de Industria.
import { useState } from "react";
import { tr } from "./i18n";
import { fmtIsk, fmtSp, typeIcon } from "./format";
import type { Pieza } from "./fabPlan.ts";
import type { OwnedBp } from "./pedidosPlan";
import { ConteoEstados, ETAPAS, FAMILIAS, SelectorVia, duracion, etapaTexto, familiaTexto, viaTexto } from "./fabPlanComun";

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

  // ---- Lista de la compra: vía Comprar y algo que falta, de mayor a menor total ----
  const compra = piezas
    .filter((p) => p.via === "comprar" && p.falta > 0)
    .map((p) => {
      const precio = props.precios?.get(p.tid) ?? null;
      const vol = props.vols.get(p.tid);
      return { p, precio, total: precio != null ? precio * p.falta : null, m3: vol != null ? vol * p.falta : null };
    })
    // Sin precio, al final: no se sabe cuánto pesa, y no es un 0.
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.p.tid - b.p.tid);
  const sumaCompra = compra.reduce((s, c) => s + (c.total ?? 0), 0);
  const sinPrecio = compra.filter((c) => c.precio == null).length;
  const sumaM3 = compra.reduce((s, c) => s + (c.m3 ?? 0), 0);
  const sinVol = compra.filter((c) => c.m3 == null).length;
  const [copiado, setCopiado] = useState(false);
  const copiar = () => {
    const txt = compra.map((c) => `${nombre(c.p.tid)}\t${c.p.falta}`).join("\n");
    navigator.clipboard
      .writeText(txt)
      .then(() => {
        setCopiado(true);
        window.setTimeout(() => setCopiado(false), 2500);
      })
      .catch(props.onError("portapapeles"));
  };

  // ---- Hay que mover: lo que el plan cubre con stock de otra estación o de dentro de una nave ----
  const mover = piezas.filter((p) => p.fuera > 0 || p.nave > 0);
  const m3Mover = (p: Pieza) => {
    const v = props.vols.get(p.tid);
    return v != null ? v * (p.fuera + p.nave) : null;
  };
  const sumaMover = mover.reduce((s, p) => s + (m3Mover(p) ?? 0), 0);
  const sinVolMover = mover.filter((p) => m3Mover(p) == null).length;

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
      <div className="fpl-cab">
        <span className="ko-etiqueta">{tr("Lista de la compra")}</span>
        <span className="muted small">
          {fmtSp(compra.length)} {compra.length === 1 ? tr("tipo") : tr("tipos")} · {tr("a venta en Jita")} · {tr("lo que ya tienes está descontado")}
        </span>
        {compra.length > 0 && (
          <button className="fpl-elegir small" onClick={copiar}>
            {copiado ? tr("Copiada") : tr("Copiar lista")}
          </button>
        )}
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
                <tr key={c.p.tid} className="fpl-fila" tabIndex={0} onClick={() => props.onAbrir(c.p.tid)} onKeyDown={(e) => e.key === "Enter" && props.onAbrir(c.p.tid)}>
                  <td>
                    <span className="ko-rejilla-cosa">
                      <img src={typeIcon(c.p.tid, 32)} alt="" width={20} height={20} />
                      {nombre(c.p.tid)}
                    </span>
                  </td>
                  <td className="num">{fmtSp(c.p.falta)}</td>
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
                  {fmtSp(Math.ceil(sumaM3))}
                  {sinVol > 0 && ` (${tr("sin contar")} ${fmtSp(sinVol)})`}
                </td>
                <td />
                <td className="num">
                  {props.preciosError ? "—" : props.precios == null ? "…" : `≈ ${fmtIsk(sumaCompra)} ISK`}
                  {props.precios != null && sinPrecio > 0 && ` (${fmtSp(sinPrecio)} ${tr("sin precio")})`}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* ---- Hay que mover ---- */}
      <div className="fpl-cab">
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
                const m3 = m3Mover(p);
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
                  {fmtSp(Math.ceil(sumaMover))}
                  {sinVolMover > 0 && ` (${tr("sin contar")} ${fmtSp(sinVolMover)})`}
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
