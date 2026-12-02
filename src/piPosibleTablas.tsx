// Planetología · Posible, vista Tablas: las MISMAS tres listas que Visual (completos, a falta de uno,
// con lo guardado), en tabla plana. No es otra cuenta: todo sale de `calcularPosible`
// (src/piPosible.ts). Sin ordenar por columnas: la pieza de tabla (`.km-table`) no lo da, y el
// brief dice que no se invente.
import { tr } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import { fmtCant, type P0Planets } from "./piComun";
import type { ResultadoPosible } from "./piPosible";
import { avisosHangares, duracionTexto, partido, pistaTexto, valorTexto } from "./piPosibleVista";

export function PiPosibleTablas({
  r,
  nombre,
  nombrePj,
  indicePlanetas,
  preciosError,
  p0table,
}: {
  r: ResultadoPosible;
  nombre: (t: number) => string;
  nombrePj: (id: number) => string;
  indicePlanetas: ReadonlyMap<number, number> | null;
  preciosError: string | null;
  p0table: P0Planets | null;
}) {
  const g = r.guardado;
  const cosa = (t: number) => (
    <span className="ko-rejilla-cosa">
      <img src={typeIcon(t, 32)} alt="" width={20} height={20} />
      {nombre(t)}
    </span>
  );
  const diaISK = `ISK/${tr("día")}`;
  return (
    <>
      <h4 className="ko-etiqueta">{tr("Con lo que te sobra cada hora")}</h4>
      {r.sobran.length === 0 ? (
        <p className="muted">{tr("No te sobra nada del P1 en adelante")}</p>
      ) : (
        <>
          <p className="muted small">{tr("Cada uno, con todo tu excedente: es esto o lo otro, no se suman.")}</p>
          {r.completos.length > 0 && (
            <div className="ko-rejilla-tabla">
              <table className="km-table">
                <thead>
                  <tr>
                    <th>{tr("Producto")}</th>
                    <th>{tr("Insumos")}</th>
                    <th className="num">{tr("Te sobran")} / h</th>
                    <th className="num">{tr("Fábricas")}</th>
                    <th className="num">{tr("Salida")} / h</th>
                    <th className="num">{tr("Valdría")}</th>
                    <th className="num">{tr("Sus insumos")}</th>
                    <th>{tr("Manda")}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.completos.map((c) => (
                    <tr key={c.esquemaId}>
                      <td>
                        {cosa(c.producto)} <span className="muted small">P{c.tier}</span>
                      </td>
                      <td>{c.insumos.map((i) => <div key={i.tipo}>{nombre(i.tipo)}</div>)}</td>
                      <td className="num">{c.insumos.map((i) => <div key={i.tipo}>{fmtCant(i.sobraHora)}</div>)}</td>
                      <td className="num">{fmtSp(c.fabricas)}</td>
                      <td className="num">{fmtCant(c.productoHora)}</td>
                      <td className="num">{valorTexto(c.valorDia, preciosError, diaISK)}</td>
                      <td className="num">{valorTexto(c.valorInsumosDia, preciosError, diaISK)}</td>
                      <td>{nombre(c.manda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.faltaUno.length > 0 && (
            <div className="ko-rejilla-tabla">
              <table className="km-table">
                <thead>
                  <tr>
                    <th>{tr("A falta de un insumo")}</th>
                    <th className="num">{tr("Abriría")}</th>
                    <th>{tr("Producto")}</th>
                    <th>{tr("Ya te sobra")}</th>
                    <th>{tr("Nota")}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.faltaUno.flatMap((gr) =>
                    gr.productos.map((p, k) => (
                      <tr key={`${gr.insumo}:${p.esquemaId}`}>
                        {k === 0 && (
                          <>
                            <td rowSpan={gr.productos.length}>
                              {cosa(gr.insumo)}
                              <div className="muted small">
                                {gr.motivo === "gastasTodo" ? tr("Lo gastas todo") : tr("No lo produces")}
                              </div>
                            </td>
                            <td rowSpan={gr.productos.length} className="num">
                              {fmtSp(gr.productos.length)}
                            </td>
                          </>
                        )}
                        <td>
                          {cosa(p.producto)} <span className="muted small">P{p.tier}</span>
                        </td>
                        <td>{p.yaSobran.map(nombre).join(", ")}</td>
                        {k === 0 && (
                          <td rowSpan={gr.productos.length} className="small">
                            {pistaTexto(gr.pista, nombre, indicePlanetas, p0table)}
                          </td>
                        )}
                      </tr>
                    )),
                  )}
                </tbody>
              </table>
            </div>
          )}
          {r.faltaDosOMas > 0 && (
            <p className="muted small">
              {tr("y")} {fmtSp(r.faltaDosOMas)} {tr("más a los que les faltan dos insumos")}
            </p>
          )}
        </>
      )}

      <h4 className="ko-etiqueta">{tr("Con lo que tienes guardado")}</h4>
      <p className="muted small">
        {tr("Lo de cada planeta es de la última vez que abriste la colonia en el juego; lo de los hangares, de la última lectura de tus assets.")}
      </p>
      {avisosHangares(r.guardado, nombrePj)}
      {g.candidatos.length === 0 ? (
        <p className="muted">{tr("Con lo guardado no llega a un ciclo de nada")}</p>
      ) : (
        <div className="ko-rejilla-tabla">
          <table className="km-table">
            <thead>
              <tr>
                <th>{tr("Producto")}</th>
                <th>{tr("Insumos")}</th>
                <th className="num">{tr("Guardado")}</th>
                <th>{tr("Dónde")}</th>
                <th className="num">{tr("Ciclos")}</th>
                <th className="num">{tr("Unidades")}</th>
                <th className="num">{tr("Valdría")}</th>
                <th className="num">{tr("Sus insumos")}</th>
                <th>{tr("Nota")}</th>
              </tr>
            </thead>
            <tbody>
              {g.candidatos.map((c) => (
                <tr key={c.esquemaId}>
                  <td>
                    {cosa(c.producto)} <span className="muted small">P{c.tier}</span>
                  </td>
                  <td>{c.insumos.map((i) => <div key={i.tipo}>{nombre(i.tipo)}</div>)}</td>
                  <td className="num">{c.insumos.map((i) => <div key={i.tipo}>{fmtSp(i.enPlanetas + i.enHangares)}</div>)}</td>
                  <td className="small">{c.insumos.map((i) => <div key={i.tipo}>{partido(i.enPlanetas, i.enHangares)}</div>)}</td>
                  <td className="num">{fmtSp(c.ciclos)}</td>
                  <td className="num">{fmtSp(c.unidades)}</td>
                  <td className="num">{valorTexto(c.valor, preciosError, "ISK")}</td>
                  <td className="num">{valorTexto(c.valorInsumos, preciosError, "ISK")}</td>
                  <td className="small">
                    <div>
                      {tr("manda")} {nombre(c.manda)} · {duracionTexto(c.horasUnaFabrica)} {tr("de una fábrica")}
                    </div>
                    {c.usaGuardadoQueAlimenta.length > 0 && (
                      <div className="ko-ojo">
                        {tr("Usaría guardado que hoy alimenta a tus fábricas")} ({c.usaGuardadoQueAlimenta.map(nombre).join(", ")})
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="muted small">{tr("Valores a precio medio.")}</p>
    </>
  );
}
