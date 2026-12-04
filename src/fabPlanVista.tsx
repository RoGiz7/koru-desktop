// Fabricación · Plan (tablero A del boceto): pinta lo que sale de `fabPlan` (src/fabPlan.ts). No
// cuenta nada que no sea sumar lo que ya está en las piezas. De arriba abajo: hangares que no se
// leyeron · cifras · objetivos (con los pedidos: nuevo, editar, prioridad, estado, cerrados —
// fase 4a) · instalaciones · filtros · bandas por etapa con sus teselas.
//
// ⚠️ Color: todo neutro. Verde SOLO para «cubierto»; ámbar SOLO para «sin decidir» y para lo que no
//   se pudo leer. La barra de cada pieza distingue sus cuatro trozos por CLARIDAD, no por color: un
//   color por trozo habría competido con el juicio (docs/ESTILO.md, regla 1).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr } from "./i18n";
import { fmtIsk, fmtSp, typeIcon } from "./format";
import { Kpi } from "./charts";
import { Glifo } from "./pedidosObtencion";
import { juntarObjetivos } from "./fabPlan.ts";
import type { FabPlanResult, ObjetivoPlan, Pieza, SiLaHicieras } from "./fabPlan.ts";
import { compraDelPlan, moverDelPlan, textoCompra } from "./fabListas.ts";
import { BotonCopiar, Barra, FranjaHangares, skillsTexto, Instalaciones, SelectorVista, type VistaFab, ConteoEstados, ETAPAS, FAMILIAS, SelectorVia, dias, duracion, etapaTexto, familiaTexto, planoTexto, runsTexto, viaGlifo, viaTexto } from "./fabPlanComun";
import type { Bonos, Facility, IndustryRigs } from "./fabCuenta.ts";
import type { OwnedBp } from "./pedidosPlan";
import type { FabStockFila } from "./fabStock.ts";
import type { CharSkills, FalloStock } from "./fabricacion";
import { FabPiezaAbierta, type ContextoReceta } from "./fabPiezaAbierta";
import { FabPlanTablas } from "./fabPlanTablas";
import type { FechaObjetivo } from "./fabCalendario.ts";
import { FechaObjetivoTexto } from "./fabCalendarioVista";
import type { Tab } from "./constants";
import type { OrderStatus, ProductionOrder } from "./pedidosPlan";
import { FormPedido } from "./pedidoForm";
import { ESTADOS, PEDIDO_VACIO, estadoPropuesto, pedidosCerrados, tarjetasObjetivos } from "./fabPedidos.ts";

/** Lo que la sección le da al Plan para escribir pedidos (fase 4a). Guardar devuelve el id, o null
 *  si falló: el fallo ya lo enseña la sección en su franja, y el formulario se queda abierto. */
export type PedidosApi = {
  orders: ProductionOrder[];
  /** ¿Se ha leído la lista? Sin leer, «No hay pedidos activos» sería mentira. */
  leidos: "si" | "cargando" | "error";
  productos: { tid: number; n: string }[];
  guardar: (o: ProductionOrder) => Promise<number | null>;
  borrar: (o: ProductionOrder) => Promise<boolean>;
  ocupado: boolean;
};

/** Para sacar solo los TIPOS de la compra (la clave de los precios), sin volúmenes. */
const SIN_VOL: ReadonlyMap<number, number> = new Map();

type Filtro = "todo" | "conseguir" | "sin" | "marcha" | "cubierto";

/** El contenedor que de verdad se desplaza (la app no desplaza `window`, sino su panel). */
function contenedorScroll(el: HTMLElement | null): HTMLElement {
  for (let e = el?.parentElement ?? null; e; e = e.parentElement) {
    const o = getComputedStyle(e).overflowY;
    if ((o === "auto" || o === "scroll") && e.scrollHeight > e.clientHeight) return e;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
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
  onDonde: (nombre: string) => void;
  onError: (que: string) => (e: unknown) => void;
  vols: Map<number, number>;
  ctx: ContextoReceta | null;
  ir: IndustryRigs | null;
  bonosFor: ((cat: number | null, grp: number | null) => Bonos) | null;
  chars: CharSkills[];
  /** Visual / Tablas: lo guarda la sección, común a las tres pestañas (ver fabricacion.tsx). */
  vista: VistaFab;
  setVista: (v: VistaFab) => void;
  /** La fecha de cada objetivo (`calendarioDelPlan`), en el orden del plan. null = aún no. */
  fechas: FechaObjetivo[] | null;
  /** Abrir esta pieza de este objetivo (desde Posible). `n` cambia en cada petición. */
  abrirPieza: { tid: number; orderId: number | null; n: number } | null;
  pedidos: PedidosApi;
}) {
  const { plan, stock, names, onIr, pedidos } = props;
  const nombre = (t: number) => names.get(t) ?? `#${t}`;
  // null = el primero (se abre con él). «Todos juntos» solo existe con dos objetivos o más.
  const [sel, setSel] = useState<number | "todos" | null>(null);
  const [filtro, setFiltro] = useState<Filtro>("todo");
  // El formulario de pedido, en la página debajo de los objetivos. `nForm` lo monta de nuevo en cada
  // apertura: su estado se lee de `inicial` solo al montarse.
  const [form, setForm] = useState<ProductionOrder | null>(null);
  const [nForm, setNForm] = useState(0);
  const abrirForm = (o: ProductionOrder) => {
    setForm(o);
    setNForm((x) => x + 1);
  };
  const guardarForm = async (o: ProductionOrder) => {
    const id = await pedidos.guardar(o);
    if (id == null) return; // se queda abierto, con lo escrito; el fallo lo dice la sección
    setForm(null);
    // Un pedido NUEVO queda elegido como objetivo (si es activo, que lo es al nacer).
    if (o.id == null) {
      setSel(id);
      setAbierta(null);
    }
  };
  const borrarForm = async () => {
    if (form && (await pedidos.borrar(form))) setForm(null);
  };
  const cambiar = (o: ProductionOrder) => void pedidos.guardar(o);

  const objetivos = plan?.objetivos ?? [];
  // Si el pedido elegido desaparece (se entregó, se borró), se vuelve al primero.
  const elegido: ObjetivoPlan | null =
    sel === "todos" && objetivos.length >= 2 ? null : objetivos.find((o) => o.order.id === sel) ?? objetivos[0] ?? null;
  const piezas: Pieza[] = useMemo(
    () => (elegido ? elegido.piezas : juntarObjetivos(objetivos)),
    [elegido, objetivos],
  );
  const { vista, setVista } = props;
  // La pieza abierta sustituye a las bandas (o a las tablas). Al volver, el plan queda como estaba:
  // mismo filtro y misma vista (son estado de aquí, no se tocan) y la misma altura de página.
  const [abierta, setAbierta] = useState<number | null>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const alturaPlan = useRef<number | null>(null);
  const abrir = (tid: number) => {
    // Solo se abre lo que es una pieza del plan: un material de «lo que pediría» no lo es todavía.
    if (!piezas.some((x) => x.tid === tid)) return;
    // Solo se guarda la altura al SALIR del plan: saltar de pieza en pieza no la pisa.
    if (abierta == null) alturaPlan.current = contenedorScroll(raiz.current).scrollTop;
    setAbierta(tid);
  };
  const volver = () => setAbierta(null);
  useLayoutEffect(() => {
    const c = contenedorScroll(raiz.current);
    if (abierta != null) {
      // Al abrir (o saltar a otra pieza), la miga arriba del todo de lo que se ve.
      raiz.current?.querySelector(".fpl-pieza")?.scrollIntoView({ block: "start" });
    } else if (alturaPlan.current != null) {
      c.scrollTop = alturaPlan.current;
      alturaPlan.current = null;
    }
  }, [abierta]);
  // Si la pieza abierta deja de estar en el plan (otra vía en un padre la quita), se vuelve al plan.
  useEffect(() => {
    if (abierta != null && !piezas.some((x) => x.tid === abierta)) setAbierta(null);
  }, [abierta, piezas]);
  useEffect(() => {
    if (abierta == null) return;
    const k = (e: KeyboardEvent) => {
      // Escape dentro de un <select> abierto lo cierra el navegador; aquí solo si nadie lo usó.
      if (e.key === "Escape" && !e.defaultPrevented) setAbierta(null);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [abierta]);
  // Desde Posible: elegir su objetivo y abrir la pieza. Sin altura que volver a poner: no se viene
  // de una altura de este plan.
  useEffect(() => {
    const a = props.abrirPieza;
    if (!a) return;
    if (a.orderId != null) setSel(a.orderId);
    alturaPlan.current = null;
    setAbierta(a.tid);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.abrirPieza?.n]);
  // «Ver lista» desde el resumen: es lo mismo que pulsar «Tablas» en el conmutador (la vista
  // guardada cambia), cierra la pieza abierta si la hay, y lleva la vista Y EL FOCO a esa tabla, para
  // que con teclado se llegue igual. Va DESPUÉS del efecto que repone la altura al cerrar la pieza:
  // los dos corren en el mismo pintado y este tiene que ganar.
  const [irA, setIrA] = useState<"compra" | "mover" | null>(null);
  const verLista = (cual: "compra" | "mover") => {
    setAbierta(null);
    setVista("tablas");
    setIrA(cual);
  };
  useLayoutEffect(() => {
    if (irA == null) return;
    const el = raiz.current?.querySelector<HTMLElement>(`#fpl-lista-${irA}`);
    if (el) {
      el.scrollIntoView({ block: "start" });
      el.focus({ preventScroll: true });
    }
    setIrA(null);
  }, [irA, vista, abierta]);

  // Precios de Jita de lo que se COMPRA, de todos los objetivos a la vez: cambiar de objetivo no
  // vuelve a preguntar. Un tipo sin precio NO cuenta 0: se dice cuántos van sin precio.
  const compra = useMemo(() => {
    const s = new Set<number>();
    // El filtro de qué se compra es UNO, el de fabListas (sin precios: aquí solo hacen falta los tipos).
    for (const o of objetivos) for (const f of compraDelPlan(o.piezas, null, SIN_VOL).filas) s.add(f.tid);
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

  const franjaHangares = <FranjaHangares stock={stock} nombrePj={props.nombrePj} />;

  // ---- Objetivos: de la LISTA DE PEDIDOS, no del plan (fase 4a, retoque del 04-12). Sin plan (aún
  // no está, o no se pudo calcular) salen igual, sin barra ni fecha, y se pueden editar, cambiar de
  // prioridad o de estado y borrar: si un pedido rompe el plan, es aquí donde se arregla.
  const tarjetas = tarjetasObjetivos(pedidos.orders, plan ? objetivos : null);
  const bloqueObjetivos = (
    <>
      <div className="fpl-cab">
        <span className="ko-etiqueta">{tr("Objetivos")}</span>
        <button className="linklike small" onClick={() => abrirForm({ ...PEDIDO_VACIO })} disabled={pedidos.productos.length === 0}>
          {tr("Nuevo pedido")}
        </button>
      </div>
      {pedidos.leidos === "cargando" ? (
        <p className="muted">{tr("Cargando…")}</p>
      ) : pedidos.leidos === "error" ? (
        <p className="muted">{tr("No se pudieron leer los pedidos: el motivo está arriba.")}</p>
      ) : tarjetas.length === 0 ? (
        <p className="muted">{tr("No hay pedidos activos. Pulsa «Nuevo pedido» para apuntar el primero.")}</p>
      ) : (
        <div className="fpl-objetivos">
          {plan && objetivos.length >= 2 && (
            <button className={`fpl-objetivo${!elegido ? " activa" : ""}`} onClick={() => {
                setSel("todos");
                setAbierta(null);
              }}>
              <span className="ko-rejilla-nombre">{tr("Todos juntos")}</span>
              <span className="ko-rejilla-nota">
                {fmtSp(objetivos.length)} {tr("objetivos")}
              </span>
            </button>
          )}
          {tarjetas.map(({ order: ord, objetivo: o, indice }) => (
            <TarjetaObjetivo key={ord.id ?? ord.product_type_id} ord={ord} o={o} activa={o != null && elegido === o} onClick={() => {
                if (ord.id != null) setSel(ord.id);
                setAbierta(null);
              }} nombre={nombre} owned={props.owned} fecha={indice >= 0 ? props.fechas?.[indice] : undefined} onAbrirPieza={(tid) => {
                // Con su objetivo elegido: con otro, la pieza podría no estar en el plan que se ve.
                // No pasa por `abrir`: ese mira las piezas del objetivo que se ve AHORA.
                if (ord.id != null) setSel(ord.id);
                if (abierta == null) alturaPlan.current = contenedorScroll(raiz.current).scrollTop;
                setAbierta(tid);
              }} onEditar={() => abrirForm({ ...ord })} onCambiar={cambiar} ocupado={pedidos.ocupado} />
          ))}
        </div>
      )}
      {form && (
        <FormPedido
          key={nForm}
          inicial={form}
          productos={pedidos.productos}
          onCancel={() => setForm(null)}
          onSave={guardarForm}
          onBorrar={form.id != null ? borrarForm : undefined}
          ocupado={pedidos.ocupado}
        />
      )}
      <PedidosCerrados orders={pedidos.orders} nombre={nombre} onEditar={(o) => abrirForm({ ...o })} onCambiar={cambiar} ocupado={pedidos.ocupado} />
    </>
  );

  if (!plan) {
    return (
      <div ref={raiz}>
        {franjaHangares}
        {props.cargando && <p className="muted">{tr("Cargando el plan…")}</p>}
        {bloqueObjetivos}
      </div>
    );
  }

  // ---- Cifras ----
  const cubiertas = piezas.filter((p) => p.estado === "cubierto").length;
  const porLanzar = piezas.filter((p) => p.runs > 0).length;
  const enMarchaN = piezas.reduce((s, p) => s + p.partesEnMarcha.length, 0);
  // Las dos listas para actuar, de la MISMA cuenta que las tablas de abajo (src/fabListas.ts).
  const preciosListos = precios.m != null && precios.clave === compra;
  const lc = compraDelPlan(piezas, preciosListos ? precios.m : null, props.vols);
  const lm = moverDelPlan(piezas, props.vols);
  const aComprar = lc.filas;
  const sinDecidir = piezas.filter((p) => p.estado === "sin").length;
  // «Trabajo por lanzar»: lo que duran los trabajos por lanzar, sumados, en tiempo de RANURA. No es
  // «listo, como mínimo» (R10): con una reacción de 514 runs en una sola ranura aquello daba 121
  // días, y nadie lo hace así. R10 se sigue calculando y probando; se pinta con el calendario.
  let segFab = 0;
  let segReac = 0;
  let sinLanzar = 0;
  for (const p of piezas) {
    if (p.runs <= 0) continue;
    if (p.trabajoSeg == null) sinLanzar++;
    else if (p.via === "reaccionar") segReac += p.trabajoSeg;
    else segFab += p.trabajoSeg;
  }

  const cuenta = (f: Filtro) => piezas.filter((p) => pasaFiltro(p, f)).length;
  const visibles = piezas.filter((p) => pasaFiltro(p, filtro));

  const piezaAbierta = abierta != null ? piezas.find((p) => p.tid === abierta) ?? null : null;
  // «Si la hicieras» va por objetivo. Con «Todos juntos», el de la pieza si sale en un solo objetivo;
  // si sale en varios no se suma (el «libre» lo comparten) y se dice.
  const siDe = (tid: number): { siH: SiLaHicieras | null; nota: string | null } => {
    if (elegido) return { siH: elegido.siLaHicieras.get(tid) ?? null, nota: null };
    const con = objetivos.filter((o) => o.piezas.some((x) => x.tid === tid));
    if (con.length === 1) return { siH: con[0].siLaHicieras.get(tid) ?? null, nota: null };
    const alguno = con.some((o) => o.siLaHicieras.has(tid));
    return { siH: null, nota: alguno ? tr("Con «Todos juntos» y esta pieza en varios objetivos, la cuenta de las otras vías va por objetivo: elige uno.") : null };
  };

  return (
    <div ref={raiz}>
      <SelectorVista vista={vista} setVista={setVista} />
      {franjaHangares}
      {!props.instalacionesConocidas && objetivos.length > 0 && (
        <p className="muted small">
          {tr("Ninguna ficha elegida tiene estructura conocida: todo tu stock cuenta como «aquí» y no se distingue lo que hay que traer.")}
        </p>
      )}

      <div className="kpis fpl-cifras">
        <Kpi label={tr("Objetivos")} value={fmtSp(objetivos.length)} />
        <Kpi label={tr("Piezas")} value={fmtSp(piezas.length)} pie={`${fmtSp(cubiertas)} ${cubiertas === 1 ? tr("cubierta") : tr("cubiertas")}`} />
        <Kpi label={tr("Trabajos por lanzar")} value={fmtSp(porLanzar)} pie={`${fmtSp(enMarchaN)} ${tr("en marcha")}`} />
        <Kpi
          label={tr("A comprar")}
          value={aComprar.length === 0 ? "0" : precios.error ? "—" : preciosListos ? fmtIsk(lc.total) : "…"}
          tone={precios.error && aComprar.length > 0 ? "ojo" : undefined}
          pie={
            <>
              {fmtSp(aComprar.length)} {aComprar.length === 1 ? tr("tipo") : tr("tipos")}
              {aComprar.length > 0 && (
                <>
                  {" · "}
                  {fmtSp(Math.ceil(lc.m3))} m³{lc.sinVol > 0 && ` (${tr("sin contar")} ${fmtSp(lc.sinVol)})`}
                </>
              )}
              {" · "}
              {tr("a venta en Jita")}
              {preciosListos && lc.sinPrecio > 0 && ` · ${fmtSp(lc.sinPrecio)} ${tr("sin precio")}`}
              {sinDecidir > 0 && (
                <>
                  <br />
                  {tr("sin contar")} {fmtSp(sinDecidir)} {tr("sin decidir")}
                </>
              )}
              {aComprar.length > 0 && (
                <span className="fpl-acciones">
                  <BotonCopiar texto={textoCompra(lc, nombre)} onError={props.onError} className="linklike small" />
                  <button className="linklike small" onClick={() => verLista("compra")}>
                    {tr("Ver lista")}
                  </button>
                </span>
              )}
            </>
          }
        />
        {/* Neutra, sin tono: mover no es un problema, es trabajo. */}
        <Kpi
          label={tr("Hay que mover")}
          value={lm.filas.length === 0 ? "0" : `${fmtSp(Math.ceil(lm.m3))} m³`}
          pie={
            lm.filas.length === 0 ? (
              tr("todo lo que cuenta el plan está aquí")
            ) : (
              <>
                {fmtSp(lm.filas.length)} {lm.filas.length === 1 ? tr("tipo") : tr("tipos")} · {tr("de otra estación o de dentro de una nave")}
                {lm.sinVol > 0 && ` · ${tr("sin contar")} ${fmtSp(lm.sinVol)} ${tr("sin volumen")}`}
                <span className="fpl-acciones">
                  <button className="linklike small" onClick={() => verLista("mover")}>
                    {tr("Ver lista")}
                  </button>
                </span>
              </>
            )
          }
        />
        <Kpi label={tr("Sin decidir")} value={fmtSp(sinDecidir)} tone={sinDecidir > 0 ? "ojo" : undefined} />
        <Kpi
          label={tr("Trabajo por lanzar")}
          value={dias(segFab + segReac)}
          pie={
            <>
              {dias(segFab)} {tr("de fabricación")} · {dias(segReac)} {tr("de reacción")}, {tr("en tiempo de ranura")}
              {sinLanzar > 0 && (
                <>
                  <br />
                  {tr("sin contar")} {fmtSp(sinLanzar)} {tr("que nadie puede lanzar")}
                </>
              )}
            </>
          }
        />
      </div>

      {/* ---- Objetivos ---- */}
      {bloqueObjetivos}

      {/* ---- Instalaciones ---- */}
      <Instalaciones
        fabricas={props.fabricas}
        reactores={props.reactores}
        fab={props.fab}
        reactor={props.reactor}
        onFab={props.onFab}
        onReactor={props.onReactor}
        sinReactor={piezas.some((p) => p.sinReactor)}
      />

      {piezaAbierta && props.ctx && (
        <FabPiezaAbierta
          p={piezaAbierta}
          objetivoTexto={elegido ? `${elegido.order.product_name || nombre(elegido.order.product_type_id)} × ${fmtSp(elegido.order.qty)}` : tr("Todos juntos")}
          siH={siDe(piezaAbierta.tid).siH}
          siLaHicierasNota={siDe(piezaAbierta.tid).nota}
          piezas={piezas}
          nombre={nombre}
          vols={props.vols}
          precios={precios.clave === compra ? precios.m : null}
          skillNames={props.skillNames}
          ctx={props.ctx}
          chars={props.chars}
          fab={props.fab}
          reactor={props.reactor}
          ir={props.ir}
          bonosFor={props.bonosFor}
          onVia={props.onVia}
          guardando={props.guardando}
          onAbrir={abrir}
          onVolver={volver}
          onIr={onIr}
          onDonde={props.onDonde}
          onError={props.onError}
        />
      )}
      {!piezaAbierta && objetivos.length > 0 && (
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

          {vista === "tablas" && (
            <FabPlanTablas
              piezas={piezas}
              visibles={visibles}
              nombre={nombre}
              vols={props.vols}
              precios={preciosListos ? precios.m : null}
              preciosError={precios.error}
              bpByProduct={props.bpByProduct}
              reactByProduct={props.reactByProduct}
              owned={props.owned}
              onVia={props.onVia}
              guardando={props.guardando}
              onAbrir={abrir}
              onDonde={props.onDonde}
              onError={props.onError}
            />
          )}
          {/* ---- Bandas por etapa ---- */}
          {vista === "visual" && ETAPAS.map((et) => {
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
                            <Tesela key={p.tid} p={p} compacta {...props} elegido={elegido} nombre={nombre} precio={precios.m?.get(p.tid)} onAbrir={abrir} />
                          ))}
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="fpl-teselas">
                    {enBanda.map((p) => (
                      <Tesela key={p.tid} p={p} {...props} elegido={elegido} nombre={nombre} precio={precios.m?.get(p.tid)} onAbrir={abrir} />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
          {vista === "visual" && visibles.length === 0 && <p className="muted">{tr("Ninguna pieza con este filtro.")}</p>}
        </>
      )}
    </div>
  );
}

/** El selector de los cinco estados. Al cambiarlo se guarda (como en Plan de producción). */
function SelectorEstado({ o, onCambiar, ocupado }: { o: ProductionOrder; onCambiar: (o: ProductionOrder) => void; ocupado: boolean }) {
  return (
    <select
      className="small"
      value={o.status}
      disabled={ocupado}
      aria-label={tr("Estado")}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => onCambiar({ ...o, status: e.target.value as OrderStatus })}
    >
      {ESTADOS.map((s) => (
        <option key={s.k} value={s.k}>
          {tr(s.label)}
        </option>
      ))}
    </select>
  );
}

/** «Pedidos cerrados (N)»: listos, entregados y cancelados, plegados debajo de los objetivos. Desde
 *  aquí se reabre uno (con el selector de estado) o se edita. */
function PedidosCerrados({
  orders,
  nombre,
  onEditar,
  onCambiar,
  ocupado,
}: {
  orders: ProductionOrder[];
  nombre: (t: number) => string;
  onEditar: (o: ProductionOrder) => void;
  onCambiar: (o: ProductionOrder) => void;
  ocupado: boolean;
}) {
  const cerrados = pedidosCerrados(orders);
  if (cerrados.length === 0) return null;
  return (
    <details className="fpl-cerrados">
      <summary className="small">
        {tr("Pedidos cerrados")} ({fmtSp(cerrados.length)})
      </summary>
      <div className="ko-rejilla-tabla">
        <table className="km-table">
          <thead>
            <tr>
              <th>{tr("Producto")}</th>
              <th className="num">{tr("Cantidad")}</th>
              <th>{tr("Cliente")}</th>
              <th>{tr("Estado")}</th>
              <th>{tr("Fecha de entrega")}</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {cerrados.map((o) => (
              <tr key={o.id ?? 0}>
                <td>
                  <span className="ko-rejilla-cosa">
                    <img src={typeIcon(o.product_type_id, 32)} alt="" width={20} height={20} />
                    {o.product_name || nombre(o.product_type_id)}
                  </span>
                </td>
                <td className="num">{fmtSp(o.qty)}</td>
                <td className="small">{o.client_name || tr("Pedido propio")}</td>
                <td className="small">
                  <SelectorEstado o={o} onCambiar={onCambiar} ocupado={ocupado} />
                </td>
                <td className="small">{o.due_date ?? tr("sin fecha")}</td>
                <td>
                  <button className="linklike small" onClick={() => onEditar(o)}>
                    {tr("Editar")}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

function TarjetaObjetivo({
  ord,
  o,
  activa,
  onClick,
  nombre,
  owned,
  fecha,
  onAbrirPieza,
  onEditar,
  onCambiar,
  ocupado,
}: {
  ord: ProductionOrder;
  /** Su objetivo en el plan; null = sin plan (aún no, o no se pudo calcular): sin barra ni fecha. */
  o: ObjetivoPlan | null;
  activa: boolean;
  onClick: () => void;
  nombre: (t: number) => string;
  owned: Map<number, OwnedBp>;
  fecha: FechaObjetivo | undefined;
  onAbrirPieza: (tid: number) => void;
  onEditar: () => void;
  onCambiar: (o: ProductionOrder) => void;
  ocupado: boolean;
}) {
  const propuesto = o ? estadoPropuesto(o) : null;
  // Las acciones van DENTRO de la tarjeta, que también es pulsable (elige el objetivo): cada una
  // corta su clic para no elegir de paso.
  const accion = (f: () => void) => (e: MouseEvent) => {
    e.stopPropagation();
    f();
  };
  const casco = o?.piezas.find((p) => p.etapa === "casco" && p.tid === ord.product_type_id);
  const plano = !o
    ? null
    : o.noRecipe
      ? tr("Sin plano en el catálogo: no se puede fabricar")
      : planoTexto(casco?.receta != null ? owned.get(casco.receta) : undefined);
  return (
    // ⚠️ Un div con rol de botón y no un <button>: dentro va el nombre de la pieza sin fecha, que es
    // otro botón, y un botón no puede ir dentro de otro.
    <div
      role="button"
      tabIndex={0}
      className={`fpl-objetivo${activa ? " activa" : ""}`}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick();
        }
      }}
    >
      <span className="fpl-objetivo-cosa">
        <img src={typeIcon(ord.product_type_id, 64)} width={32} height={32} alt="" />
        <span className="ko-rejilla-nombre">
          {fmtSp(ord.qty)} × {ord.product_name || nombre(ord.product_type_id)}
        </span>
      </span>
      <span className="ko-rejilla-nota">
        {ord.client_name ? `${tr("Para")} ${ord.client_name}` : tr("Pedido propio")} ·{" "}
        {ord.due_date ? ord.due_date : tr("sin fecha")}
      </span>
      {plano != null && <span className="ko-rejilla-nota">{plano}</span>}
      {o && <FechaObjetivoTexto o={o} f={fecha} nombre={nombre} onAbrirPieza={onAbrirPieza} />}
      {ord.priority !== 0 && (
        <span className="ko-rejilla-nota">
          {tr("Prioridad manual")}: {ord.priority > 0 ? `+${ord.priority}` : ord.priority}
        </span>
      )}
      {ord.note && <span className="ko-rejilla-nota">{ord.note}</span>}
      <span className="fpl-objetivo-acciones small">
        <button className="linklike" onClick={accion(onEditar)}>
          {tr("Editar")}
        </button>
        <button className="linklike" disabled={ocupado} title={tr("Subir prioridad")} aria-label={tr("Subir prioridad")} onClick={accion(() => onCambiar({ ...ord, priority: ord.priority + 1 }))}>
          ▲
        </button>
        <button className="linklike" disabled={ocupado} title={tr("Bajar prioridad")} aria-label={tr("Bajar prioridad")} onClick={accion(() => onCambiar({ ...ord, priority: ord.priority - 1 }))}>
          ▼
        </button>
        {/* Koru PROPONE el cambio con lo que ve; el clic es tuyo (un producto en tu hangar puede ser
            tuyo y no del cliente). La regla, en `estadoPropuesto` (src/fabPedidos.ts). */}
        {propuesto === "enCurso" && (
          <button className="linklike" disabled={ocupado} onClick={accion(() => onCambiar({ ...ord, status: "in_progress" }))}>
            {tr("Marcar en curso")}
          </button>
        )}
        {propuesto === "listo" && (
          <button className="linklike" disabled={ocupado} onClick={accion(() => onCambiar({ ...ord, status: "ready" }))}>
            {tr("Marcar listo")}
          </button>
        )}
        <SelectorEstado o={ord} onCambiar={onCambiar} ocupado={ocupado} />
      </span>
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
  onAbrir: (tid: number) => void;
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
  if (p.noCuenta.montado > 0) noCuenta.push(`${fmtSp(p.noCuenta.montado)} ${tr("en uso en naves")}`);
  if (p.noCuenta.ensambladas > 0) noCuenta.push(`${fmtSp(p.noCuenta.ensambladas)} ${tr("ensambladas")}`);
  if (p.noCuenta.recuperacion > 0) noCuenta.push(`${fmtSp(p.noCuenta.recuperacion)} ${tr("en recuperación")}`);
  const siH: SiLaHicieras | undefined = props.elegido?.siLaHicieras.get(p.tid);
  const esReaccion = props.reactByProduct.has(p.tid) && !props.bpByProduct.has(p.tid);

  return (
    // La tesela es un botón de verdad: se llega con el tabulador y se abre con Intro (o Espacio). No
    // es un <button> porque lleva dentro el selector de vía, y un control dentro de un botón no vale.
    <div
      className={`fpl-tesela${compacta ? " compacta" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={nombre(p.tid)}
      onClick={() => props.onAbrir(p.tid)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          props.onAbrir(p.tid);
        }
      }}
    >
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
          <SelectorVia p={p} bpByProduct={props.bpByProduct} reactByProduct={props.reactByProduct} owned={props.owned} onVia={props.onVia} guardando={props.guardando} />
        )}
      </div>
      <Barra p={p} />
      <div className={`fpl-tesela-resumen small${todo ? " fpl-ok" : ""}`}>{todo ? tr("Lo tienes todo") : resumen.join(" · ")}</div>
      {p.runs > 0 &&
        (p.trabajoSeg != null ? (
          <div className="ko-rejilla-nota">
            {runsTexto(p.runs)} · {duracion(p.trabajoSeg)}
          </div>
        ) : (
          <div className="ko-rejilla-nota">
            {tr("Nadie puede lanzarlo")}
            {p.pideSkills && p.pideSkills.length > 0 &&
              `: ${tr("pide")} ${skillsTexto(p.pideSkills, props.skillNames)}`}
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
          {runsTexto(siH.runs)}
        </div>
      )}
      {p.estimado && <div className="ko-rejilla-nota">{tr("Estimado a ME 0")}</div>}
      {p.shortRuns && (
        <div className="ko-rejilla-nota">
          {tr("Tus copias dan")} {fmtSp(p.shortRuns.have)} {tr("de")} {runsTexto(p.shortRuns.need)}
        </div>
      )}
      {p.ciclo && <div className="ko-rejilla-nota">{tr("Se pide a sí misma más abajo: esa parte cuenta como que falta")}</div>}
    </div>
  );
}
