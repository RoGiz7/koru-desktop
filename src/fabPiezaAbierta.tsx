// Fabricación · Plan · una pieza abierta (tablero B del boceto). Contesta: «de esta pieza, ¿cuánta
// tengo y dónde, quién me la pide, de dónde la saco y qué supone cada opción?».
//
// ⚠️ AQUÍ NO SE CUENTA. Las runs, los materiales y lo que te llega salen de `fabPlan` (la pieza y su
//   `siLaHicieras`); la duración y quién puede, de `quienPuede`; el coste del trabajo, de
//   `costeFabricar` / `costeReaccion`, con el índice del sistema de la ficha y sus impuestos. Lo
//   único que se multiplica en pantalla es «lo que falta × su precio» y «× su volumen», como ya hace
//   la cifra «A comprar».
// ⚠️ SIN VEREDICTO: las vías van una al lado de otra con sus cifras, y decide el piloto. No se resta
//   una de otra ni se marca cuál «gana».
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr } from "./i18n";
import { fmtIsk, fmtSp, typeIcon } from "./format";
import { Kpi } from "./charts";
import { Glifo } from "./pedidosObtencion";
import { costeFabricar } from "./fabCuenta.ts";
import type { Bonos, Facility, IndustryRigs } from "./fabCuenta.ts";
import { costeReaccion, familiaReaccion } from "./fabReaccion.ts";
import { quienPuede, recetaTrabajo, viasValidas, SIN } from "./fabPlan.ts";
import type { FabPlanInput, Pieza, SiLaHicieras, Via } from "./fabPlan.ts";
import type { CharSkills } from "./fabricacion";
import type { Tab } from "./constants";
import { Barra, duracion, fechaCorta, precioUnidad, etapaTexto, noCuentaTexto, planoTexto, runsTexto, viaGlifo, viaTexto } from "./fabPlanComun";

export type ContextoReceta = Pick<FabPlanInput, "ind" | "tree" | "bpByProduct" | "reactByProduct" | "owned" | "timeFor" | "reactBonosFor">;

/** Un dato que llega de Rust: cargando, leído, o no se pudo leer (y por qué). */
type Lectura<T> = { estado: "cargando" } | { estado: "ok"; v: T } | { estado: "error"; e: string };

export function FabPiezaAbierta(props: {
  p: Pieza;
  /** «Nyx × 1», o «Todos juntos». */
  objetivoTexto: string;
  /** El «si la hicieras» de esta pieza, si lo hay (con «Todos juntos», ver `siLaHicierasNota`). */
  siH: SiLaHicieras | null;
  /** Por qué no hay «si la hicieras» cuando haría falta (Todos juntos con la pieza en varios). */
  siLaHicierasNota: string | null;
  /** Las piezas del mismo alcance (el objetivo o Todos juntos): para «en todo el plan». */
  piezas: Pieza[];
  nombre: (t: number) => string;
  vols: Map<number, number>;
  precios: Map<number, number> | null;
  skillNames: Record<string, string>;
  ctx: ContextoReceta;
  chars: CharSkills[];
  fab: Facility | null;
  reactor: Facility | null;
  ir: IndustryRigs | null;
  bonosFor: ((cat: number | null, grp: number | null) => Bonos) | null;
  onVia: (tid: number, via: string) => void;
  guardando: number | null;
  onAbrir: (tid: number) => void;
  onVolver: () => void;
  onIr: (t: Tab) => void;
  onDonde: (nombre: string) => void;
  onError: (que: string) => (e: unknown) => void;
}) {
  const { p, ctx, nombre } = props;
  const esCasco = p.etapa === "casco";
  const bpId = ctx.bpByProduct.get(p.tid);
  const foId = ctx.reactByProduct.get(p.tid);
  const vias: Via[] = esCasco ? ["fabricar"] : viasValidas(p.tid, ctx.bpByProduct, ctx.reactByProduct);
  // Lo que se compara es Fabricar (o Reaccionar) con Comprar: esas van en tarjeta. Minar,
  // Planetología y LP hoy solo enlazan, así que van en un renglón debajo, salvo la que sea la vía
  // VIGENTE, que sigue siendo tarjeta con su borde y su insignia.
  const enTarjeta = (v: Via) => v === "fabricar" || v === "reaccionar" || v === "comprar" || v === p.via;
  // Una vía guardada que no es de las válidas (`traer`, o cualquier otra que haya en la base de un
  // piloto) es por fuerza la vigente: se enseña como tarjeta más, con su texto. No se puede ELEGIR
  // desde ninguna parte; para salir de ella, «Volver a la vía por defecto». El dato no se toca.
  const rara = !esCasco && p.via !== SIN && !vias.includes(p.via);
  const tarjetas = rara ? [...vias.filter(enTarjeta), p.via] : vias.filter(enTarjeta);
  const otras = vias.filter((v) => !enTarjeta(v));

  // ---- Lo que hace falta leer de Rust: precios ajustados (VEO), índices de los sistemas, Jita. ----
  const idsAdj = useMemo(() => {
    const s = new Set<number>();
    for (const id of [bpId, foId]) {
      const e = id != null ? ctx.ind[id] : undefined;
      for (const [m] of (id === bpId ? e?.m?.in : e?.r?.in) ?? []) s.add(m);
    }
    return [...s].sort((a, b) => a - b).join(",");
  }, [bpId, foId, ctx.ind]);
  const [adj, setAdj] = useState<Lectura<Map<number, number>>>({ estado: "cargando" });
  useEffect(() => {
    if (!idsAdj) {
      setAdj({ estado: "ok", v: new Map() });
      return;
    }
    let vivo = true;
    setAdj({ estado: "cargando" });
    invoke<Record<number, number>>("get_type_adjusted_prices", { ids: idsAdj.split(",").map(Number) })
      .then((r) => vivo && setAdj({ estado: "ok", v: new Map(Object.entries(r).map(([k, v]) => [Number(k), v])) }))
      .catch((e) => {
        console.error("get_type_adjusted_prices", e);
        if (vivo) setAdj({ estado: "error", e: String(e) });
      });
    return () => {
      vivo = false;
    };
  }, [idsAdj]);
  const idxFab = useIndice(bpId != null ? props.fab?.system_id ?? null : null);
  const idxReac = useIndice(foId != null ? props.reactor?.system_id ?? null : null);
  // Jita: la del plan si ya la hay (las piezas con vía Comprar); si no, se pide la de esta.
  const [jita, setJita] = useState<Lectura<number | null>>({ estado: "cargando" });
  const precioPlan = props.precios?.get(p.tid);
  useEffect(() => {
    if (precioPlan != null) {
      setJita({ estado: "ok", v: precioPlan });
      return;
    }
    let vivo = true;
    setJita({ estado: "cargando" });
    invoke<Record<number, number>>("get_hub_sell_prices", { ids: [p.tid], regionId: null })
      .then((r) => vivo && setJita({ estado: "ok", v: r[p.tid] ?? null }))
      .catch((e) => {
        console.error("get_hub_sell_prices", e);
        if (vivo) setJita({ estado: "error", e: String(e) });
      });
    return () => {
      vivo = false;
    };
  }, [p.tid, precioPlan]);

  // ---- Miga y cabecera ----
  const enEtePlan = (t: number) => props.piezas.find((x) => x.tid === t);
  const pideLaPieza = useMemo(() => {
    // En «Todos juntos» la misma pieza puede pedirla el mismo padre en dos objetivos: se suma.
    const m = new Map<number, number>();
    for (const x of p.pedidaPor) m.set(x.tid, (m.get(x.tid) ?? 0) + x.qty);
    return [...m];
  }, [p.pedidaPor]);
  const noCuenta = noCuentaTexto(p);

  const despliega = p.via === "fabricar" || p.via === "reaccionar";

  return (
    <section className="fpl-pieza">
      <nav className="fpl-miga small" aria-label={tr("Dónde estás")}>
        <button className="linklike" onClick={props.onVolver}>
          {tr("Plan")}
        </button>
        <span aria-hidden> › </span>
        <span>{props.objetivoTexto}</span>
        <span aria-hidden> › </span>
        <span>{etapaTexto(p.etapa)}</span>
        <span aria-hidden> › </span>
        <strong>{nombre(p.tid)}</strong>
        <button className="linklike fpl-volver" onClick={props.onVolver}>
          {tr("Volver al plan")}
        </button>
      </nav>

      <div className="fpl-pieza-cab">
        <img src={typeIcon(p.tid, 64)} width={56} height={56} alt="" />
        <div>
          <div className="ko-rejilla-titulo">{nombre(p.tid)}</div>
          <div className="ko-rejilla-nota">
            {etapaTexto(p.etapa)}
            {p.estado === "sin" && <span className="ko-ojo"> · {tr("Sin decidir")}</span>}
          </div>
        </div>
        <button className="linklike small fpl-donde" onClick={() => props.onDonde(nombre(p.tid))}>
          {tr("Ver dónde está")}
        </button>
      </div>
      <div className="kpis compacta">
        <Kpi label={tr("Necesitas")} value={fmtSp(p.necesita)} />
        {p.aqui > 0 && <Kpi label={tr("Aquí")} value={fmtSp(p.aqui)} />}
        {p.nave > 0 && <Kpi label={tr("Dentro de una nave")} value={fmtSp(p.nave)} />}
        {p.fuera > 0 && <Kpi label={tr("En otra estación")} value={fmtSp(p.fuera)} />}
        {p.enMarcha > 0 && <Kpi label={tr("En marcha")} value={fmtSp(p.enMarcha)} />}
        <Kpi label={tr("Falta")} value={fmtSp(p.falta)} tone={p.falta === 0 ? "pos" : undefined} />
      </div>
      <Barra p={p} grande />
      {noCuenta && <p className="ko-rejilla-nota">{noCuenta}</p>}

      {/* ---- Quién la pide (el casco no: lo pide el pedido) ---- */}
      {!esCasco && pideLaPieza.length > 0 && (
        <div className="fpl-pieza-bloque">
          <div className="ko-etiqueta">{tr("Quién la pide")}</div>
          <ul className="fpl-lista">
            {pideLaPieza.map(([t, q]) => (
              <li key={t}>
                <button className="linklike" onClick={() => props.onAbrir(t)}>
                  {nombre(t)}
                </button>{" "}
                <span className="muted">· {fmtSp(q)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ---- En marcha ---- */}
      {p.partesEnMarcha.length > 0 && (
        <div className="fpl-pieza-bloque">
          <div className="ko-etiqueta">{tr("En marcha")}</div>
          <ul className="fpl-lista">
            {p.partesEnMarcha.map((t, i) => (
              <li key={t.jobId ?? i}>
                {fmtSp(t.units)} · {t.entregado ? tr("entregado, aún no lo ves en tus assets") : `${tr("acaba")} ${fechaCorta(t.fin)}`}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ---- De dónde salen las que faltan: una tarjeta por vía, sin veredicto ---- */}
      <div className="fpl-pieza-bloque">
        <div className="ko-etiqueta">
          {p.falta > 0 ? `${tr("De dónde salen las")} ${fmtSp(p.falta)} ${tr("que faltan")}` : tr("De dónde sale")}
        </div>
        {p.falta === 0 && <p className="muted small">{tr("No falta ninguna: la vía solo cambia algo si te falta.")}</p>}
        {esCasco && <p className="muted small">{tr("El casco se fabrica siempre.")}</p>}
        {props.siLaHicierasNota && <p className="muted small">{props.siLaHicierasNota}</p>}
        <div className="fpl-vias">
          {tarjetas.map((v) => (
            <div key={v} className={`fpl-viacard${v === p.via ? " vigente" : ""}`}>
              <div className="fpl-viacard-cab">
                {viaGlifo(v) != null && <Glifo t={viaGlifo(v)!} />}
                <span className="ko-rejilla-nombre">{viaTexto(v)}</span>
                {v === p.via ? (
                  <span className="ko-insignia">{p.viaElegida ? tr("Elegida") : tr("Por defecto")}</span>
                ) : (
                  !esCasco && (
                    <button className="fpl-elegir small" disabled={props.guardando === p.tid} onClick={() => props.onVia(p.tid, v)}>
                      {tr("Elegir")}
                    </button>
                  )
                )}
              </div>
              {rara && v === p.via ? (
                <div className="fpl-viacard-cuerpo small muted">{tr("Una vía guardada que Koru no sabe contar: se respeta tal cual.")}</div>
              ) : v === "fabricar" || v === "reaccionar" ? (
                <TarjetaHacer {...props} como={v === "fabricar" ? "fabricar" : "reaccionar"} idx={v === "fabricar" ? idxFab : idxReac} adj={adj} />
              ) : v === "comprar" ? (
                <TarjetaComprar p={p} jita={jita} vol={props.vols.get(p.tid)} />
              ) : (
                <TarjetaFuera via={v} onIr={props.onIr} />
              )}
            </div>
          ))}
        </div>
        {otras.length > 0 && (
          <div className="fpl-otras small">
            <span className="ko-etiqueta">{tr("Otras vías")}</span>
            {otras.map((v) => {
              const d = destinoFuera(v);
              return (
                <span key={v} className="fpl-otra">
                  {viaGlifo(v) != null && <Glifo t={viaGlifo(v)!} />}
                  <span>{viaTexto(v)}</span>
                  <button className="fpl-elegir small" disabled={props.guardando === p.tid} onClick={() => props.onVia(p.tid, v)}>
                    {tr("Elegir")}
                  </button>
                  {d && (
                    <button className="linklike small" onClick={() => props.onIr(d.tab)}>
                      {d.abrir}
                    </button>
                  )}
                </span>
              );
            })}
          </div>
        )}
        {p.viaElegida && !esCasco && (
          <button className="linklike small" disabled={props.guardando === p.tid} onClick={() => props.onVia(p.tid, "")}>
            {tr("Volver a la vía por defecto")}
          </button>
        )}
        {p.via === SIN && <p className="ko-rejilla-nota ko-ojo">{tr("Sin decidir: elige una vía para que el plan la cuente.")}</p>}
      </div>

      {/* ---- Lo que pide (si despliega) o lo que pediría ---- */}
      {despliega && p.materiales.length > 0 && (
        <div className="fpl-pieza-bloque">
          <div className="ko-etiqueta">{p.via === "reaccionar" ? tr("Lo que pide reaccionarla") : tr("Lo que pide fabricarla")}</div>
          <div className="ko-rejilla-tabla">
            <table className="km-table">
              <thead>
                <tr>
                  <th>{tr("Material")}</th>
                  <th className="num">{tr("Para esta pieza")}</th>
                  <th className="num">{tr("En todo el plan")}</th>
                  <th className="num">{tr("Falta en el plan")}</th>
                  <th>{tr("De dónde sale")}</th>
                </tr>
              </thead>
              <tbody>
                {agrupar(p.materiales).map(([t, q]) => {
                  const m = enEtePlan(t);
                  return (
                    <tr key={t} className="fpl-fila" tabIndex={0} onClick={() => props.onAbrir(t)} onKeyDown={(e) => e.key === "Enter" && props.onAbrir(t)}>
                      <td>
                        <span className="ko-rejilla-cosa">
                          <img src={typeIcon(t, 32)} alt="" width={20} height={20} />
                          {nombre(t)}
                        </span>
                      </td>
                      <td className="num">{fmtSp(q)}</td>
                      <td className="num">{m ? fmtSp(m.necesita) : "—"}</td>
                      <td className={`num${m && m.falta === 0 ? " fpl-ok" : ""}`}>{m ? fmtSp(m.falta) : "—"}</td>
                      <td className={m?.via === SIN ? "ko-ojo" : undefined}>{m ? viaTexto(m.via) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="muted small">{tr("Cada material es otra pieza del plan: al pulsarlo se abre igual que esta.")}</p>
        </div>
      )}
      {!despliega && props.siH && (
        <div className="fpl-pieza-bloque">
          <div className="ko-etiqueta">{props.siH.como === "reaccionar" ? tr("Lo que pediría reaccionarla") : tr("Lo que pediría fabricarla")}</div>
          <p className="small">
            {props.siH.como === "reaccionar" ? tr("Con la fórmula te llega para") : tr("Con el plano te llega para")} {fmtSp(props.siH.runsConLoQueTienes)}{" "}
            {tr("de")} {runsTexto(props.siH.runs)}
          </p>
          <div className="ko-rejilla-tabla">
            <table className="km-table">
              <thead>
                <tr>
                  <th>{tr("Material")}</th>
                  <th className="num">{tr("Pediría")}</th>
                  <th className="num">{tr("Te queda libre")}</th>
                  <th className="num">{tr("Faltaría")}</th>
                </tr>
              </thead>
              <tbody>
                {props.siH.materiales.map((m) => (
                  <tr
                    key={m.tid}
                    {...(enEtePlan(m.tid)
                      ? { className: "fpl-fila", tabIndex: 0, onClick: () => props.onAbrir(m.tid), onKeyDown: (e: React.KeyboardEvent) => e.key === "Enter" && props.onAbrir(m.tid) }
                      : {})}
                  >
                    <td>
                      <span className="ko-rejilla-cosa">
                        <img src={typeIcon(m.tid, 32)} alt="" width={20} height={20} />
                        {nombre(m.tid)}
                      </span>
                    </td>
                    <td className="num">{fmtSp(m.pide)}</td>
                    <td className="num">{fmtSp(m.libre)}</td>
                    <td className={`num${m.faltaria === 0 ? " fpl-ok" : ""}`}>{fmtSp(m.faltaria)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="muted small">{tr("Los que ya están en el plan se abren al pulsarlos; los demás no se piden hasta que elijas esta vía.")}</p>
        </div>
      )}
    </section>
  );
}

/** `materiales` lleva una entrada por material; si el mismo sale dos veces (Todos juntos), se suma. */
function agrupar(l: { tid: number; qty: number }[]): [number, number][] {
  const m = new Map<number, number>();
  for (const x of l) m.set(x.tid, (m.get(x.tid) ?? 0) + x.qty);
  return [...m];
}

/** El índice de costes de un sistema (`get_industry_index`), o null si no hay ficha. */
function useIndice(systemId: number | null): Lectura<Record<string, number>> | null {
  const [r, setR] = useState<Lectura<Record<string, number>>>({ estado: "cargando" });
  useEffect(() => {
    if (systemId == null) return;
    let vivo = true;
    setR({ estado: "cargando" });
    invoke<Record<string, number>>("get_industry_index", { systemId })
      .then((v) => vivo && setR({ estado: "ok", v }))
      .catch((e) => {
        console.error("get_industry_index", e);
        if (vivo) setR({ estado: "error", e: String(e) });
      });
    return () => {
      vivo = false;
    };
  }, [systemId]);
  return systemId == null ? null : r;
}

/** Fabricar o reaccionar: plano, runs, duración, quién puede, coste del trabajo y materiales. */
function TarjetaHacer(
  props: Parameters<typeof FabPiezaAbierta>[0] & {
    como: "fabricar" | "reaccionar";
    idx: Lectura<Record<string, number>> | null;
    adj: Lectura<Map<number, number>>;
  },
) {
  const { p, ctx, como } = props;
  const vigente = p.via === como;
  const siH = props.siH?.como === como ? props.siH : null;
  // Las runs y el ME: las del plan si es la vía vigente; si no, las de «si la hicieras».
  const runs = vigente ? p.runs : siH?.runs ?? null;
  const id = (como === "fabricar" ? ctx.bpByProduct : ctx.reactByProduct).get(p.tid)!;
  const act = como === "fabricar" ? ctx.ind[id]?.m : ctx.ind[id]?.r;
  const mio = ctx.owned.get(Number(id));
  const plano =
    como === "fabricar" ? planoTexto(mio) : mio ? tr("Fórmula tuya") : tr("No tienes la fórmula: se cuenta igual, sin ME");
  const receta = runs != null && runs > 0 ? recetaTrabajo(p.tid, como, runs, ctx) : null;
  const quien = receta ? quienPuede(receta, props.chars) : [];
  const [cat, grp] = ctx.tree?.bp[String(id)] ?? [null, null];

  let coste: string;
  let costeNota: string | null = null;
  const ficha = como === "fabricar" ? props.fab : props.reactor;
  if (runs == null || runs === 0) coste = "—";
  else if (!act?.in) {
    coste = "—";
    costeNota = tr("El plano no pide materiales en el catálogo: sin coste que calcular.");
  } else if (!ficha) {
    coste = "—";
    costeNota = como === "fabricar" ? tr("Sin ficha de fabricar elegida: no hay coste.") : tr("Sin ficha de reaccionar elegida: no hay coste.");
  } else if (props.idx?.estado === "error" || props.adj.estado === "error") {
    coste = "—";
    costeNota = tr("No se pudo leer el índice del sistema o los precios ajustados.");
  } else if (props.idx?.estado !== "ok" || props.adj.estado !== "ok") coste = "…";
  else {
    const c =
      como === "fabricar"
        ? costeFabricar(act, props.adj.v, runs, ficha, props.idx.v, props.bonosFor ? props.bonosFor(cat, grp) : null)
        : costeReaccion(act, props.adj.v, runs, props.idx.v, ficha, familiaReaccion(act, props.ir, ctx.tree, Number(id)));
    if (!c || c.index == null || !("total" in c) || c.total == null) {
      coste = "—";
      costeNota = como === "fabricar" ? tr("El sistema de la ficha no tiene índice de fabricación.") : tr("El sistema de la ficha no tiene índice de reacción.");
    } else {
      coste = `≈ ${fmtIsk(c.total)} ISK`;
      costeNota = `${tr("índice del sistema")} ${(c.index * 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} % · ${tr("con impuestos")}`;
      if (c.faltan > 0) costeNota += ` · ${tr("faltan")} ${fmtSp(c.faltan)} ${tr("precios ajustados: el coste se queda corto")}`;
    }
  }

  // Materiales: los que pide en el plan (vigente) o los de «si la hicieras».
  let mats: string;
  if (vigente) {
    const l = agrupar(p.materiales);
    const cubiertos = l.filter(([t]) => props.piezas.find((x) => x.tid === t)?.falta === 0).length;
    mats = `${fmtSp(l.length)} ${tr("tipos")} · ${fmtSp(cubiertos)} ${tr("ya cubiertos")}`;
  } else if (siH) {
    const tienes = siH.materiales.filter((m) => m.faltaria === 0).length;
    mats = `${fmtSp(siH.materiales.length)} ${tr("tipos")} · ${fmtSp(tienes)} ${tr("te llegan con lo libre")}`;
  } else mats = "—";

  return (
    <div className="fpl-viacard-cuerpo small">
      <div className="ko-rejilla-nota">{plano}</div>
      {runs == null ? (
        <div className="muted">{tr("Sin cuenta para esta vía aquí.")}</div>
      ) : runs === 0 ? (
        <div className="muted">{tr("Nada que hacer: no falta.")}</div>
      ) : (
        <>
          <Dato label={tr("Trabajo")} valor={runsTexto(runs)} pie={quien.length > 0 ? `${duracion(quien[0].seg)} ${tr("en una ranura")}` : undefined} />
          <div className="ko-rejilla-nota">
            {quien.length > 0
              ? `${tr("Pueden lanzarlo")}: ${quien.map((q) => `${q.personaje.name} (${duracion(q.seg)})`).join(" · ")}`
              : `${tr("Nadie")}: ${tr("pide")} ${(act?.sk ?? []).map(([s, l]) => `${props.skillNames[String(s)] ?? `#${s}`} ${l}`).join(" · ")}`}
          </div>
          <Dato label={tr("Coste del trabajo")} valor={coste} pie={costeNota ?? undefined} />
          {/* ⚠️ Al lado de «Comprar» (que SÍ es todo) se leía como si fabricar costara treinta veces
              menos. Es solo el trabajo; el coste completo (trabajo + lo que falte por comprar, a
              varios niveles) es de la fase 4, con Resultados. Línea propia: el pie ya va cargado. */}
          {coste.startsWith("≈") && <div className="ko-rejilla-nota">{tr("Solo el trabajo: los materiales van aparte.")}</div>}
          <Dato label={tr("Materiales")} valor={mats} />
        </>
      )}
    </div>
  );
}

function TarjetaComprar({ p, jita, vol }: { p: Pieza; jita: Lectura<number | null>; vol: number | undefined }) {
  const precio =
    jita.estado === "cargando" ? "…" : jita.estado === "error" || jita.v == null ? "—" : `≈ ${fmtIsk(jita.v * p.falta)} ISK`;
  const pie =
    jita.estado === "error"
      ? tr("No se pudo leer el precio de Jita.")
      : jita.estado === "ok" && jita.v == null
        ? tr("Sin precio en Jita.")
        : jita.estado === "ok" && jita.v != null
          ? `${fmtSp(p.falta)} × ${precioUnidad(jita.v)}`
          : undefined;
  return (
    <div className="fpl-viacard-cuerpo small">
      {p.falta === 0 ? (
        <div className="muted">{tr("Nada que comprar: no falta.")}</div>
      ) : (
        <>
          <Dato label={tr("A venta en Jita")} valor={precio} pie={pie} />
          <Dato
            label={tr("Hay que traer")}
            valor={vol != null ? `${fmtSp(Math.ceil(vol * p.falta))} m³` : "—"}
            pie={vol != null ? `${vol.toLocaleString("es-ES", { maximumFractionDigits: 2 })} m³ ${tr("cada una")}` : tr("Sin volumen conocido.")}
          />
        </>
      )}
    </div>
  );
}

/** Minar, Planetología, LP: en esta fase solo dice de dónde sale y enlaza a su sección. Las
 *  estimaciones de Plan de producción (tu ritmo de minería, lo que dan tus colonias) no se portan
 *  todavía: es deuda de la fase 4, cuando se retira aquella pantalla (HANDOFF). */
function destinoFuera(via: Via): { tab: Tab; texto: string; abrir: string } | null {
  if (via === "minar") return { tab: "mineria", texto: tr("Sale de la minería."), abrir: tr("Abrir Minería") };
  if (via === "pi") return { tab: "planetologia", texto: tr("Sale de tus colonias de planetología."), abrir: tr("Abrir Planetología") };
  if (via === "lp") return { tab: "lealtad", texto: tr("Sale de una tienda de LP."), abrir: tr("Abrir Misiones") };
  return null;
}

function TarjetaFuera({ via, onIr }: { via: Via; onIr: (t: Tab) => void }) {
  const destino = destinoFuera(via);
  if (!destino) return <div className="fpl-viacard-cuerpo small muted">{tr("Una vía guardada que Koru no sabe contar: se respeta tal cual.")}</div>;
  return (
    <div className="fpl-viacard-cuerpo small">
      <div>{destino.texto}</div>
      <button className="linklike" onClick={() => onIr(destino.tab)}>
        {destino.abrir}
      </button>
    </div>
  );
}

function Dato({ label, valor, pie }: { label: string; valor: string; pie?: string }) {
  return (
    <div className="fpl-dato">
      <span className="ko-etiqueta">{label}</span>
      <span className="ko-rejilla-valor">{valor}</span>
      {pie && <span className="ko-rejilla-nota">{pie}</span>}
    </div>
  );
}
