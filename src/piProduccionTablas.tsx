// Planetología · Producción, vista Tablas (pantalla B del boceto): la MISMA cuenta que la vista
// Visual, en dos tablas. No es otra lógica: todo sale de `calcularPiFlujo` (src/piFlujo.ts).
//
// ⚠️ «Neto / día» enseña lo que SALE (+) y lo que FALTA DE FUERA (−, en ámbar) por separado, nunca
//   restados: un mismo P0 puede sobrar en una colonia y faltar en otra, y no viaja (brief, sección
//   6). Si se compensaran, saldría un 0 donde hay dos cosas que hacer.
// ⚠️ El P0 que no llega en una colonia CON extractor NO es un neto negativo (brief, 13): se leía
//   «Produces 21.624 · Gastas 21.624 · Neto −345.023», y quien mira la tabla como una hoja de
//   cálculo ve un error. Esa cifra es lo que las fábricas pedirían de más. Ahí el neto es 0 y lo
//   que pasa va en el texto: «Las fábricas piden N/h: el extractor da para el P %», o el motivo
//   («Su extractor está parado», «No lo extraes donde se gasta»), sin cifra negativa.
import { useMemo } from "react";
import { tr } from "./i18n";
import { fmtAgo, fmtIsk, fmtSp, typeIcon } from "./format";
import type { Character, PiSchematic } from "./types";
import type { PiColonia, PiFlujo, PiProducto } from "./piFlujo";
import { buildOutIndex, fmtCant, fmtHours, fmtPct, healthClass, nombrePi, nombreTipoPlaneta, planetaTypeId, type P0Planets } from "./piComun";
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
    const grupo = (p: PiProducto) => (p.netoHora > 0 ? 0 : p.faltaFueraHora > 0 ? 1 : 2);
    return [...flujo.productos].sort(
      (a, b) =>
        grupo(a) - grupo(b) ||
        (b.valorDia ?? -1) - (a.valorDia ?? -1) ||
        b.tier - a.tier ||
        a.tipo - b.tipo,
    );
  }, [flujo]);

  /** Las colonias CON extractor en las que este P0 frena alguna fábrica (brief, 12.2): esa falta no
   *  es de fuera, la explica el extractor. Las mismas tres que la vista Visual: parado, no lo
   *  extraes ahí, o en marcha y da menos (lo habitual: neutro). */
  const porExtractor = (tipo: number) => {
    const cs = flujo.colonias.filter(
      (c) => c.extractores > 0 && c.grupos.some((g) => g.frenadoPor === tipo && g.rendimiento < 1 && g.conRuta > 0),
    );
    const parado = (c: PiColonia) => c.extraccion.some((e) => e.tipo === tipo && e.parado);
    const enMarcha = (c: PiColonia) => c.extraccion.some((e) => e.tipo === tipo && !e.parado);
    // En marcha y da menos: lo que piden sus fábricas y lo que da, sumado en esas colonias (en
    // una sola, la misma cifra que la fila de Visual).
    let pide = 0;
    let da = 0;
    for (const c of cs)
      if (!parado(c))
        for (const e of c.extraccion)
          if (e.tipo === tipo && !e.parado) {
            pide += e.pideHora;
            da += e.porHora;
          }
    return {
      parado: cs.some(parado),
      noLoExtraes: cs.some((c) => !parado(c) && !enMarcha(c)),
      daMenos: pide > 0 ? { pide, da } : null,
    };
  };
  const faltaExtractor = (p: PiProducto) => {
    const x = p.faltaHora - p.faltaFueraHora;
    return x > 1e-9 * Math.max(1, p.faltaHora) ? x : 0;
  };

  /** «Qué pasa con él», en el orden en que importa. Puede ser más de una cosa a la vez. */
  const quePasa = (p: PiProducto): Linea[] => {
    const l: Linea[] = [];
    if (p.netoHora > 0) l.push({ texto: tr("Sale de la red") });
    if (p.faltaFueraHora > 0)
      l.push({
        texto: p.faltaFueraArrastrada
          ? tr("Falta porque quien lo fabrica va frenado")
          : tr("Te falta: lo traes de fuera o una fábrica va a medias"),
        cls: "ko-ojo",
      });
    if (faltaExtractor(p) > 0) {
      const e = porExtractor(p.tipo);
      if (e.parado) l.push({ texto: tr("Su extractor está parado"), cls: "ko-ojo" });
      if (e.noLoExtraes) l.push({ texto: tr("No lo extraes donde se gasta"), cls: "ko-ojo" });
      if (e.daMenos)
        l.push({
          texto: `${tr("Las fábricas piden")} ${fmtCant(e.daMenos.pide)}/h: ${tr("el extractor da para el")} ${fmtPct(Math.min(1, e.daMenos.da / e.daMenos.pide))}`,
        });
    }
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
      <span className={`pi-expiry ${healthClass(h, flujo.totales.umbralCaducaHoras)}`}>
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
                  {p.faltaFueraHora > 0 && <div className="ko-ojo">−{fmtCant(p.faltaFueraHora * 24)}</div>}
                  {/* El P0 que no llega en una colonia con extractor no es un neto: 0, y el porqué
                      va en «Qué pasa con él» (brief, 13). */}
                  {p.netoHora === 0 && p.faltaFueraHora === 0 && "0"}
                </td>
                <td className="num">
                  {p.netoHora > 0 && <div>{valor(p.valorDia, "+")}</div>}
                  {p.faltaFueraHora > 0 && <div className="ko-ojo">{valor(p.valorFaltaFueraDia, "−")}</div>}
                  {p.netoHora === 0 && p.faltaFueraHora === 0 && "—"}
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
                          {nombreTipoPlaneta(c.planet.planet_type, p0table)} · {tr("nivel")} {c.planet.upgrade_level}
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
