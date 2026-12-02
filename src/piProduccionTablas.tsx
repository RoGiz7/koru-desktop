// Planetología · Producción, vista Tablas (pantalla B del boceto): la MISMA cuenta que la vista
// Visual, en dos tablas. No es otra lógica: todo sale de `calcularPiFlujo` (src/piFlujo.ts).
//
// ⚠️ «Neto / día» enseña lo que SALE (+) y lo que FALTA (−) por separado, nunca restados: un mismo
//   P0 puede sobrar en una colonia y faltar en otra, y no viaja (brief, sección 6). Si se
//   compensaran, saldría un 0 donde hay dos cosas que hacer.
import { useMemo } from "react";
import { tr } from "./i18n";
import { fmtAgo, fmtIsk, fmtSp, typeIcon } from "./format";
import type { Character, PiSchematic } from "./types";
import type { PiColonia, PiFlujo, PiProducto } from "./piFlujo";
import { buildOutIndex, fmtCant, fmtHours, healthClass, nombrePi, planetaTypeId, type P0Planets } from "./piComun";
import { nombrePlaneta } from "./planetas";

type Linea = { texto: string; cls?: "ko-ojo" };

export function PiProduccionTablas({
  flujo,
  schematics,
  p0table,
  indicePlanetas,
  characters,
  preciosError,
}: {
  flujo: PiFlujo;
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  indicePlanetas: ReadonlyMap<number, number> | null;
  characters: Character[];
  preciosError: string | null;
}) {
  const outIdx = useMemo(() => buildOutIndex(schematics), [schematics]);
  const nombre = (t: number) => nombrePi(t, schematics, outIdx, p0table);
  const nombrePj = new Map(characters.map((c) => [c.character_id, c.name]));

  /** Lo que sale primero (lo que más vale arriba), luego lo que falta, y el resto por tier. */
  const productos = useMemo(() => {
    const grupo = (p: PiProducto) => (p.netoHora > 0 ? 0 : p.faltaHora > 0 ? 1 : 2);
    return [...flujo.productos].sort(
      (a, b) =>
        grupo(a) - grupo(b) ||
        (b.valorDia ?? -1) - (a.valorDia ?? -1) ||
        b.tier - a.tier ||
        a.tipo - b.tipo,
    );
  }, [flujo]);

  /** Un P0 que falta en alguna colonia donde su extractor está PARADO: «lo traes de fuera» sería
   *  un mal consejo, basta reprogramarlo. La misma regla que «Extractor parado» en la vista Visual. */
  const extractorParado = (tipo: number) =>
    flujo.colonias.some(
      (c) =>
        c.extraccion.some((e) => e.tipo === tipo && e.parado) &&
        c.grupos.some((g) => g.frenadoPor === tipo && g.rendimiento < 1),
    );

  /** «Qué pasa con él», en el orden en que importa. Puede ser más de una cosa a la vez. */
  const quePasa = (p: PiProducto): Linea[] => {
    const l: Linea[] = [];
    if (p.netoHora > 0) l.push({ texto: tr("Sale de la red") });
    if (p.faltaHora > 0)
      l.push({
        texto: p.faltaArrastrada
          ? tr("Falta porque quien lo fabrica va frenado")
          : extractorParado(p.tipo)
            ? tr("Te falta: su extractor está parado")
            : tr("Te falta: lo traes de fuera o una fábrica va a medias"),
        cls: "ko-ojo",
      });
    if (p.fabricasSinRuta > 0)
      l.push({
        texto: `${fmtSp(p.fabricasSinRuta)} ${p.fabricasSinRuta === 1 ? tr("fábrica") : tr("fábricas")} ${tr("sin ruta de entrada")}`,
        cls: "ko-ojo",
      });
    if (p.seGastaEn.length > 0 && p.gastadoHora > 0)
      l.push({ texto: `${tr("Se gasta en")} ${p.seGastaEn.map(nombre).join(", ")}` });
    return l;
  };

  const valor = (v: number | null, signo: "+" | "−") =>
    preciosError ? "—" : v == null ? tr("sin precio") : v === 0 ? "—" : `${signo}${fmtIsk(v)}`;

  const colonias = useMemo(
    () =>
      [...flujo.colonias].sort(
        (a, b) =>
          (nombrePj.get(a.planet.character_id) ?? "").localeCompare(nombrePj.get(b.planet.character_id) ?? "") ||
          (a.peorHoras ?? 1e9) - (b.peorHoras ?? 1e9),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [flujo, characters],
  );

  const tituloColonia = (c: PiColonia) =>
    nombrePlaneta(c.planet.system_name, c.planet.planet_id, indicePlanetas) ??
    c.planet.system_name ??
    `#${c.planet.system_id}`;

  const caduca = (c: PiColonia) => {
    if (!c.conDetalle || c.extractores === 0 || c.peorHoras == null) return <span className="muted">—</span>;
    const h = c.peorHoras;
    return (
      <span className={`pi-expiry ${healthClass(h)}`}>
        {h <= 0 ? `${tr("Parados")}: ${fmtSp(c.extractoresParados)} / ${fmtSp(c.extractores)}` : fmtHours(h)}
      </span>
    );
  };

  const visto = (iso: string | null) => {
    const ms = iso ? Date.parse(iso) : NaN;
    return Number.isNaN(ms) ? <span className="ko-ojo">{tr("sin fecha")}</span> : fmtAgo(Date.now() - ms);
  };

  return (
    <>
      <h4 className="ko-etiqueta">{tr("Por producto · toda la red")}</h4>
      <div className="ko-rejilla-tabla">
        <table className="km-table">
          <thead>
            <tr>
              <th>{tr("Producto")}</th>
              <th className="num">{tr("Produces")} / h</th>
              <th className="num">{tr("Gastas")} / h</th>
              <th className="num">{tr("Neto")} / {tr("día")}</th>
              <th className="num">{tr("Valor")} / {tr("día")}</th>
              <th>{tr("Qué pasa con él")}</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.tipo}>
                <td>
                  <span className="ko-rejilla-cosa">
                    <img src={typeIcon(p.tipo, 32)} alt="" width={20} height={20} />
                    {nombre(p.tipo)} <span className="muted small">P{p.tier}</span>
                  </span>
                </td>
                <td className="num">{fmtCant(p.producidoHora)}</td>
                <td className="num">{fmtCant(p.gastadoHora)}</td>
                <td className="num">
                  {p.netoHora > 0 && <div>+{fmtCant(p.netoHora * 24)}</div>}
                  {p.faltaHora > 0 && <div className="ko-ojo">−{fmtCant(p.faltaHora * 24)}</div>}
                  {p.netoHora === 0 && p.faltaHora === 0 && "0"}
                </td>
                <td className="num">
                  {p.netoHora > 0 && <div>{valor(p.valorDia, "+")}</div>}
                  {p.faltaHora > 0 && <div className="ko-ojo">{valor(p.valorFaltaDia, "−")}</div>}
                  {p.netoHora === 0 && p.faltaHora === 0 && "—"}
                </td>
                <td>
                  {quePasa(p).length === 0 ? (
                    <span className="muted">—</span>
                  ) : (
                    quePasa(p).map((l, i) => (
                      <div key={i} className={l.cls}>
                        {l.texto}
                      </div>
                    ))
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4 className="ko-etiqueta">{tr("Por colonia")}</h4>
      <div className="ko-rejilla-tabla">
        <table className="km-table">
          <thead>
            <tr>
              <th>{tr("Colonia")}</th>
              <th>{tr("Personaje")}</th>
              <th className="num">{tr("Extractores")}</th>
              <th className="num">{tr("Fábricas")}</th>
              <th className="num">{tr("Con ruta")}</th>
              <th>{tr("Caduca en")}</th>
              <th>{tr("Vista por última vez")}</th>
            </tr>
          </thead>
          <tbody>
            {colonias.map((c) => {
              const tid = planetaTypeId(c.planet.planet_type);
              const fabricas = c.grupos.reduce((s, g) => s + g.fabricas, 0) + c.fabricasEsquemaDesconocido;
              const conRuta = c.grupos.reduce((s, g) => s + g.conRuta, 0);
              return (
                <tr key={c.clave}>
                  <td>
                    <span className="ko-rejilla-cosa">
                      {tid != null ? (
                        <img className="ko-rejilla-tesela peq" src={typeIcon(tid, 64)} alt="" width={32} height={32} />
                      ) : (
                        <span className="ko-rejilla-tesela peq" aria-hidden="true" />
                      )}
                      <span>
                        <span className="ko-rejilla-nombre">{tituloColonia(c)}</span>
                        <br />
                        <span className="muted small" style={{ textTransform: "capitalize" }}>
                          {tr(c.planet.planet_type)} · {tr("nivel")} {c.planet.upgrade_level}
                        </span>
                      </span>
                    </span>
                  </td>
                  <td>{nombrePj.get(c.planet.character_id) ?? `#${c.planet.character_id}`}</td>
                  {c.conDetalle ? (
                    <>
                      <td className="num">{fmtSp(c.extractores)}</td>
                      <td className="num">{fmtSp(fabricas)}</td>
                      <td className={`num${conRuta < fabricas ? " ko-ojo" : ""}`}>
                        {fmtSp(conRuta)} {tr("de")} {fmtSp(fabricas)}
                      </td>
                    </>
                  ) : (
                    <td colSpan={3} className="muted">
                      {tr("Sin detalle (aún cargando o sin acceso).")}
                    </td>
                  )}
                  <td>{caduca(c)}</td>
                  <td>{visto(c.planet.last_update)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
