// Planetología · Planificador, vista Tablas: las MISMAS filas que Visual (la cadena por lotes, la
// producción sostenida y lo ya hecho), en tabla plana. No es otra cuenta: todo sale de
// src/piPlanificador.ts. Las cifras, las casillas y las franjas son comunes y las pinta
// piPlanificadorVista. Sin ordenar por columnas: `.km-table` no lo da.
import { tr } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import { fmtCant, fmtPct, nombreTipoPlaneta, type P0Planets } from "./piComun";
import type { ResultadoLotes, ResultadoSostenido, SiguienteP1 } from "./piPlanificador";
import { duracionTexto } from "./piPosibleVista";
import { claseTexto, fabricasTexto, filasLotesVisibles, lineaFaltaP1, montarPartes } from "./piPlanificadorVista";

type Comun = {
  nombre: (t: number) => string;
  indicePlanetas: ReadonlyMap<number, number> | null;
  p0table: P0Planets | null;
};

function Cosa({ t, nombre }: { t: number; nombre: (t: number) => string }) {
  return (
    <span className="ko-rejilla-cosa">
      <img src={typeIcon(t, 32)} alt="" width={20} height={20} />
      {nombre(t)}
    </span>
  );
}

export function TablaLotes({ x, nombre, indicePlanetas, p0table }: Comun & { x: ResultadoLotes }) {
  return (
    <div className="ko-rejilla-tabla">
      <table className="km-table">
        <thead>
          <tr>
            <th>{tr("Producto")}</th>
            <th>{tr("Nivel")}</th>
            <th className="num">{tr("Pide")}</th>
            <th className="num">{tr("De lo guardado")}</th>
            <th className="num">{tr("En planetas")}</th>
            <th className="num">{tr("En hangares")}</th>
            <th className="num">{tr("Ciclos")}</th>
            <th className="num">{tr("Unidades")}</th>
            <th className="num">{tr("Horas de fábrica")}</th>
            <th className="num">{tr("Queda")}</th>
            <th className="num">{tr("Te falta")}</th>
            <th>{tr("Nota")}</th>
          </tr>
        </thead>
        <tbody>
          {filasLotesVisibles(x).map((f) => {
            const falta = x.faltan.find((y) => y.tipo === f.tipo);
            return (
              <tr key={f.tipo}>
                <td>
                  <Cosa t={f.tipo} nombre={nombre} />
                </td>
                <td className="muted small">
                  P{f.tier}
                  {f.clase ? ` · ${claseTexto(f.clase)}` : ""}
                  {f.tipo === x.objetivo ? ` · ${tr("objetivo")}` : ""}
                </td>
                <td className="num">{fmtSp(f.pide)}</td>
                <td className="num">{fmtSp(f.deGuardado)}</td>
                <td className="num">{fmtSp(f.enPlanetas)}</td>
                <td className="num">{fmtSp(f.enHangares)}</td>
                <td className="num">{f.tier === 1 ? "—" : fmtSp(f.ciclos)}</td>
                <td className="num">{f.tier === 1 ? "—" : fmtSp(f.fabricar)}</td>
                <td className="num">{f.tier === 1 ? "—" : fmtCant(f.horasFabrica)}</td>
                <td className="num">{fmtSp(f.queda)}</td>
                <td className={`num${falta ? " ko-ojo" : ""}`}>{falta ? fmtSp(falta.falta) : "—"}</td>
                <td className="small">{falta ? lineaFaltaP1(falta, nombre, indicePlanetas, p0table) : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function TablaSiguiente({ lineas, nombre, indicePlanetas, p0table }: Comun & { lineas: SiguienteP1[] }) {
  return (
    <div className="ko-rejilla-tabla">
      <table className="km-table">
        <thead>
          <tr>
            <th>{tr("Producto")}</th>
            <th className="num">{tr("El ciclo de más pide")}</th>
            <th className="num">{tr("Faltan")}</th>
            <th>{tr("Nota")}</th>
          </tr>
        </thead>
        <tbody>
          {lineas.map((f) => (
            <tr key={f.tipo}>
              <td>
                <Cosa t={f.tipo} nombre={nombre} />
              </td>
              <td className="num">{fmtSp(f.pideCiclo)}</td>
              <td className="num">{fmtSp(f.falta)}</td>
              <td className="small">{lineaFaltaP1(f, nombre, indicePlanetas, p0table)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TablaSostenido({ x, nombre, p0table }: Comun & { x: ResultadoSostenido }) {
  return (
    <div className="ko-rejilla-tabla">
      <table className="km-table">
        <thead>
          <tr>
            <th>{tr("Producto")}</th>
            <th>{tr("Nivel")}</th>
            <th className="num">{tr("Necesitas")} /h</th>
            <th className="num">{tr("Tienes")} /h</th>
            <th className="num">{tr("Cubierto")}</th>
            <th>{tr("Fábricas para lo que pide")}</th>
            <th className="num">{tr("Otras cadenas")} /h</th>
            <th className="num">{tr("Capacidad libre")} /h</th>
            <th>{tr("Qué te falta montar")}</th>
          </tr>
        </thead>
        <tbody>
          {x.filas.map((f) => (
            <tr key={f.tipo}>
              <td>
                <Cosa t={f.tipo} nombre={nombre} />
              </td>
              <td className="muted small">
                P{f.tier}
                {f.tipo === x.objetivo ? ` · ${tr("objetivo")}` : ""}
                {f.pista ? ` · ${f.pista.tiposPlaneta.map((t) => nombreTipoPlaneta(t, p0table)).join(", ")}` : ""}
              </td>
              <td className="num">{fmtCant(f.pideHora)}</td>
              <td className="num">{fmtCant(f.tienesHora)}</td>
              <td className="num">{fmtPct(f.cubierto)}</td>
              <td>{f.clase && f.fabricas != null ? fabricasTexto(f.fabricas, f.clase) : "—"}</td>
              <td className="num">{f.fueraHora > 0 ? fmtCant(f.fueraHora) : "—"}</td>
              <td className="num">{f.montar ? fmtCant(f.libreHora) : "—"}</td>
              <td>
                {montarPartes(f).map((m, i) => (
                  <span key={i} className={m.ojo ? "ko-ojo" : undefined}>
                    {i > 0 ? " · " : ""}
                    {m.texto}
                  </span>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TablaGuardados({ x, nombre }: Comun & { x: ResultadoSostenido }) {
  return (
    <div className="ko-rejilla-tabla">
      <table className="km-table">
        <thead>
          <tr>
            <th>{tr("Producto")}</th>
            <th className="num">{tr("Unidades")}</th>
            <th>{tr("Cubre")}</th>
          </tr>
        </thead>
        <tbody>
          {x.guardados.map((g) => (
            <tr key={g.tipo}>
              <td>
                <Cosa t={g.tipo} nombre={nombre} />
              </td>
              <td className="num">{fmtSp(g.unidades)}</td>
              <td>
                {g.dias != null
                  ? `${duracionTexto(g.dias * 24)} ${g.tipo === x.objetivo ? tr("del objetivo") : tr("de lo que pide la cadena")}`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
