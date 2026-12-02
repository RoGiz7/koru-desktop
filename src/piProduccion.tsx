// Planetología · Producción, vista Visual: la red entera en una rejilla, una fila por colonia.
//
// ★ AQUÍ NO SE CUENTA NADA. Todas las cifras salen de `calcularPiFlujo` (src/piFlujo.ts, con su
//   prueba en scripts/verificar_pi.mjs); esta vista solo las pinta. Si una cifra parece mal, se
//   arregla en piFlujo.ts y su prueba, no con una cuenta paralela aquí.
//
// Qué sale de dónde (brief, sección 10):
// - «Sale de tu red» = el valor SOSTENIDO (lo que la red aguanta sola). «Ahora, con lo guardado»
//   solo si da otra cosa, con lo que dura lo guardado que antes se acaba.
// - «Te falta» = productos con falta DE RAÍZ. Las arrastradas (falta el P1 porque falta el P0) no
//   se cuentan otra vez: se ven en la fila de su fábrica, «Le llega el N % de …».
// - En la fila, el ritmo de una fábrica es el de «ahora» si tira de lo guardado; si no, el sostenido.
//
// ⚠️ La antigua «capacidad bruta» (la salida de TODAS las fábricas a ciclo lleno, valorada) se fue
//   con las tarjetas: un usuario la leyó como lo que gana (30-11), y sumaba intermedios y fábricas
//   sin insumos.
//
// La clasificación de pins del detalle es FUNCIONAL (tiene extractor / tiene esquema / tiene
// contenido), sin listas mágicas de typeIDs.
import { Fragment, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr, getLang } from "./i18n";
import { fmtSp, fmtIsk, typeIcon } from "./format";
import { Kpi } from "./charts";
import type { Character, PlanetDetail, PlanetPin, PiSchematic } from "./types";
import { mediaExtractor, type PiColonia, type PiFlujo, type PiGrupoFabricas } from "./piFlujo";
import {
  buildOutIndex,
  fmtCant,
  fmtHours,
  ritmoTexto,
  healthClass,
  hoursUntil,
  nombrePi,
  planetaTypeId,
  type P0Planets,
} from "./piComun";
import { nombrePlaneta } from "./planetas";
import { usePref } from "./usePref";
import { PiProduccionTablas } from "./piProduccionTablas";

type VistaPi = "visual" | "tablas";
const esVista = (v: unknown): v is VistaPi => v === "visual" || v === "tablas";

/** «Le llega el N %», sin redondear hacia arriba: un 99,6 % no puede decir 100 % al lado de una
 *  fábrica frenada, ni un 0,4 % decir 0 % al lado de una que trabaja algo. */
function fmtPct(f: number): string {
  const n = Math.floor(f * 100);
  return n === 0 && f > 0 ? `${tr("menos del")} 1 %` : `${n} %`;
}

/** El icono de línea de la flecha «va a», sin color propio (`.ko-ico`). */
function IcoFlecha() {
  return (
    <svg className="ko-ico" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

/** La campana de los avisos: el mismo dibujo que la del plan (planNav.tsx). */
function IcoCampana() {
  return (
    <svg className="ko-ico" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 8 2.5 8h-17S6 15 6 9" />
      <path d="M10.2 20.5a2 2 0 0 0 3.6 0" />
    </svg>
  );
}

type Nota = { texto: string; cls?: "ko-ojo" | "ko-mal" };

/** Una cosa de la rejilla: icono, nombre, cifra con su unidad y notas debajo. */
function Cosa({
  tid,
  nombre,
  valor,
  unidad,
  notas = [],
}: {
  tid: number | null;
  nombre: string;
  valor: React.ReactNode;
  unidad?: string;
  notas?: Nota[];
}) {
  return (
    <div className="ko-rejilla-cosa">
      {tid != null ? (
        <img src={typeIcon(tid, 32)} alt="" width={28} height={28} />
      ) : (
        <span className="ko-rejilla-hueco" aria-hidden="true" />
      )}
      <div>
        <div className="ko-rejilla-nombre">{nombre}</div>
        <div className="ko-rejilla-valor">
          {valor}
          {unidad && <span className="ko-rejilla-unidad"> {unidad}</span>}
        </div>
        {notas.map((n, i) => (
          <div key={i} className={`ko-rejilla-nota${n.cls ? ` ${n.cls}` : ""}`}>
            {n.texto}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PiProduccion({
  indicePlanetas,
  indiceError,
  flujo,
  detalles,
  schematics,
  p0table,
  characters,
  preciosError,
  alertHours,
  setAlertHours,
  avisosError,
  setAvisosError,
}: {
  /** planet_id → índice en su sistema (public/planet_index.json); null mientras carga o si falló. */
  indicePlanetas: ReadonlyMap<number, number> | null;
  /** El catálogo de planetas no se pudo leer: las colonias salen sin su número, y se dice. */
  indiceError: string | null;
  flujo: PiFlujo;
  /** El detalle de cada colonia, por su clave: para abrir sus pines. */
  detalles: Map<string, PlanetDetail>;
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  /** Para el nombre de cada personaje en la cabecera de su grupo. */
  characters: Character[];
  /** La carga de precios falló: se dice, y no se confunde con «sin precio». */
  preciosError: string | null;
  /** Horas de aviso (las lee planetologia.tsx: la mayor es el umbral de la cuenta). */
  alertHours: number[] | null;
  setAlertHours: (h: number[]) => void;
  /** No se pudieron leer o guardar: se cuenta con 8 h y se dice. */
  avisosError: string | null;
  setAvisosError: (e: string | null) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [vista, setVista] = usePref<VistaPi>("koru-pi-vista", "visual", esVista);
  const [alertHoursText, setAlertHoursText] = useState("");
  /** Interruptor maestro de los avisos de PI (meta "pi_alerts_on"). ON por defecto. */
  const [alertsOn, setAlertsOn] = useState(true);

  useEffect(() => {
    if (alertHours) setAlertHoursText(alertHours.join(", "));
  }, [alertHours]);
  useEffect(() => {
    invoke<boolean>("get_pi_alerts_on").then(setAlertsOn).catch(() => {});
  }, []);

  const outIdx = useMemo(() => buildOutIndex(schematics), [schematics]);
  const nombre = (t: number) => nombrePi(t, schematics, outIdx, p0table);
  const producto = useMemo(() => new Map(flujo.productos.map((p) => [p.tipo, p])), [flujo]);
  const tierDe = (t: number) => producto.get(t)?.tier ?? 0;
  const porClave = useMemo(() => new Map(flujo.colonias.map((c) => [c.clave, c])), [flujo]);
  /** «Jita IV»; si el planeta no está en el catálogo, el sistema a secas (y el tipo al lado donde
   *  hace falta distinguir): nunca un número inventado. */
  const tituloColonia = (c: PiColonia) =>
    nombrePlaneta(c.planet.system_name, c.planet.planet_id, indicePlanetas) ??
    c.planet.system_name ??
    `#${c.planet.system_id}`;
  const nombreColonia = (c: PiColonia) =>
    nombrePlaneta(c.planet.system_name, c.planet.planet_id, indicePlanetas) ??
    `${c.planet.system_name ?? `#${c.planet.system_id}`} · ${tr(c.planet.planet_type)}`;
  const nombresColonias = (claves: string[]) =>
    claves.map((k) => (porClave.get(k) ? nombreColonia(porClave.get(k)!) : k)).join(", ");

  /** Quién le manda algo a cada colonia: la vuelta de `excedentes[].vaA`. */
  const recibeDe = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const c of flujo.colonias)
      for (const e of c.excedentes)
        for (const k of e.vaA) {
          const s = m.get(k) ?? new Set<string>();
          s.add(c.clave);
          m.set(k, s);
        }
    return m;
  }, [flujo]);

  const t = flujo.totales;
  // Las columnas: la de extracción siempre; P1 a P4 solo si ALGUNA colonia tiene fábricas de ese
  // tier (con los datos de hoy de RoGiz7, P0 → P1: no salen P2 a P4).
  const tiers = [1, 2, 3, 4].filter((n) => flujo.colonias.some((c) => c.grupos.some((g) => g.tier === n)));
  const columnas = `minmax(13rem, 1.1fr) repeat(${1 + tiers.length}, minmax(10rem, 1fr)) minmax(10rem, 1fr)`;

  // Por personaje (en Global); dentro, las enfermas primero, como estaban las tarjetas.
  const nombrePj = new Map(characters.map((c) => [c.character_id, c.name]));
  const grupos = useMemo(() => {
    const m = new Map<number, PiColonia[]>();
    for (const c of flujo.colonias) {
      const l = m.get(c.planet.character_id) ?? [];
      l.push(c);
      m.set(c.planet.character_id, l);
    }
    for (const l of m.values()) l.sort((a, b) => (a.peorHoras ?? 1e9) - (b.peorHoras ?? 1e9));
    return [...m.entries()];
  }, [flujo]);
  const variosPj = grupos.length > 1;

  const sinRuta = flujo.colonias.flatMap((c) =>
    c.grupos.filter((g) => g.sinRuta > 0).map((g) => ({ c, g })),
  );

  /** Lo que se dice debajo de una fábrica. Orden: lo que no se cuenta, de dónde sale, qué la frena. */
  const notasGrupo = (c: PiColonia, g: PiGrupoFabricas): Nota[] => {
    const n: Nota[] = [];
    if (g.sinRuta > 0) {
      const ins = g.insumosSinRuta.map(nombre).join(", ");
      n.push({
        texto: g.conRuta === 0 ? `${tr("Sin ruta de")} ${ins}` : `${fmtSp(g.sinRuta)} ${tr("sin ruta de")} ${ins}`,
        cls: "ko-ojo",
      });
    }
    const tira = g.tiraDeGuardado;
    if (tira.length > 0) {
      const min = tira.reduce((a, b) => (b.quedanHoras < a.quedanHoras ? b : a));
      n.push({
        texto: `${tr("De lo guardado")} · ${tr("da para")} ${fmtHours(min.quedanHoras)}${tira.some((x) => x.sinFecha) ? ` (${tr("sin fecha")})` : ""}`,
      });
    } else if (g.guardadoAgotado.length > 0 && g.rendimiento < 1) {
      n.push({ texto: tr("Lo guardado ya se habrá acabado"), cls: "ko-ojo" });
    }
    const f = g.frenadoPor;
    if (g.conRuta > 0 && f != null && g.rendimiento < 1 && !tira.some((x) => x.insumo === f)) {
      // ⚠️ Un P0 con su extractor CADUCADO tiene oferta 0, pero «no lo produce tu red» sería
      //    mentira: el extractor está ahí y basta reprogramarlo. Se dice lo que pasa de verdad.
      const extParado = tierDe(f) === 0 && c.extraccion.some((e) => e.tipo === f && e.parado);
      // Colonia CON extractor y le falta P0 (brief, 12.2): no es cosa de fuera, lo explica el
      // extractor. En marcha y dando menos que lo que piden las fábricas es el diseño HABITUAL
      // (con la media buena, ~22.000/h contra ~36.000/h): va en neutro, no es una alarma.
      if (tierDe(f) === 0 && c.extractores > 0 && !extParado) {
        const e = c.extraccion.find((x) => x.tipo === f && !x.parado);
        n.push(
          e && e.pideHora > 0
            ? {
                texto: `${tr("El extractor da para el")} ${fmtPct(Math.min(1, e.porHora / e.pideHora))} ${tr("de las fábricas")}`,
              }
            : { texto: `${tr("No extraes")} ${nombre(f)} ${tr("aquí")}`, cls: "ko-ojo" },
        );
        return n;
      }
      n.push({
        texto: extParado
          ? `${tr("Extractor parado")}: ${nombre(f)}`
          : g.frenadoSinOferta
            ? `${nombre(f)}: ${tr("no lo produce tu red")}`
            : `${tr("Le llega el")} ${fmtPct(g.llega)} ${tr("de")} ${nombre(f)}`,
        cls: "ko-ojo",
      });
    }
    return n;
  };

  const estadoColonia = (c: PiColonia): { texto: string; cls: string } => {
    if (!c.conDetalle) return { texto: tr("Sin detalle (aún cargando o sin acceso)."), cls: "" };
    if (c.extractores === 0)
      return { texto: c.grupos.length > 0 ? tr("Solo fábricas") : tr("Sin extractores"), cls: "" };
    const h = c.peorHoras;
    if (h == null) return { texto: "—", cls: "" };
    if (h <= 0)
      return {
        texto: `${tr("Extractores parados")}: ${fmtSp(c.extractoresParados)} / ${fmtSp(c.extractores)}`,
        cls: `pi-expiry ${healthClass(h, t.umbralCaducaHoras)}`,
      };
    return { texto: `${tr("Caduca en")} ${fmtHours(h)}`, cls: `pi-expiry ${healthClass(h, t.umbralCaducaHoras)}` };
  };

  const valorDe = (tipo: number, porHora: number): string => {
    if (preciosError) return "—";
    const p = producto.get(tipo)?.precio;
    return p == null ? tr("sin precio") : `${fmtIsk(porHora * 24 * p)} ISK`;
  };

  const sale = flujo.productos
    .filter((p) => p.netoHora > 0)
    .sort((a, b) => (b.valorDia ?? -1) - (a.valorDia ?? -1) || a.tipo - b.tipo);
  /** Lo que hay que traer de fuera (12.2): el P0 que le falta a una colonia con extractor no, eso lo
   *  explica su fila. */
  const faltaFuera = flujo.productos.filter((p) => p.faltaFueraHora > 0 && !p.faltaFueraArrastrada);
  /** Dónde están las fábricas a las que les falta: «cada uno con su colonia» (un mismo P0 puede
   *  sobrar en una y faltar en otra, y no viaja). Un P0, solo en las colonias sin extractor. */
  const dondeFalta = (tipo: number) =>
    flujo.colonias
      .filter((c) => tierDe(tipo) > 0 || c.extractores === 0)
      .filter((c) => c.grupos.some((g) => g.frenadoPor === tipo && g.rendimiento < 1 && g.conRuta > 0))
      .map((c) => c.clave);

  const ahoraDura = t.ahoraDuracionMinHoras;

  return (
    <>
      {/* Visual o Tablas: la misma cuenta pintada de dos maneras. Lo de arriba (cifras, avisos) es
          común; solo cambia lo de debajo. Se recuerda en `koru-pi-vista`. */}
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "0.5rem" }}>
        <div className="seg">
          <button className={vista === "visual" ? "active" : ""} onClick={() => setVista("visual")}>
            {tr("Visual")}
          </button>
          <button className={vista === "tablas" ? "active" : ""} onClick={() => setVista("tablas")}>
            {tr("Tablas")}
          </button>
        </div>
      </div>
      <div className="kpis">
        <Kpi
          label={tr("Sale de tu red")}
          value={preciosError ? "—" : `${fmtIsk(t.saleValorDia)} ISK/${tr("día")}`}
          pie={
            preciosError
              ? tr("No se pudieron cargar los precios")
              : t.saleTodoConPrecio
                ? tr("Lo que tu red sostiene sola")
                : `${tr("Lo que tu red sostiene sola")} · ${tr("algún producto sin precio")}`
          }
        />
        {!t.ahoraIgualQueSostenido && (
          <Kpi
            label={tr("Ahora, con lo guardado")}
            value={preciosError ? "—" : `${fmtIsk(t.ahoraValorDia)} ISK/${tr("día")}`}
            pie={
              ahoraDura == null ? undefined : (
                <span className={ahoraDura < 24 ? "ko-ojo" : undefined}>
                  {tr("Da para")} {fmtHours(ahoraDura)}
                  {t.ahoraSinFecha ? ` (${tr("sin fecha")})` : ""}
                </span>
              )
            }
          />
        )}
        <Kpi label={tr("Colonias")} value={fmtSp(t.colonias)} />
        <Kpi
          label={tr("Extractores parados")}
          value={fmtSp(t.extractoresParados)}
          tone={t.extractoresParados > 0 ? "neg" : undefined}
        />
        <Kpi
          label={`${tr("Caducan en menos de")} ${fmtSp(t.umbralCaducaHoras)} h`}
          value={fmtSp(t.caducanPronto)}
          tone={t.caducanPronto > 0 ? "ojo" : undefined}
        />
        <Kpi
          label={tr("Fábricas sin ruta")}
          value={fmtSp(t.fabricasSinRuta)}
          tone={t.fabricasSinRuta > 0 ? "ojo" : undefined}
        />
        <Kpi
          label={tr("Te falta")}
          value={fmtSp(t.productosQueFaltanFuera)}
          tone={t.productosQueFaltanFuera > 0 ? "ojo" : undefined}
          pie={
            t.productosQueFaltanFuera === 0
              ? tr("Nada que traer de fuera")
              : t.productosQueFaltanFuera === 1
                ? tr("producto")
                : tr("productos")
          }
        />
      </div>

      {preciosError && (
        <div className="ko-franja ojo">
          {tr("No se pudieron cargar los precios")}: {preciosError}
        </div>
      )}
      {sinRuta.length > 0 && (
        <div className="ko-franja ojo">
          {sinRuta.map(({ c, g }) => (
            <div key={`${c.clave}:${g.esquemaId}`}>
              {fmtSp(g.sinRuta)} {g.sinRuta === 1 ? tr("fábrica") : tr("fábricas")} {tr("de")} {nombre(g.producto)}{" "}
              {tr("en")} {nombreColonia(c)}: {tr("sin ruta de entrada de")} {g.insumosSinRuta.map(nombre).join(", ")}.{" "}
              {tr("No se cuentan.")}
            </div>
          ))}
        </div>
      )}
      {t.fabricasEsquemaDesconocido > 0 && (
        <div className="ko-franja ojo">
          {fmtSp(t.fabricasEsquemaDesconocido)} {tr("fábricas con un esquema que Koru no conoce: no se cuentan.")}
        </div>
      )}
      <p className="muted small">
        {tr("ESI enseña cada colonia como estaba la última vez que la abriste en el juego.")}
        {indiceError && ` ${tr("No se pudo leer el catálogo de planetas: las colonias salen sin su número")} (${indiceError}).`}
      </p>

      <div className="pi-alert-cfg small">
        {/* Interruptor MAESTRO (feedback de un jugador sin PI al que le saltaba «PARADOS»):
            en OFF no suena ni notifica NADA de PI — la sección sigue enseñando el estado igual,
            el mismo contrato que el interruptor del intel. */}
        <label style={{ marginRight: "0.6rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}>
          <input
            type="checkbox"
            checked={alertsOn}
            onChange={async (e) => {
              const v = e.target.checked;
              setAlertsOn(v);
              try {
                await invoke("set_pi_alerts_on", { on: v });
              } catch {
                setAlertsOn(!v); // si no se pudo guardar, la UI no miente
              }
            }}
          />
          <IcoCampana />
          {tr("Avisos de PI")} {alertsOn ? "ON" : "OFF"}
        </label>
        <span className="muted">{tr("Avisos de extractor (horas, separadas por coma):")}</span>
        <input
          value={alertHoursText}
          onChange={(e) => setAlertHoursText(e.target.value)}
          placeholder="8, 1"
          style={{ width: "6rem" }}
        />
        <button
          onClick={async () => {
            const nums = alertHoursText
              .split(",")
              .map((s) => parseFloat(s.trim()))
              .filter((n) => !Number.isNaN(n) && n > 0);
            try {
              const saved = await invoke<number[]>("set_pi_alert_hours", { hours: nums });
              setAlertHours(saved);
              setAvisosError(null);
            } catch (e) {
              // Antes era un catch vacío: el botón no hacía nada y no se sabía por qué.
              setAvisosError(String(e));
            }
          }}
        >
          {tr("Guardar avisos")}
        </button>
        {avisosError && (
          <span className="ko-ojo">
            {tr("No se pudieron leer o guardar las horas de aviso; se cuenta con 8 h")} ({avisosError})
          </span>
        )}
        {alertHours && alertHours.length > 0 && (
          <span className="muted">
            {tr("Avisará a")} {alertHours.map((h) => `${h}h`).join(" · ")} {tr("y al pararse.")}
          </span>
        )}
      </div>

      {vista === "tablas" ? (
        <PiProduccionTablas
          flujo={flujo}
          schematics={schematics}
          p0table={p0table}
          indicePlanetas={indicePlanetas}
          characters={characters}
          preciosError={preciosError}
        />
      ) : (
        <div className="ko-rejilla">
          <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: columnas }}>
            <span className="ko-etiqueta">{tr("Colonia")}</span>
            <span className="ko-etiqueta">{tr("Extrae")} · P0</span>
            {tiers.map((n) => (
              <span key={n} className="ko-etiqueta">{`P${n}`}</span>
            ))}
            <span className="ko-etiqueta">{tr("Sale de la red")}</span>
          </div>

          {grupos.map(([pj, cols]) => (
            <Fragment key={pj}>
              {variosPj && (
                <div className="ko-rejilla-grupo">
                  <img
                    src={`https://images.evetech.net/characters/${pj}/portrait?size=32`}
                    alt=""
                    width={24}
                    height={24}
                    style={{ borderRadius: "50%" }}
                  />
                  <strong>{nombrePj.get(pj) ?? `#${pj}`}</strong>
                  <span className="muted small">
                    {fmtSp(cols.length)} {cols.length === 1 ? tr("colonia") : tr("colonias")}
                  </span>
                </div>
              )}
              {cols.map((c) => {
                const est = estadoColonia(c);
                const tid = planetaTypeId(c.planet.planet_type);
                const abierta = open === c.clave;
                const det = detalles.get(c.clave);
                const recibe = [...(recibeDe.get(c.clave) ?? [])];
                return (
                  <Fragment key={c.clave}>
                    <div
                      className={`ko-rejilla-fila pulsable${abierta ? " abierta" : ""}`}
                      style={{ gridTemplateColumns: columnas }}
                      onClick={() => setOpen(abierta ? null : c.clave)}
                      title={tr("Pulsa para ver sus pines")}
                    >
                      {/* Envuelta: la celda de la rejilla es una columna; la cosa, una fila. */}
                      <div>
                        <div className="ko-rejilla-cosa">
                          {tid != null ? (
                            <img className="ko-rejilla-tesela" src={typeIcon(tid, 64)} alt="" width={48} height={48} />
                          ) : (
                            <span className="ko-rejilla-tesela" aria-hidden="true" />
                          )}
                          <div>
                            <div className="ko-rejilla-titulo">{tituloColonia(c)}</div>
                            <div className="ko-rejilla-nota" style={{ textTransform: "capitalize" }}>
                              {tr(c.planet.planet_type)} · {tr("nivel")} {c.planet.upgrade_level}
                            </div>
                            <div className={`ko-rejilla-nota ${est.cls}`}>{est.texto}</div>
                          </div>
                        </div>
                      </div>

                      <div>
                        {!c.conDetalle ? (
                          <span className="muted">—</span>
                        ) : c.extraccion.length > 0 ? (
                          c.extraccion.map((e) =>
                            e.tipo == null ? (
                              <Cosa
                                key="sin"
                                tid={null}
                                nombre={tr("Extractor")}
                                valor={<span className="ko-mal">{tr("sin programa")}</span>}
                              />
                            ) : (
                              <Cosa
                                key={e.tipo}
                                tid={e.tipo}
                                nombre={nombre(e.tipo)}
                                valor={
                                  e.parado ? (
                                    <span className="ko-mal">{tr("Parado")}</span>
                                  ) : (
                                    `${e.ritmoAprox ? "≈ " : ""}${fmtCant(e.porHora)}`
                                  )
                                }
                                unidad={e.parado ? undefined : "/h"}
                                notas={
                                  e.extractores > 1
                                    ? [{ texto: `${fmtSp(e.extractores)} ${tr("extractores")}` }]
                                    : []
                                }
                              />
                            ),
                          )
                        ) : recibe.length > 0 ? (
                          <span className="ko-rejilla-nota">
                            {tr("Recibe de")} {nombresColonias(recibe)}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </div>

                      {tiers.map((n) => {
                        const gs = c.grupos.filter((g) => g.tier === n);
                        return (
                          <div key={n}>
                            {gs.length === 0 ? (
                              <span className="muted">—</span>
                            ) : (
                              gs.map((g) => {
                                const ritmo = g.tiraDeGuardado.length > 0 ? g.ritmoAhoraHora : g.ritmoHora;
                                return (
                                  <Cosa
                                    key={g.esquemaId}
                                    tid={g.producto}
                                    nombre={nombre(g.producto)}
                                    valor={fmtCant(ritmo)}
                                    unidad={`/h · ${fmtSp(g.fabricas)} ${g.fabricas === 1 ? tr("fábrica") : tr("fábricas")}`}
                                    notas={notasGrupo(c, g)}
                                  />
                                );
                              })
                            )}
                          </div>
                        );
                      })}

                      <div>
                        {c.excedentes.length === 0 ? (
                          <span className="muted">—</span>
                        ) : (
                          c.excedentes.map((e) =>
                            e.vaA.length > 0 ? (
                              <span key={e.tipo} className="ko-rejilla-va">
                                <IcoFlecha />
                                {nombre(e.tipo)}: {tr("va a")} {nombresColonias(e.vaA)}
                              </span>
                            ) : (
                              <Cosa
                                key={e.tipo}
                                tid={e.tipo}
                                nombre={nombre(e.tipo)}
                                valor={fmtCant(e.porHora * 24)}
                                unidad={`/${tr("día")}`}
                                notas={[{ texto: valorDe(e.tipo, e.porHora) }]}
                              />
                            ),
                          )
                        )}
                      </div>
                    </div>
                    {abierta && det && (
                      <div className="ko-rejilla-detalle">
                        <ColonyPins pins={det.pins} schematics={schematics} umbralHoras={t.umbralCaducaHoras} nombre={nombre} />
                      </div>
                    )}
                  </Fragment>
                );
              })}
            </Fragment>
          ))}

          <div className="ko-rejilla-total">
            <div>
              <span className="ko-etiqueta">{tr("Total que sale")}</span>
              {sale.length === 0 ? (
                <div className="ko-rejilla-nota">{tr("No sale nada de tu red.")}</div>
              ) : (
                sale.map((p) => (
                  <Cosa
                    key={p.tipo}
                    tid={p.tipo}
                    nombre={nombre(p.tipo)}
                    valor={fmtCant(p.netoHora * 24)}
                    unidad={`/${tr("día")}`}
                    notas={[{ texto: valorDe(p.tipo, p.netoHora) }]}
                  />
                ))
              )}
            </div>
            <div>
              <span className="ko-etiqueta">{tr("Te falta")}</span>
              {faltaFuera.length === 0 ? (
                <div className="ko-rejilla-nota">{tr("Nada que traer de fuera")}</div>
              ) : (
                faltaFuera.map((p) => {
                  const notas: Nota[] = [];
                  const donde = dondeFalta(p.tipo);
                  if (donde.length > 0) notas.push({ texto: `${tr("En")} ${nombresColonias(donde)}` });
                  if (p.guardadoFueraFalta > 0) notas.push({ texto: `${tr("Guardado")}: ${fmtSp(p.guardadoFueraFalta)}` });
                  if (!preciosError && p.valorFaltaFueraDia != null && p.valorFaltaFueraDia > 0)
                    notas.push({ texto: `${tr("Unos")} ${fmtIsk(p.valorFaltaFueraDia)} ISK/${tr("día")} ${tr("si lo compras")}` });
                  return (
                    <Cosa
                      key={p.tipo}
                      tid={p.tipo}
                      nombre={nombre(p.tipo)}
                      valor={fmtCant(p.faltaFueraHora * 24)}
                      unidad={`/${tr("día")}`}
                      notas={notas}
                    />
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/** Detalle de pins de una colonia, agrupado FUNCIONALMENTE (sin listas mágicas de typeIDs). */
function ColonyPins({
  pins,
  schematics,
  umbralHoras,
  nombre,
}: {
  pins: PlanetPin[];
  schematics: Record<string, PiSchematic>;
  /** El de «caducan pronto» (12.3), el mismo que la cifra de arriba. */
  umbralHoras: number;
  /** El nombre de un producto de PI en el idioma de la app (nombrePi). */
  nombre: (t: number) => string;
}) {
  const extractors = pins.filter((p) => p.extractor != null);
  const storages = pins.filter(
    (p) => p.extractor == null && p.schematic_id == null && p.contents.length > 0,
  );
  // Las fábricas iguales, juntas (brief, 12.6): «6 × Biocombustible · 20 cada 30 min», no seis
  // renglones idénticos. En el orden en que aparecen.
  const fabricas = new Map<number, number>();
  for (const p of pins)
    if (p.extractor == null && p.schematic_id != null)
      fabricas.set(p.schematic_id, (fabricas.get(p.schematic_id) ?? 0) + 1);
  return (
    <div className="pi-pins" onClick={(e) => e.stopPropagation()}>
      {extractors.length > 0 && (
        <div className="pi-pin-group small">
          <strong>{tr("Extractores")}</strong>
          {extractors.map((p) => {
            const h = hoursUntil(p.expiry_time);
            const ex = p.extractor!;
            const programmed = !!(ex.product_type_id && ex.qty_per_cycle && ex.cycle_time);
            // ⚠️ Un extractor parado NO enseña ritmo: «26.812/h … parado» se leía como si
            //    extrajera. Solo el producto y «parado». En marcha: la media del programa (12.1)
            //    y lo que le queda.
            const parado = !programmed || (h != null && h <= 0);
            const cls = healthClass(parado ? 0 : h, umbralHoras);
            return (
              <div key={p.pin_id} className={`pi-pin ${cls}`}>
                {!programmed ? (
                  <span className="pi-dead-txt">{tr("sin programa")}</span>
                ) : (
                  <>
                    <img src={typeIcon(ex.product_type_id!, 32) ?? undefined} alt="" width={18} height={18} />
                    <span>{nombre(ex.product_type_id!)}</span>
                    {parado ? (
                      <span className="pi-dead-txt">{tr("parado")}</span>
                    ) : (
                      <>
                        <span>{ritmoTexto(mediaExtractor(ex.qty_per_cycle!, ex.cycle_time!, p.install_time, p.expiry_time))}</span>
                        <span className={`pi-expiry ${cls}`}>
                          {h != null ? `${tr("quedan")} ${fmtHours(h)}` : "—"}
                        </span>
                      </>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
      {fabricas.size > 0 && (
        <div className="pi-pin-group small">
          <strong>{tr("Fábricas")}</strong>
          {[...fabricas].map(([id, n]) => {
            const sch = schematics[String(id)];
            return (
              <div key={id} className="pi-pin">
                {sch ? (
                  <>
                    <img src={typeIcon(sch.out[0], 32) ?? undefined} alt="" width={18} height={18} />
                    <span>
                      {fmtSp(n)} × {getLang() === "es" ? sch.n.es : sch.n.en}
                    </span>
                    <span className="muted">
                      · {fmtSp(sch.out[1])} {tr("cada")} {fmtSp(Math.round(sch.t / 60))} min
                    </span>
                  </>
                ) : (
                  <span className="muted">
                    {fmtSp(n)} × #{id}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}
      {storages.length > 0 && (
        <div className="pi-pin-group small">
          <strong>{tr("Almacenes y launchpads")}</strong>
          {storages.map((p) => (
            <div key={p.pin_id} className="pi-pin">
              {/* Cada cantidad con su nombre (12.6): el icono solo no se distingue entre P0. */}
              {p.contents.map((c) => (
                <span key={c.type_id} className="pi-prod">
                  <img src={typeIcon(c.type_id, 32) ?? undefined} alt="" width={16} height={16} />
                  {nombre(c.type_id)} {fmtSp(c.amount)}
                </span>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
