// Fabricación · Plan: lo que comparten la vista Visual, la vista Tablas y la pieza abierta. Nombres
// (con `tr` de LITERALES: audit_i18n no ve `tr(variable)`), formatos de tiempo, la barra, el recuento
// por estado y el selector de vía. Aquí no se cuenta nada.
import { useState } from "react";
import { getLang, tr } from "./i18n";
import { fmtIsk, fmtSp } from "./format";
import { Glifo, TID } from "./pedidosObtencion";
import type { Facility } from "./fabCuenta.ts";
import type { FabStockFila } from "./fabStock.ts";
import type { FalloStock } from "./fabricacion";
import { viaPorDefecto, viasValidas, SIN } from "./fabPlan.ts";
import type { Etapa, Familia, Pieza, Via } from "./fabPlan.ts";
import type { OwnedBp } from "./pedidosPlan";

/** El nombre de una vía, con `tr` de LITERALES (audit_i18n no ve `tr(variable)`). Una vía guardada
 *  que no es de las conocidas (`traer`…) sale tal cual: se respeta, no se inventa un nombre. */
export function viaTexto(v: Via): string {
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
export function viaGlifo(v: Via): number | null {
  if (v === "fabricar") return TID.fabricar;
  if (v === "reaccionar") return TID.reaccionar;
  if (v === "comprar") return TID.comprar;
  if (v === "minar") return TID.minar;
  if (v === "pi") return TID.pi;
  return null;
}
export function etapaTexto(e: Etapa): string {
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
export function familiaTexto(f: Familia): string {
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
export const ETAPAS: Etapa[] = ["casco", "componente", "intermedia", "reaccion", "materia"];
export const FAMILIAS: Familia[] = ["minerales", "luna", "hielo", "gas", "planetologia", "otros"];

/** Segundos → «45 min», «20 h», «3 d 4 h». Con 0, «ya». */
export function duracion(seg: number): string {
  if (seg <= 0) return tr("ya");
  const min = Math.round(seg / 60);
  if (min < 60) return `${Math.max(1, min)} min`;
  const h = Math.round(seg / 3600);
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** El precio POR UNIDAD. Por debajo de 1.000 ISK, con dos decimales: con `fmtIsk` el Pyerite salía
 *  «15» y el total no era cantidad × 15 (en minerales, un 3 % de redondeo). De 1.000 para arriba,
 *  como `fmtIsk`. `fmtIsk` no se toca: es de todo Koru. Lo usan la lista de la compra y la tarjeta
 *  Comprar de la pieza abierta: el mismo número en los dos sitios. */
export function precioUnidad(n: number): string {
  return Math.abs(n) < 1000 ? n.toFixed(2) : fmtIsk(n);
}

/** LA forma de escribir una fecha en toda la sección: «24 oct 11:18», la de la fecha estimada de
 *  Pedidos. Antes el fin de un trabajo salía con el formato del sistema (`toLocaleString()` a
 *  secas): cada máquina lo escribía a su manera, con segundos y el año. */
export function fechaCorta(ms: number): string {
  return new Date(ms).toLocaleString(getLang() === "es" ? "es-ES" : "en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const ROMANO = ["0", "I", "II", "III", "IV", "V"];
/** Los niveles de skill de TODA la sección, en romanos como el juego: «Advanced Industry V». Antes
 *  la tarjeta y la cola decían «V» y la tesela y la pieza abierta «5». */
export function skillsTexto(pide: [number, number][] | null | undefined, skillNames: Record<string, string>): string {
  return (pide ?? []).map(([s, l]) => `${skillNames[String(s)] ?? `#${s}`} ${ROMANO[l] ?? l}`).join(" · ");
}

/** «1 run» / «24 runs». */
export const runsTexto = (n: number) => `${fmtSp(n)} ${n === 1 ? "run" : "runs"}`;
/** Segundos → días con un decimal («3,5 d»), para sumar tiempo de ranura. */
export function dias(seg: number): string {
  // Un trabajo de minutos no es «0 d»: eso se leería como que no hay nada.
  if (seg > 0 && seg < 4320) return "< 0,1 d";
  return `${(seg / 86400).toLocaleString("es-ES", { maximumFractionDigits: 1 })} d`;
}

/** La barra de una pieza: aquí · dentro de una nave · en otra estación · en marcha, por CLARIDAD; lo
 *  vacío, falta. `grande` para la pieza abierta. */
export function Barra({ p, grande }: { p: Pieza; grande?: boolean }) {
  const tot = Math.max(1, p.necesita);
  const w = (n: number) => `${Math.min(100, (Math.max(0, n) / tot) * 100)}%`;
  return (
    <div className={`fpl-barra${grande ? " grande" : ""}`} title={`${tr("aquí")} ${fmtSp(p.aqui)} · ${tr("dentro de una nave")} ${fmtSp(p.nave)} · ${tr("en otra estación")} ${fmtSp(p.fuera)} · ${tr("en marcha")} ${fmtSp(p.enMarcha)} · ${tr("falta")} ${fmtSp(p.falta)}`}>
      <i className="fpl-seg aqui" style={{ width: w(p.aqui) }} />
      <i className="fpl-seg nave" style={{ width: w(p.nave) }} />
      <i className="fpl-seg fuera" style={{ width: w(p.fuera) }} />
      <i className="fpl-seg marcha" style={{ width: w(p.enMarcha) }} />
    </div>
  );
}

export function ConteoEstados({ piezas }: { piezas: Pieza[] }) {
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

/** Qué plano es tuyo, en palabras: «Original tuyo · ME · TE», «Copia tuya · N runs · ME · TE» o «No
 *  tienes el plano: estimado a ME 0».
 *  ⚠️ Las runs son la SUMA de las que quedan en tus copias (así cuenta `owned`, igual que Plan de
 *  producción), y ME/TE los mejores de entre ellas. */
export function planoTexto(mio: OwnedBp | undefined): string {
  if (mio?.bpo) return `${tr("Original tuyo")} · ME ${mio.me} · TE ${mio.te}`;
  if (mio) return `${tr("Copia tuya")} · ${runsTexto(mio.runs)} · ME ${mio.me} · TE ${mio.te}`;
  return tr("No tienes el plano: estimado a ME 0");
}

/** Lo que no cuenta, en una línea («3 en uso en naves · 2 ensambladas»), o null. */
export function noCuentaTexto(p: Pieza): string | null {
  const l: string[] = [];
  if (p.noCuenta.montado > 0) l.push(`${fmtSp(p.noCuenta.montado)} ${tr("en uso en naves")}`);
  if (p.noCuenta.ensambladas > 0) l.push(`${fmtSp(p.noCuenta.ensambladas)} ${tr("ensambladas")}`);
  if (p.noCuenta.recuperacion > 0) l.push(`${fmtSp(p.noCuenta.recuperacion)} ${tr("en recuperación")}`);
  return l.length > 0 ? `${l.join(" · ")}: ${tr("no cuentan")}` : null;
}

/** El selector de vía de una pieza (Visual y Tablas). Solo las vías válidas, y «Por defecto» para
 *  quitar la guardada. Una vía guardada que no es de las válidas (`traer`…) se enseña igual, para que
 *  diga lo que hay y no otra cosa.
 *  ⚠️ Lo que se VE no es el <select>: un select nativo enseña el texto de la opción elegida, y la de
 *    por defecto se llama «Por defecto (Fabricar)» en la lista. Encima va el nombre de la vía solo
 *    (apagado si es la de por defecto), y el select, transparente, recibe el clic.
 *  ⚠️ Los clics y las teclas se quedan aquí (`stopPropagation`): la tesela y la fila de Tablas se
 *    abren al pulsarlas, y elegir una vía no tiene que abrir la pieza. */
export function SelectorVia({
  p,
  bpByProduct,
  reactByProduct,
  owned,
  onVia,
  guardando,
}: {
  p: Pieza;
  bpByProduct: Map<number, string>;
  reactByProduct: Map<number, string>;
  owned: Map<number, OwnedBp>;
  onVia: (tid: number, via: string) => void;
  guardando: number | null;
}) {
  const validas = viasValidas(p.tid, bpByProduct, reactByProduct);
  const opciones = p.viaElegida && !validas.includes(p.via) ? [...validas, p.via] : validas;
  const defecto = viaPorDefecto(p.tid, bpByProduct, reactByProduct, owned);
  return (
    <label
      className={`fpl-via${p.via === SIN ? " ko-ojo" : p.viaElegida ? "" : " defecto"}`}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <span>{viaTexto(p.via)}</span>
      <select
        value={p.viaElegida ? p.via : ""}
        disabled={guardando === p.tid}
        onChange={(e) => onVia(p.tid, e.target.value)}
        aria-label={tr("Vía")}
      >
        <option value="">
          {tr("Por defecto")} ({viaTexto(defecto)})
        </option>
        {opciones.map((v) => (
          <option key={v} value={v}>
            {viaTexto(v)}
          </option>
        ))}
      </select>
    </label>
  );
}

/** «Copiar lista»: el MISMO botón en el resumen y en la lista de la compra (el texto sale de
 *  `textoCompra`, src/fabListas.ts). «Copiada» dos segundos y medio. Si el portapapeles falla, se
 *  dice (`onError`), no se traga. */
export function BotonCopiar({ texto, onError, className }: { texto: string; onError: (que: string) => (e: unknown) => void; className?: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = () => {
    navigator.clipboard
      .writeText(texto)
      .then(() => {
        setCopiado(true);
        window.setTimeout(() => setCopiado(false), 2500);
      })
      .catch(onError("portapapeles"));
  };
  return (
    <button className={className ?? "fpl-elegir small"} onClick={copiar}>
      {copiado ? tr("Copiada") : tr("Copiar lista")}
    </button>
  );
}

// ---- Lo que comparten las tres pestañas (En marcha, Posible, Plan) ----

export type VistaFab = "visual" | "tablas";
export const esVista = (v: unknown): v is VistaFab => v === "visual" || v === "tablas";
/** La MISMA clave en las tres pestañas: quien elige Tablas, la ve en todas (como Planetología). */
export const VISTA_KEY = "koru-fab-vista";

/** El conmutador Visual / Tablas, arriba a la derecha. */
export function SelectorVista({ vista, setVista }: { vista: VistaFab; setVista: (v: VistaFab) => void }) {
  return (
    <div className="fpl-arriba">
      <div className="seg">
        <button className={vista === "visual" ? "active" : ""} onClick={() => setVista("visual")}>
          {tr("Visual")}
        </button>
        <button className={vista === "tablas" ? "active" : ""} onClick={() => setVista("tablas")}>
          {tr("Tablas")}
        </button>
      </div>
    </div>
  );
}

export type CargaStock = { filas: FabStockFila[]; fallos: FalloStock[]; leidos: number; total: number; listo: boolean };

function FranjaFallos({ fallos, nombrePj, texto }: { fallos: FalloStock[]; nombrePj: (id: number) => string; texto: string }) {
  if (fallos.length === 0) return null;
  return (
    <div className="ko-franja ojo">
      {texto} {fmtSp(fallos.length)} {fallos.length === 1 ? tr("personaje") : tr("personajes")} (
      {fallos.map((f) => nombrePj(f.personaje)).join(", ")}): {tr("el plan cuenta sin ellos.")}
    </div>
  );
}

/** La franja de los hangares: lo que no se leyó NO es un cero. */
export function FranjaHangares({ stock, nombrePj }: { stock: CargaStock | null; nombrePj: (id: number) => string }) {
  if (!stock) return null;
  return (
    <>
      {!stock.listo && (
        <div className="ko-franja">
          {tr("Leyendo hangares")}: {fmtSp(stock.leidos)} {tr("de")} {fmtSp(stock.total)} {tr("personajes")}…
        </div>
      )}
      <FranjaFallos fallos={stock.fallos.filter((f) => f.motivo === "error")} nombrePj={nombrePj} texto={tr("No se pudieron leer los hangares de")} />
      <FranjaFallos fallos={stock.fallos.filter((f) => f.motivo === "incompleta")} nombrePj={nombrePj} texto={tr("Llegó incompleta la lectura de los hangares de")} />
      <FranjaFallos fallos={stock.fallos.filter((f) => f.motivo === "permiso")} nombrePj={nombrePj} texto={tr("Sin permiso para leer los assets de")} />
    </>
  );
}

/** «Fabricar en» / «Reaccionar en»: las mismas fichas para las tres pestañas (de ellas salen lo que
 *  hay «aquí», los bonos de material y la duración de cada trabajo). */
export function Instalaciones(props: {
  fabricas: Facility[];
  reactores: Facility[];
  fab: Facility | null;
  reactor: Facility | null;
  onFab: (id: number) => void;
  onReactor: (id: number) => void;
  /** Alguna pieza reacciona sin reactor elegido: se dice. */
  sinReactor: boolean;
}) {
  return (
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
      {!props.reactor && props.sinReactor && <span className="small muted">{tr("Sin reactor elegido: sin sus bonos")}</span>}
    </div>
  );
}
