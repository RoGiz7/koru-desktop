// Fabricación · Plan (tablero A del boceto): pinta lo que sale de `fabPlan` (src/fabPlan.ts). No
// cuenta nada que no sea sumar lo que ya está en las piezas. De arriba abajo: hangares que no se
// leyeron · cifras · objetivos · instalaciones · filtros · bandas por etapa con sus teselas.
//
// ⚠️ Color: todo neutro. Verde SOLO para «cubierto»; ámbar SOLO para «sin decidir» y para lo que no
//   se pudo leer. La barra de cada pieza distingue sus cuatro trozos por CLARIDAD, no por color: un
//   color por trozo habría competido con el juicio (docs/ESTILO.md, regla 1).
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr } from "./i18n";
import { fmtIsk, fmtSp, typeIcon } from "./format";
import { Kpi } from "./charts";
import { Glifo, TID } from "./pedidosObtencion";
import { juntarObjetivos, viaPorDefecto, viasValidas, SIN } from "./fabPlan.ts";
import type { Etapa, Familia, FabPlanResult, ObjetivoPlan, Pieza, SiLaHicieras, Via } from "./fabPlan.ts";
import type { Facility } from "./fabCuenta.ts";
import type { OwnedBp } from "./pedidosPlan";
import type { FabStockFila } from "./fabStock.ts";
import type { FalloStock } from "./fabricacion";
import type { Tab } from "./constants";

type Filtro = "todo" | "conseguir" | "sin" | "marcha" | "cubierto";

/** El nombre de una vía, con `tr` de LITERALES (audit_i18n no ve `tr(variable)`). Una vía guardada
 *  que no es de las conocidas (`traer`…) sale tal cual: se respeta, no se inventa un nombre. */
function viaTexto(v: Via): string {
  switch (v) {
    case "fabricar":
      return tr("Fabricar");
    case "reaccionar":
      return tr("Reaccionar");
    case "comprar":
      return tr("Comprar");
    case "minar":
      return tr("Minar");
    case "pi":
      return tr("Planetología");
    case "lp":
      return tr("LP");
    case SIN:
      return tr("Sin decidir");
    default:
      return v;
  }
}
function viaGlifo(v: Via): number | null {
  if (v === "fabricar") return TID.fabricar;
  if (v === "reaccionar") return TID.reaccionar;
  if (v === "comprar") return TID.comprar;
  if (v === "minar") return TID.minar;
  if (v === "pi") return TID.pi;
  return null;
}
function etapaTexto(e: Etapa): string {
  switch (e) {
    case "casco":
      return tr("Casco");
    case "componente":
      return tr("Componentes");
    case "intermedia":
      return tr("Piezas intermedias");
    case "reaccion":
      return tr("Reacciones");
    case "materia":
      return tr("Materia prima");
  }
}
function familiaTexto(f: Familia): string {
  switch (f) {
    case "minerales":
      return tr("Minerales");
    case "luna":
      return tr("Materiales de luna");
    case "hielo":
      return tr("Productos de hielo");
    case "gas":
      return tr("Gas");
    case "planetologia":
      return tr("Planetología");
    case "otros":
      return tr("Otros");
  }
}
const ETAPAS: Etapa[] = ["casco", "componente", "intermedia", "reaccion", "materia"];
const FAMILIAS: Familia[] = ["minerales", "luna", "hielo", "gas", "planetologia", "otros"];

/** Segundos → «45 min», «20 h», «3 d 4 h». Con 0, «ya». */
function duracion(seg: number): string {
  if (seg <= 0) return tr("ya");
  const min = Math.round(seg / 60);
  if (min < 60) return `${Math.max(1, min)} min`;
  const h = Math.round(seg / 3600);
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

const pasaFiltro = (p: Pieza, f: Filtro) =>
  f === "todo" ||
  (f === "conseguir" && p.falta > 0) ||
  (f === "sin" && p.estado === "sin") ||
  (f === "marcha" && p.enMarcha > 0) ||
  (f === "cubierto" && p.estado === "cubierto");

export function FabPlanVista(props: {
  plan: FabPlanResult | null;
  cargando: boolean;
  stock: { filas: FabStockFila[]; fallos: FalloStock[]; leidos: number; total: number; listo: boolean } | null;
  nombrePj: (id: number) => string;
  names: Map<number, string>;
  skillNames: Record<string, string>;
  bpByProduct: Map<number, string>;
  reactByProduct: Map<number, string>;
  owned: Map<number, OwnedBp>;
  fabricas: Facility[];
  reactores: Facility[];
  fab: Facility | null;
  reactor: Facility | null;
  onFab: (id: number) => void;
  onReactor: (id: number) => void;
  instalacionesConocidas: boolean;
  onVia: (tid: number, via: string) => void;
  guardando: number | null;
  onIr: (t: Tab) => void;
  onError: (que: string) => (e: unknown) => void;
}) {
  const { plan, stock, names, onIr } = props;
  const nombre = (t: number) => names.get(t) ?? `#${t}`;
  const [sel, setSel] = useState<number | "todos">("todos");
  const [filtro, setFiltro] = useState<Filtro>("todo");

  const objetivos = plan?.objetivos ?? [];
  // Si el pedido elegido desaparece (se entregó, se borró), se vuelve a «Todos juntos».
  const elegido: ObjetivoPlan | null = sel === "todos" ? null : objetivos.find((o) => o.order.id === sel) ?? null;
  const piezas: Pieza[] = useMemo(
    () => (elegido ? elegido.piezas : juntarObjetivos(objetivos)),
    [elegido, objetivos],
  );

  // Precios de Jita de lo que se COMPRA, de todos los objetivos a la vez: cambiar de objetivo no
  // vuelve a preguntar. Un tipo sin precio NO cuenta 0: se dice cuántos van sin precio.
  const compra = useMemo(() => {
    const s = new Set<number>();
    for (const o of objetivos) for (const p of o.piezas) if (p.via === "comprar" && p.falta > 0) s.add(p.tid);
    return [...s].sort((a, b) => a - b).join(",");
  }, [objetivos]);
  const [precios, setPrecios] = useState<{ clave: string; m: Map<number, number> | null; error: boolean }>({ clave: "", m: null, error: false });
  useEffect(() => {
    if (!compra) return;
    let vivo = true;
    setPrecios({ clave: compra, m: null, error: false });
    invoke<Record<number, number>>("get_hub_sell_prices", { ids: compra.split(",").map(Number), regionId: null })
      .then((r) => vivo && setPrecios({ clave: compra, m: new Map(Object.entries(r).map(([k, v]) => [Number(k), v])), error: false }))
      .catch((e) => {
        props.onError("get_hub_sell_prices")(e);
        if (vivo) setPrecios({ clave: compra, m: null, error: true });
      });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compra]);

  // ---- La franja de los hangares: lo que no se leyó NO es un cero. ----
  const franjaHangares = stock && (
    <>
      {!stock.listo && (
        <div className="ko-franja">
          {tr("Leyendo hangares")}: {fmtSp(stock.leidos)} {tr("de")} {fmtSp(stock.total)} {tr("personajes")}…
        </div>
      )}
      <FranjaFallos fallos={stock.fallos.filter((f) => f.motivo === "error")} nombrePj={props.nombrePj} texto={tr("No se pudieron leer los hangares de")} />
      <FranjaFallos fallos={stock.fallos.filter((f) => f.motivo === "incompleta")} nombrePj={props.nombrePj} texto={tr("Llegó incompleta la lectura de los hangares de")} />
      <FranjaFallos fallos={stock.fallos.filter((f) => f.motivo === "permiso")} nombrePj={props.nombrePj} texto={tr("Sin permiso para leer los assets de")} />
    </>
  );

  if (!plan) {
    return (
      <>
        {franjaHangares}
        {props.cargando && <p className="muted">{tr("Cargando el plan…")}</p>}
      </>
    );
  }

  // ---- Cifras ----
  const cubiertas = piezas.filter((p) => p.estado === "cubierto").length;
  const porLanzar = piezas.filter((p) => p.runs > 0).length;
  const enMarchaN = piezas.reduce((s, p) => s + p.partesEnMarcha.length, 0);
  const aComprar = piezas.filter((p) => p.via === "comprar" && p.falta > 0);
  let iskCompra = 0;
  let sinPrecio = 0;
  for (const p of aComprar) {
    const v = precios.m?.get(p.tid);
    if (v == null) sinPrecio++;
    else iskCompra += v * p.falta;
  }
  const preciosListos = precios.m != null && precios.clave === compra;
  const sinDecidir = piezas.filter((p) => p.estado === "sin").length;
  const vistos = elegido ? [elegido] : objetivos;
  const comoMinimo = vistos.reduce((m, o) => Math.max(m, o.comoMinimoSeg), 0);
  const sinLanzar = vistos.reduce((s, o) => s + o.sinLanzar, 0);

  const cuenta = (f: Filtro) => piezas.filter((p) => pasaFiltro(p, f)).length;
  const visibles = piezas.filter((p) => pasaFiltro(p, filtro));

  return (
    <>
      {franjaHangares}
      {!props.instalacionesConocidas && objetivos.length > 0 && (
        <p className="muted small">
          {tr("Ninguna ficha elegida tiene estructura conocida: todo tu stock cuenta como «aquí» y no se distingue lo que hay que traer.")}
        </p>
      )}

      <div className="kpis">
        <Kpi label={tr("Objetivos")} value={fmtSp(objetivos.length)} />
        <Kpi label={tr("Piezas")} value={fmtSp(piezas.length)} pie={`${fmtSp(cubiertas)} ${cubiertas === 1 ? tr("cubierta") : tr("cubiertas")}`} />
        <Kpi label={tr("Trabajos por lanzar")} value={fmtSp(porLanzar)} pie={`${fmtSp(enMarchaN)} ${tr("en marcha")}`} />
        <Kpi
          label={tr("A comprar")}
          value={aComprar.length === 0 ? "0" : precios.error ? "—" : preciosListos ? fmtIsk(iskCompra) : "…"}
          tone={precios.error && aComprar.length > 0 ? "ojo" : undefined}
          pie={
            <>
              {fmtSp(aComprar.length)} {tr("tipos")} · {tr("a venta en Jita")}
              {preciosListos && sinPrecio > 0 && ` · ${fmtSp(sinPrecio)} ${tr("sin precio")}`}
            </>
          }
        />
        <Kpi label={tr("Sin decidir")} value={fmtSp(sinDecidir)} tone={sinDecidir > 0 ? "ojo" : undefined} />
        <Kpi
          label={tr("Listo, como mínimo")}
          value={objetivos.length === 0 ? "—" : duracion(comoMinimo)}
          pie={sinLanzar > 0 ? `${tr("sin contar")} ${fmtSp(sinLanzar)} ${tr("que nadie puede lanzar")}` : undefined}
        />
      </div>

      {/* ---- Objetivos ---- */}
      <div className="fpl-cab">
        <span className="ko-etiqueta">{tr("Objetivos")}</span>
        <button className="linklike small" onClick={() => onIr("pedidos")}>
          {tr("Gestionar pedidos")}
        </button>
      </div>
      {objetivos.length === 0 ? (
        <p className="muted">
          {tr("No hay pedidos activos. Apunta lo que te encargan en Plan de producción y aquí sale el plan, pieza a pieza.")}{" "}
          <button className="linklike" onClick={() => onIr("pedidos")}>
            {tr("Gestionar pedidos")}
          </button>
        </p>
      ) : (
        <div className="fpl-objetivos">
          <button className={`fpl-objetivo${sel === "todos" || !elegido ? " activa" : ""}`} onClick={() => setSel("todos")}>
            <span className="ko-rejilla-nombre">{tr("Todos juntos")}</span>
            <span className="ko-rejilla-nota">
              {fmtSp(objetivos.length)} {objetivos.length === 1 ? tr("objetivo") : tr("objetivos")}
            </span>
          </button>
          {objetivos.map((o) => (
            <TarjetaObjetivo key={o.order.id ?? o.order.product_type_id} o={o} activa={elegido === o} onClick={() => o.order.id != null && setSel(o.order.id)} nombre={nombre} />
          ))}
        </div>
      )}

      {/* ---- Instalaciones ---- */}
      <div className="fpl-instalaciones">
        <label className="small">
          <Glifo t={TID.fabricar} /> {tr("Fabricar en")}{" "}
          <select value={props.fab?.id ?? 0} onChange={(e) => props.onFab(Number(e.target.value))}>
            <option value={0}>{tr("— sin instalación (solo ME) —")}</option>
            {props.fabricas.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        </label>
        {/* Sin ninguna ficha con reactor, el selector no se enseña: no habría nada que elegir. */}
        {props.reactores.length > 0 && (
          <label className="small">
            <Glifo t={TID.reaccionar} /> {tr("Reaccionar en")}{" "}
            <select value={props.reactor?.id ?? 0} onChange={(e) => props.onReactor(Number(e.target.value))}>
              <option value={0}>{tr("— sin reactor —")}</option>
              {props.reactores.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {objetivos.length > 0 && (
        <>
          {/* ---- Filtros + leyenda ---- */}
          <div className="fpl-filtros">
            <div className="tabs bp-subtabs">
              {(
                [
                  ["todo", tr("Todo")],
                  ["conseguir", tr("Con algo por conseguir")],
                  ["sin", tr("Sin decidir")],
                  ["marcha", tr("En marcha")],
                  ["cubierto", tr("Cubierto")],
                ] as [Filtro, string][]
              ).map(([k, label]) => (
                <button key={k} className={`tab${filtro === k ? " active" : ""}`} onClick={() => setFiltro(k)}>
                  {label} <span className="fpl-n">{fmtSp(cuenta(k))}</span>
                </button>
              ))}
            </div>
            <div className="fpl-leyenda small">
              <span><i className="fpl-seg aqui" /> {tr("aquí")}</span>
              <span><i className="fpl-seg nave" /> {tr("dentro de una nave")}</span>
              <span><i className="fpl-seg fuera" /> {tr("en otra estación")}</span>
              <span><i className="fpl-seg marcha" /> {tr("en marcha")}</span>
              <span><i className="fpl-seg vacio" /> {tr("falta")}</span>
            </div>
          </div>

          {/* ---- Bandas por etapa ---- */}
          {ETAPAS.map((et) => {
            const todas = piezas.filter((p) => p.etapa === et);
            const enBanda = visibles.filter((p) => p.etapa === et);
            if (enBanda.length === 0) return null;
            return (
              <section key={et} className="fpl-banda">
                <div className="fpl-banda-cab">
                  <span className="ko-etiqueta">{etapaTexto(et)}</span>
                  <ConteoEstados piezas={todas} />
                </div>
                {et === "materia" ? (
                  FAMILIAS.map((fa) => {
                    const fam = enBanda.filter((p) => p.familia === fa);
                    if (fam.length === 0) return null;
                    return (
                      <div key={fa} className="fpl-familia">
                        <div className="fpl-familia-cab small">{familiaTexto(fa)}</div>
                        <div className="fpl-teselas compactas">
                          {fam.map((p) => (
                            <Tesela key={p.tid} p={p} compacta {...props} elegido={elegido} nombre={nombre} precio={precios.m?.get(p.tid)} />
                          ))}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="fpl-teselas">
                    {enBanda.map((p) => (
                      <Tesela key={p.tid} p={p} {...props} elegido={elegido} nombre={nombre} precio={precios.m?.get(p.tid)} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {visibles.length === 0 && <p className="muted">{tr("Ninguna pieza con este filtro.")}</p>}
        </>
      )}
    </>
  );
}

function FranjaFallos({ fallos, nombrePj, texto }: { fallos: FalloStock[]; nombrePj: (id: number) => string; texto: string }) {
  if (fallos.length === 0) return null;
  return (
    <div className="ko-franja ojo">
      {texto} {fmtSp(fallos.length)} {fallos.length === 1 ? tr("personaje") : tr("personajes")} (
      {fallos.map((f) => nombrePj(f.personaje)).join(", ")}): {tr("el plan cuenta sin ellos.")}
    </div>
  );
}

function ConteoEstados({ piezas }: { piezas: Pieza[] }) {
  const n = (e: Pieza["estado"]) => piezas.filter((p) => p.estado === e).length;
  const partes: { k: string; t: string; c?: string }[] = [];
  if (n("cubierto")) partes.push({ k: "c", t: `${fmtSp(n("cubierto"))} ${n("cubierto") === 1 ? tr("cubierta") : tr("cubiertas")}`, c: "fpl-ok" });
  if (n("esperando")) partes.push({ k: "e", t: `${fmtSp(n("esperando"))} ${tr("esperando")}` });
  if (n("falta")) partes.push({ k: "f", t: `${fmtSp(n("falta"))} ${tr("por conseguir")}` });
  if (n("sin")) partes.push({ k: "s", t: `${fmtSp(n("sin"))} ${tr("sin decidir")}`, c: "ko-ojo" });
  return (
    <span className="fpl-conteo small">
      {partes.map((p, i) => (
        <span key={p.k} className={p.c}>
          {i > 0 && " · "}
          {p.t}
        </span>
      ))}
    </span>
  );
}

function TarjetaObjetivo({ o, activa, onClick, nombre }: { o: ObjetivoPlan; activa: boolean; onClick: () => void; nombre: (t: number) => string }) {
  const casco = o.piezas.find((p) => p.etapa === "casco" && p.tid === o.order.product_type_id);
  let plano: string;
  if (o.noRecipe) plano = tr("Sin plano en el catálogo: no se puede fabricar");
  else if (casco?.tuyo) plano = `${tr("Tu plano")} · ME ${casco.me} · TE ${casco.te}`;
  else plano = tr("No tienes el plano: estimado a ME 0");
  return (
    <button className={`fpl-objetivo${activa ? " activa" : ""}`} onClick={onClick}>
      <span className="fpl-objetivo-cosa">
        <img src={typeIcon(o.order.product_type_id, 64)} width={32} height={32} alt="" />
        <span className="ko-rejilla-nombre">
          {fmtSp(o.order.qty)} × {o.order.product_name || nombre(o.order.product_type_id)}
        </span>
      </span>
      <span className="ko-rejilla-nota">
        {o.order.client_name ? `${tr("Para")} ${o.order.client_name}` : tr("Sin cliente")} ·{" "}
        {o.order.due_date ? o.order.due_date : tr("sin fecha")}
      </span>
      <span className="ko-rejilla-nota">{plano}</span>
    </button>
  );
}

function Barra({ p }: { p: Pieza }) {
  const tot = Math.max(1, p.necesita);
  const w = (n: number) => `${Math.min(100, (Math.max(0, n) / tot) * 100)}%`;
  return (
    <div className="fpl-barra" title={`${tr("aquí")} ${fmtSp(p.aqui)} · ${tr("dentro de una nave")} ${fmtSp(p.nave)} · ${tr("en otra estación")} ${fmtSp(p.fuera)} · ${tr("en marcha")} ${fmtSp(p.enMarcha)} · ${tr("falta")} ${fmtSp(p.falta)}`}>
      <i className="fpl-seg aqui" style={{ width: w(p.aqui) }} />
      <i className="fpl-seg nave" style={{ width: w(p.nave) }} />
      <i className="fpl-seg fuera" style={{ width: w(p.fuera) }} />
      <i className="fpl-seg marcha" style={{ width: w(p.enMarcha) }} />
    </div>
  );
}

function Tesela(props: {
  p: Pieza;
  compacta?: boolean;
  elegido: ObjetivoPlan | null;
  nombre: (t: number) => string;
  precio: number | undefined;
  skillNames: Record<string, string>;
  bpByProduct: Map<number, string>;
  reactByProduct: Map<number, string>;
  owned: Map<number, OwnedBp>;
  onVia: (tid: number, via: string) => void;
  guardando: number | null;
}) {
  const { p, compacta, nombre } = props;
  const tienes = p.aqui + p.nave + p.fuera;
  const g = viaGlifo(p.via);
  const resumen: string[] = [];
  if (tienes > 0) resumen.push(`${fmtSp(tienes)} ${tr("tienes")}`);
  if (p.enMarcha > 0) resumen.push(`${fmtSp(p.enMarcha)} ${tr("en marcha")}`);
  if (p.falta > 0) resumen.push(`${tr("faltan")} ${fmtSp(p.falta)}`);
  const todo = p.falta === 0 && p.enMarcha === 0;
  const noCuenta: string[] = [];
  if (p.noCuenta.montado > 0) noCuenta.push(`${fmtSp(p.noCuenta.montado)} ${tr("montados en naves")}`);
  if (p.noCuenta.ensambladas > 0) noCuenta.push(`${fmtSp(p.noCuenta.ensambladas)} ${tr("ensambladas")}`);
  if (p.noCuenta.recuperacion > 0) noCuenta.push(`${fmtSp(p.noCuenta.recuperacion)} ${tr("en recuperación")}`);
  const siH: SiLaHicieras | undefined = props.elegido?.siLaHicieras.get(p.tid);
  const esReaccion = props.reactByProduct.has(p.tid) && !props.bpByProduct.has(p.tid);

  // El selector: solo las vías válidas, y «Por defecto» para quitar la guardada. El casco no lo
  // lleva: se fabrica siempre (R2). Una vía guardada que no es de las válidas (`traer`…) se enseña
  // igual, para que el selector diga lo que hay y no otra cosa.
  const validas = viasValidas(p.tid, props.bpByProduct, props.reactByProduct);
  const opciones = p.viaElegida && !validas.includes(p.via) ? [...validas, p.via] : validas;
  const defecto = viaPorDefecto(p.tid, props.bpByProduct, props.reactByProduct, props.owned);

  return (
    <div className={`fpl-tesela${compacta ? " compacta" : ""}`}>
      <div className="fpl-tesela-cosa">
        <img src={typeIcon(p.tid, 64)} width={compacta ? 28 : 40} height={compacta ? 28 : 40} alt="" />
        <div>
          <div className="ko-rejilla-nombre">{nombre(p.tid)}</div>
          <div className="ko-rejilla-nota">
            {tr("Necesitas")} {fmtSp(p.necesita)}
          </div>
        </div>
      </div>
      <div className="fpl-tesela-via small">
        {g != null && <Glifo t={g} />}
        {p.etapa === "casco" ? (
          <span>{viaTexto(p.via)}</span>
        ) : (
          <select
            className={p.via === SIN ? "ko-ojo" : undefined}
            value={p.viaElegida ? p.via : ""}
            disabled={props.guardando === p.tid}
            onChange={(e) => props.onVia(p.tid, e.target.value)}
          >
            <option value="">
              {tr("Por defecto")}: {viaTexto(defecto)}
            </option>
            {opciones.map((v) => (
              <option key={v} value={v}>
                {viaTexto(v)}
              </option>
            ))}
          </select>
        )}
      </div>
      <Barra p={p} />
      <div className={`fpl-tesela-resumen small${todo ? " fpl-ok" : ""}`}>{todo ? tr("Lo tienes todo") : resumen.join(" · ")}</div>
      {p.runs > 0 &&
        (p.trabajoSeg != null ? (
          <div className="ko-rejilla-nota">
            {fmtSp(p.runs)} runs · {duracion(p.trabajoSeg)}
          </div>
        ) : (
          <div className="ko-rejilla-nota">
            {tr("Nadie puede lanzarlo")}
            {p.pideSkills && p.pideSkills.length > 0 &&
              `: ${tr("pide")} ${p.pideSkills.map(([s, l]) => `${props.skillNames[String(s)] ?? `#${s}`} ${l}`).join(" · ")}`}
          </div>
        ))}
      {p.via === "comprar" && p.falta > 0 && props.precio != null && (
        <div className="ko-rejilla-nota">
          {fmtIsk(props.precio * p.falta)} ISK {tr("a venta en Jita")}
        </div>
      )}
      {p.fuera > 0 && (
        <div className="ko-rejilla-nota">
          {fmtSp(p.fuera)} {tr("en otra estación: tráelos")}
        </div>
      )}
      {p.nave > 0 && (
        <div className="ko-rejilla-nota">
          {fmtSp(p.nave)} {tr("dentro de una nave: sácalos")}
        </div>
      )}
      {noCuenta.length > 0 && (
        <div className="ko-rejilla-nota">
          {noCuenta.join(" · ")}: {tr("no cuentan")}
        </div>
      )}
      {p.estado === "sin" && (
        <div className="ko-rejilla-nota ko-ojo">
          {esReaccion ? tr("Sin fórmula tuya: elige de dónde sale") : tr("Sin plano tuyo: elige de dónde sale")}
        </div>
      )}
      {p.estado === "sin" && siH && (
        <div className="ko-rejilla-nota">
          {siH.como === "reaccionar" ? tr("Con fórmula te llega para") : tr("Con plano te llega para")} {fmtSp(siH.runsConLoQueTienes)} {tr("de")}{" "}
          {fmtSp(siH.runs)} runs
        </div>
      )}
      {p.estimado && <div className="ko-rejilla-nota">{tr("Estimado a ME 0")}</div>}
      {p.shortRuns && (
        <div className="ko-rejilla-nota">
          {tr("Tus copias dan")} {fmtSp(p.shortRuns.have)} {tr("de")} {fmtSp(p.shortRuns.need)} runs
        </div>
      )}
      {p.sinReactor && <div className="ko-rejilla-nota">{tr("Sin reactor elegido: sin sus bonos")}</div>}
      {p.ciclo && <div className="ko-rejilla-nota">{tr("Se pide a sí misma más abajo: esa parte cuenta como que falta")}</div>}
    </div>
  );
}
