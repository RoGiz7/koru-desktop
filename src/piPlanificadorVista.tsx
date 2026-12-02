// Planetología · Planificador (tablero D del boceto): pinta lo que sale de `calcularLotes` y
// `calcularSostenido` (src/piPlanificador.ts). No cuenta nada.
//
// Arriba, «Quiero conseguir»: la rejilla de productos por nivel que antes era la pestaña Cadenas, en
// NEUTRO (antes iba coloreada por lo que producías: aquí solo se elige). Elegido uno, se pliega.
// Debajo, el modo: «Por lotes» (lo guardado, una vez) o «Sostenido» (cómo tendría que ser tu
// producción). Todo se recuerda con usePref.
import { useMemo, useState } from "react";
import { tr } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import { nombrePlaneta } from "./planetas";
import type { Character, PiSchematic, PlanetDetail } from "./types";
import { Kpi } from "./charts";
import { usePref } from "./usePref";
import { enteroCasilla } from "./piCasilla";
import { fmtCant, fmtPct, nombreTipoPlaneta, type P0Planets } from "./piComun";
import { tiersPi, type PiColoniaEntrada, type PiFlujo } from "./piFlujo";
import {
  calcularLotes,
  calcularSostenido,
  clasesFabrica,
  HORAS_UNIDAD,
  type ClaseFabrica,
  type FilaLotes,
  type SiguienteP1,
  type FilaSostenido,
  type GuardadoPlanificador,
  type ResultadoLotes,
  type ResultadoSostenido,
  type UnidadRitmo,
} from "./piPlanificador";
import { avisosHangares, duracionTexto, partido, pistaTexto, valorTexto } from "./piPosibleVista";
import { TablaGuardados, TablaLotes, TablaSiguiente, TablaSostenido } from "./piPlanificadorTablas";
import { QuienPuede } from "./piPersonajesVista";

type Modo = "lotes" | "sostenido";
type VistaPi = "visual" | "tablas";
const esVista = (v: unknown): v is VistaPi => v === "visual" || v === "tablas";
const esModo = (v: unknown): v is Modo => v === "lotes" || v === "sostenido";
const esUnidad = (v: unknown): v is UnidadRitmo => v === "hora" || v === "dia" || v === "semana";
const esNumero = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const esTexto = (v: unknown): v is string => typeof v === "string";
/** Las casillas de fábricas guardan «auto» hasta que él escribe: entonces valen las que ya tiene de
 *  esa clase en la vista (brief: «si no tiene ninguna, la casilla vacía; no inventamos un número»). */
const AUTO = "auto";

/** De lo escrito solo cuentan los dígitos (src/piCasilla.ts: «87.929» es 87929, no 87). */
const entero = enteroCasilla;

/** Las casillas son de TEXTO con teclado numérico: `type="number"` lee el punto de los miles como
 *  decimal. El title dice que son enteros (por qué «12,5» da 125). */
function Casilla({ valor, onCambio, placeholder }: { valor: string; onCambio: (v: string) => void; placeholder?: string }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      value={valor}
      placeholder={placeholder}
      title={tr("Números enteros: el punto, la coma y el espacio separan miles")}
      onChange={(e) => onCambio(e.target.value)}
    />
  );
}

/** «4 fábricas básicas», «1 fábrica avanzada», «2 de alta tecnología». */
export function fabricasTexto(n: number, c: ClaseFabrica): string {
  const uno = n === 1;
  const clase =
    c === "basica"
      ? uno ? tr("fábrica básica") : tr("fábricas básicas")
      : c === "avanzada"
        ? uno ? tr("fábrica avanzada") : tr("fábricas avanzadas")
        : uno ? tr("fábrica de alta tecnología") : tr("fábricas de alta tecnología");
  return `${fmtSp(n)} ${clase}`;
}

/** «/h», «/día», «/semana». */
export function porUnidad(u: UnidadRitmo): string {
  return u === "hora" ? "/h" : u === "dia" ? `/${tr("día")}` : `/${tr("semana")}`;
}

/** «Se acaba antes»: hasta dos nombres; con más, «N productos P1» (el detalle va en la tabla). */
export function mandaTexto(manda: readonly number[], nombre: (t: number) => string): string {
  if (manda.length === 0) return "—";
  if (manda.length <= 2) return manda.map(nombre).join(` ${tr("y")} `);
  return `${fmtSp(manda.length)} ${tr("productos P1")}`;
}

/** L7: la línea de un P1 que falta. */
export function lineaFaltaP1(
  f: ResultadoLotes["faltan"][number],
  nombre: (t: number) => string,
  indicePlanetas: ReadonlyMap<number, number> | null,
  p0table: P0Planets | null,
): string {
  if (f.diasConSobra != null) return `${tr("Con lo que te sobra")}, ${duracionTexto(f.diasConSobra * 24)}`;
  return f.pista ? pistaTexto(f.pista, nombre, indicePlanetas, p0table) : "";
}

/** S4/S5: «qué te falta montar», en partes (cada una con su juicio). */
//
// ⚠️ En NEUTRO, todo (visto en pantalla el 02-12): con un objetivo grande salían doce líneas y dos
// cifras en ámbar, y cuando todo es ámbar nada lo es. No es un problema de su red: es la lista de lo
// que pediría un objetivo que él ha escrito. En Sostenido solo quedan en ámbar las franjas de
// hangares. Y «a las que tienes les falta insumo» sonaba a avería cuando en su red es lo normal (el
// extractor da para el 60 % de sus fábricas; en Producción eso va en neutro): ahora dice cuánto.
export function montarPartes(f: FilaSostenido): string[] {
  if (!f.montar) return f.faltaHora > 0 ? [`+${restaTexto(f.pideHora, f.tienesHora)}/h ${tr("de extracción")}`] : [tr("Cubierto")];
  if (f.montar.cubierto) return [tr("Cubierto")];
  const partes: string[] = [];
  if (f.montar.anadir > 0 && f.clase) partes.push(`+${fabricasTexto(f.montar.anadir, f.clase)}`);
  if (f.montar.frenadas && f.capacidadHora > 0)
    partes.push(`${tr("las que tienes van al")} ${fmtPct(f.ritmoHora / f.capacidadHora)}`);
  return partes;
}

/** El redondeo de `fmtCant`, sin formatear. */
const redondeoCant = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10);

/** «pide − tienes» con el MISMO redondeo que las dos cifras que se enseñan al lado: redondeadas
 *  por separado, la resta de la pantalla no casaba con la falta (visto el 02-12: 63.220 donde la
 *  resta daba otra cosa). Si redondeado no queda nada pero algo falta, la falta tal cual
 *  (menos de una unidad, con su decimal). */
export function restaTexto(pide: number, tienes: number): string {
  const r = Math.max(0, redondeoCant(pide) - redondeoCant(tienes));
  return r > 0 ? fmtSp(Math.round(r * 10) / 10) : fmtCant(Math.max(0, pide - tienes));
}

/** Las fábricas de cada clase que ya hay en la vista (el valor de partida de las casillas). */
export function fabricasInstaladas(flujo: PiFlujo, esquemas: Readonly<Record<string, PiSchematic>>): Record<ClaseFabrica, number> {
  const clases = clasesFabrica(esquemas);
  const n: Record<ClaseFabrica, number> = { basica: 0, avanzada: 0, alta: 0 };
  for (const c of flujo.colonias) for (const g of c.grupos) {
    const k = clases.get(g.producto);
    if (k) n[k] += g.fabricas;
  }
  return n;
}

type Props = {
  esquemas: Readonly<Record<string, PiSchematic>>;
  p0table: P0Planets | null;
  flujo: PiFlujo;
  guardado: GuardadoPlanificador;
  colonias: readonly PiColoniaEntrada[];
  precios: ReadonlyMap<number, number>;
  preciosError: string | null;
  characters: Character[];
  indicePlanetas: ReadonlyMap<number, number> | null;
  nombre: (t: number) => string;
  /** El detalle de las colonias que ya cargó la vista («Quién puede hacerlo» lo reaprovecha). */
  details: ReadonlyMap<string, PlanetDetail>;
};

/** Las casillas de fábricas, compartidas por «Por lotes» y «Quién puede hacerlo» (misma
 *  preferencia). Viven arriba: dos usePref con la misma clave no se enteran el uno del otro. */
type CasillasFab = { av: string; setAv: (v: string) => void; alta: string; setAlta: (v: string) => void };

export function PiPlanificadorVista(p: Props) {
  const tiers = useMemo(() => tiersPi(p.esquemas), [p.esquemas]);
  const [objetivoPref, setObjetivo] = usePref<number>("koru-pi-plan-objetivo", 0, esNumero);
  const objetivo = (tiers.get(objetivoPref) ?? 0) >= 1 ? objetivoPref : 0;
  const [modo, setModo] = usePref<Modo>("koru-pi-plan-modo", "lotes", esModo);
  // La MISMA clave que Producción y Posible: quien elige Tablas, la ve en todas.
  const [vista, setVista] = usePref<VistaPi>("koru-pi-vista", "visual", esVista);
  const nombres = new Map(p.characters.map((c) => [c.character_id, c.name]));
  const nombrePj = (id: number) => nombres.get(id) ?? `#${id}`;
  const [avTxt, setAv] = usePref<string>("koru-pi-plan-fab-avanzada", AUTO, esTexto);
  const [altaTxt, setAlta] = usePref<string>("koru-pi-plan-fab-alta", AUTO, esTexto);
  const instaladas = useMemo(() => fabricasInstaladas(p.flujo, p.esquemas), [p.flujo, p.esquemas]);
  const valorCasilla = (txt: string, c: "avanzada" | "alta") =>
    txt === AUTO ? (instaladas[c] > 0 ? String(instaladas[c]) : "") : txt;
  const fab: CasillasFab = { av: valorCasilla(avTxt, "avanzada"), setAv, alta: valorCasilla(altaTxt, "alta"), setAlta };
  const esP4 = (tiers.get(objetivo) ?? 0) === 4;

  return (
    <>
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
      <Selector esquemas={p.esquemas} tiers={tiers} objetivo={objetivo} onElegir={setObjetivo} nombre={p.nombre} />
      {objetivo === 0 ? (
        <p className="muted">{tr("Elige qué quieres conseguir: Koru calcula la cadena entera y la compara con lo tuyo.")}</p>
      ) : (
        <>
          <div className="seg" style={{ display: "inline-flex", margin: "0.75rem 0" }}>
            <button className={modo === "lotes" ? "active" : ""} onClick={() => setModo("lotes")}>
              {tr("Por lotes")}
            </button>
            <button className={modo === "sostenido" ? "active" : ""} onClick={() => setModo("sostenido")}>
              {tr("Sostenido")}
            </button>
          </div>
          {modo === "lotes" ? (
            <Lotes {...p} objetivo={objetivo} tierObjetivo={tiers.get(objetivo) ?? 0} nombrePj={nombrePj} vista={vista} fab={fab} />
          ) : (
            <Sostenido {...p} objetivo={objetivo} nombrePj={nombrePj} vista={vista} />
          )}
          <QuienPuede
            characters={p.characters}
            details={p.details}
            avanzadas={entero(fab.av)}
            alta={entero(fab.alta)}
            esP4={esP4}
            vista={vista}
            casillaAv={
              // En «Por lotes» la casilla ya está arriba (es la misma); en Sostenido se escribe aquí.
              modo === "sostenido" ? (
                <label>
                  <span className="ko-etiqueta">{tr("Fábricas avanzadas")}</span>
                  <Casilla valor={fab.av} onCambio={fab.setAv} />
                </label>
              ) : null
            }
          />
        </>
      )}
    </>
  );
}

/** «Quiero conseguir»: la rejilla por nivel (P1 a P4; el P0 no se elige). En neutro. */
function Selector({
  esquemas,
  tiers,
  objetivo,
  onElegir,
  nombre,
}: {
  esquemas: Readonly<Record<string, PiSchematic>>;
  tiers: ReadonlyMap<number, number>;
  objetivo: number;
  onElegir: (t: number) => void;
  nombre: (t: number) => string;
}) {
  const [abierta, setAbierta] = useState(false);
  const filas = useMemo(() => {
    const out = [1, 2, 3, 4].map((tier) => ({ tier, tipos: [] as number[] }));
    for (const s of Object.values(esquemas)) {
      const t = tiers.get(s.out[0]) ?? 0;
      if (t >= 1 && t <= 4) out[t - 1].tipos.push(s.out[0]);
    }
    for (const f of out) f.tipos.sort((a, b) => nombre(a).localeCompare(nombre(b)));
    return out;
  }, [esquemas, tiers, nombre]);

  if (objetivo !== 0 && !abierta)
    return (
      <div className="pi-plan-elegido">
        <span className="ko-etiqueta">{tr("Quiero conseguir")}</span>
        <span className="ko-rejilla-cosa">
          <img src={typeIcon(objetivo, 32)} alt="" width={28} height={28} />
          <span className="ko-rejilla-nombre">{nombre(objetivo)}</span>
          <span className="ko-insignia">P{tiers.get(objetivo)}</span>
        </span>
        <button className="small" onClick={() => setAbierta(true)}>
          {tr("Cambiar")}
        </button>
      </div>
    );
  return (
    <div className="pi-chains">
      <h4 className="ko-etiqueta">{tr("Quiero conseguir")}</h4>
      {filas.map((f) => (
        <div key={f.tier} className="pi-chain-row">
          <span className="pi-chain-label">{`P${f.tier}`}</span>
          <div className="pi-chain-nodes">
            {f.tipos.map((t) => (
              <button
                key={t}
                className={`pi-chip pi-chip-click${t === objetivo ? " elegido" : ""}`}
                title={nombre(t)}
                onClick={() => {
                  onElegir(t);
                  setAbierta(false);
                }}
              >
                <img src={typeIcon(t, 32)} alt="" width={16} height={16} />
                {nombre(t)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function Lotes(
  p: Props & { objetivo: number; tierObjetivo: number; nombrePj: (id: number) => string; vista: VistaPi; fab: CasillasFab },
) {
  const [cantidadTxt, setCantidad] = usePref<string>("koru-pi-plan-cantidad", "", esTexto);
  const { av, setAv, alta, setAlta } = p.fab;
  const esP4 = p.tierObjetivo === 4;

  const r = useMemo((): { ok: ResultadoLotes } | { error: string } => {
    try {
      return {
        ok: calcularLotes({
          objetivo: p.objetivo,
          cantidad: entero(cantidadTxt),
          esquemas: p.esquemas,
          guardado: p.guardado,
          productos: p.flujo.productos,
          colonias: p.colonias,
          p0table: p.p0table,
          precios: p.precios,
          fabricas: { avanzada: entero(av), alta: esP4 ? entero(alta) : null },
        }),
      };
    } catch (e) {
      // Un esquema con una clase de fábrica que no es de las tres (clasesFabrica lanza): se ENSEÑA.
      return { error: String(e) };
    }
  }, [p.objetivo, cantidadTxt, p.esquemas, p.guardado, p.flujo, p.colonias, p.p0table, p.precios, av, alta, esP4]);

  const casillas = (
    <div className="pi-plan-casillas">
      <label>
        <span className="ko-etiqueta">{tr("Cantidad")}</span>
        <Casilla valor={cantidadTxt} placeholder={tr("lo máximo")} onCambio={setCantidad} />
      </label>
      <label>
        <span className="ko-etiqueta">{tr("Fábricas avanzadas")}</span>
        <Casilla valor={av} onCambio={setAv} />
      </label>
      {esP4 && (
        <label>
          <span className="ko-etiqueta">{tr("Fábricas de alta tecnología")}</span>
          <Casilla valor={alta} onCambio={setAlta} />
        </label>
      )}
    </div>
  );
  if ("error" in r) return (<>{casillas}<div className="ko-franja ojo">{r.error}</div></>);
  const x = r.ok;
  const horas = x.trabajo.avanzada + x.trabajo.alta;
  const conF = [
    x.trabajo.avanzada > 0 && entero(av) ? fabricasTexto(entero(av)!, "avanzada") : null,
    x.trabajo.alta > 0 && entero(alta) ? fabricasTexto(entero(alta)!, "alta") : null,
  ].filter(Boolean);
  return (
    <>
      {casillas}
      <div className="kpis">
        <Kpi
          label={tr("Te da para")}
          value={`${fmtSp(x.maximo.total)} ${tr("unidades")}`}
          pie={`${fmtSp(x.maximo.yaTienes)} ${tr("que ya tienes")} + ${fmtSp(x.maximo.porFabricar)} ${tr("por fabricar")}`}
        />
        <Kpi label={tr("Se acaba antes")} value={mandaTexto(x.manda, p.nombre)} pie={tr("el P1 que falta primero")} />
        <Kpi
          label={tr("Trabajo")}
          value={`${fmtCant(horas)} h`}
          pie={
            horas === 0
              ? tr("nada que fabricar")
              : x.tiempoHoras != null
                ? `${tr("como mínimo")} ${duracionTexto(x.tiempoHoras)} ${tr("con tus")} ${conF.join(` ${tr("y")} `)}`
                : tr("horas de fábrica")
          }
        />
        <Kpi
          label={tr("Valdría")}
          value={p.preciosError ? "—" : valorTexto(x.valorFabricado, null, "ISK")}
          pie={p.preciosError ? tr("No se pudieron cargar los precios") : `${tr("gasta guardado por")} ${valorTexto(x.valorGastado, null, "ISK")} · ${tr("precio medio")}`}
        />
      </div>
      {avisosHangares(x, p.nombrePj)}
      {x.faltan.length > 0 && (
        <div className="ko-franja ojo">
          {tr("Para")} {fmtSp(x.cantidad)} {tr("no llega lo guardado: te faltan")}{" "}
          {x.faltan.map((f) => `${fmtSp(f.falta)} ${tr("de")} ${p.nombre(f.tipo)}`).join(", ")}.
        </div>
      )}
      <p className="muted small">
        {/* Que se vea qué es el máximo y qué es lo pedido (visto en pantalla el 02-12). */}
        {x.pedida == null
          ? `${tr("La cadena para el máximo:")} ${fmtSp(x.maximo.total)}`
          : `${tr("La cadena para")} ${fmtSp(x.cantidad)}, ${tr("de un máximo de")} ${fmtSp(x.maximo.total)}`}{" "}
        ·{" "}
        {tr("el tiempo, como mínimo: no cuenta mover material ni el orden de los escalones.")}
      </p>
      {p.vista === "tablas" ? (
        <TablaLotes x={x} nombre={p.nombre} indicePlanetas={p.indicePlanetas} p0table={p.p0table} />
      ) : (
      <div className="ko-rejilla">
        <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: COL_LOTES }}>
          <span className="ko-etiqueta">{tr("Producto")}</span>
          <span className="ko-etiqueta">{tr("Pide")}</span>
          <span className="ko-etiqueta">{tr("De lo guardado")}</span>
          <span className="ko-etiqueta">{tr("A fabricar")}</span>
          <span className="ko-etiqueta">{tr("Queda")}</span>
        </div>
        {filasLotesVisibles(x).map((f) => (
          <FilaLotesVista key={f.tipo} f={f} x={x} {...p} />
        ))}
      </div>
      )}
      <ParaFabricarMas x={x} {...p} />
    </>
  );
}

/** Cuántas líneas enseña «Para fabricar más»; las demás, en «y N más». */
const MAX_SIGUIENTE = 5;

/** «Para fabricar más»: el bloque sale SOLO con la cadena del máximo (casilla vacía o Q = máximo).
 *  Con Q menor no falta nada; con Q mayor, la tabla ya enseña las filas de P1 con su falta. */
export function siguienteVisible(x: ResultadoLotes): { lineas: SiguienteP1[]; mas: number } | null {
  if (x.cantidad !== x.maximo.total || x.siguiente.length === 0) return null;
  return { lineas: x.siguiente.slice(0, MAX_SIGUIENTE), mas: Math.max(0, x.siguiente.length - MAX_SIGUIENTE) };
}

const COL_SIGUIENTE = "minmax(14rem, 1.4fr) minmax(12rem, 1fr) minmax(16rem, 2fr)";

/** Visto en pantalla el 02-12: «Se acaba antes» decía «Electrolitos» y en la tabla Electrolitos era
 *  una fila de ceros. Lo que sirve es qué haría falta para seguir. En NEUTRO: no es una avería, es
 *  el límite de lo guardado. */
function ParaFabricarMas({ x, ...p }: Props & { x: ResultadoLotes; vista: VistaPi }) {
  const s = siguienteVisible(x);
  if (!s) return null;
  return (
    <>
      <h4 className="ko-etiqueta">{tr("Para fabricar más")}</h4>
      <p className="muted small">{tr("Lo que le falta al ciclo siguiente del objetivo, sobre el máximo.")}</p>
      {p.vista === "tablas" ? (
        <TablaSiguiente lineas={s.lineas} nombre={p.nombre} indicePlanetas={p.indicePlanetas} p0table={p.p0table} />
      ) : (
        <div className="ko-rejilla">
          {s.lineas.map((f) => (
            <div key={f.tipo} className="ko-rejilla-fila" style={{ gridTemplateColumns: COL_SIGUIENTE }}>
              <div>
                <div className="ko-rejilla-cosa">
                  <img src={typeIcon(f.tipo, 32)} alt="" width={28} height={28} />
                  <div className="ko-rejilla-nombre">{p.nombre(f.tipo)}</div>
                </div>
              </div>
              <div>
                <div className="ko-rejilla-valor">
                  {tr("Faltan")} {fmtSp(f.falta)}
                </div>
                <div className="ko-rejilla-nota">
                  {tr("el ciclo de más pide")} {fmtSp(f.pideCiclo)}
                </div>
              </div>
              <div className="ko-rejilla-nota">{lineaFaltaP1(f, p.nombre, p.indicePlanetas, p.p0table)}</div>
            </div>
          ))}
        </div>
      )}
      {s.mas > 0 && (
        <p className="muted small">
          {tr("y")} {fmtSp(s.mas)} {tr("más")}
        </p>
      )}
    </>
  );
}

/** La cadena que se ENSEÑA: solo los productos a los que esta cantidad les pide algo (visto en
 *  pantalla el 02-12: la mitad de la tabla eran P1 sin tocar, todo ceros). El objetivo se queda
 *  siempre, aunque pida 0 (máximo 0 y casilla vacía): sin él la tabla saldría vacía. La cuenta
 *  no cambia: `x.filas` sigue entera. */
export function filasLotesVisibles(x: ResultadoLotes): FilaLotes[] {
  return x.filas.filter((f) => f.pide > 0 || f.tipo === x.objetivo);
}

const COL_LOTES = "minmax(14rem, 1.4fr) minmax(6rem, 0.6fr) minmax(12rem, 1fr) minmax(14rem, 1.3fr) minmax(6rem, 0.6fr)";

export function claseTexto(c: ClaseFabrica | null): string {
  return c === "basica" ? tr("básica") : c === "avanzada" ? tr("avanzada") : c === "alta" ? tr("alta tecnología") : "";
}

function FilaLotesVista({ f, x, ...p }: Props & { f: FilaLotes; x: ResultadoLotes }) {
  const falta = x.faltan.find((y) => y.tipo === f.tipo);
  return (
    <div className="ko-rejilla-fila" style={{ gridTemplateColumns: COL_LOTES }}>
      <div>
        <div className="ko-rejilla-cosa">
          <img src={typeIcon(f.tipo, 32)} alt="" width={28} height={28} />
          <div>
            <div className="ko-rejilla-nombre">{p.nombre(f.tipo)}</div>
            <div className="ko-rejilla-nota">
              P{f.tier}
              {f.clase ? ` · ${claseTexto(f.clase)}` : ""}
              {f.tipo === x.objetivo ? ` · ${tr("objetivo")}` : ""}
            </div>
          </div>
        </div>
      </div>
      <div className="ko-rejilla-valor">{fmtSp(f.pide)}</div>
      <div>
        <div className="ko-rejilla-valor">{fmtSp(f.deGuardado)}</div>
        <div className="ko-rejilla-nota">
          {f.enPlanetas + f.enHangares > 0 ? `${tr("de")} ${fmtSp(f.enPlanetas + f.enHangares)}: ${partido(f.enPlanetas, f.enHangares)}` : tr("nada guardado")}
        </div>
      </div>
      <div>
        {f.pide === 0 ? (
          <div className="ko-rejilla-nota">—</div>
        ) : f.tier === 1 ? (
          falta ? (
            <>
              <div className="ko-rejilla-valor ko-ojo">
                {tr("Te falta")} {fmtSp(falta.falta)}
              </div>
              <div className="ko-rejilla-nota">{lineaFaltaP1(falta, p.nombre, p.indicePlanetas, p.p0table)}</div>
            </>
          ) : (
            <div className="ko-rejilla-nota">{tr("El P1 no se fabrica aquí: sale de lo guardado")}</div>
          )
        ) : f.ciclos === 0 ? (
          <div className="ko-rejilla-nota">{tr("Nada: sale de lo guardado")}</div>
        ) : (
          <>
            <div className="ko-rejilla-valor">
              {fmtSp(f.ciclos)} {f.ciclos === 1 ? tr("ciclo") : tr("ciclos")} · {fmtSp(f.fabricar)} {tr("unidades")}
            </div>
            <div className="ko-rejilla-nota">
              {fmtCant(f.horasFabrica)} h {tr("de fábrica")}
            </div>
          </>
        )}
      </div>
      <div className="ko-rejilla-valor">{fmtSp(f.queda)}</div>
    </div>
  );
}

function Sostenido(p: Props & { objetivo: number; nombrePj: (id: number) => string; vista: VistaPi }) {
  const [ritmoTxt, setRitmo] = usePref<string>("koru-pi-plan-ritmo", "", esTexto);
  const [unidad, setUnidad] = usePref<UnidadRitmo>("koru-pi-plan-unidad", "dia", esUnidad);
  // Entero también aquí: para ritmos pequeños están «por día» y «por semana». 0 = sin ritmo.
  const ritmoN = entero(ritmoTxt);
  const ritmo = ritmoN != null && ritmoN > 0 ? ritmoN : null;
  const r = useMemo((): { ok: ResultadoSostenido } | { error: string } | null => {
    if (ritmo == null) return null;
    try {
      return {
        ok: calcularSostenido({
          objetivo: p.objetivo,
          ritmo,
          unidad,
          esquemas: p.esquemas,
          flujo: p.flujo,
          guardado: p.guardado,
          colonias: p.colonias,
          p0table: p.p0table,
        }),
      };
    } catch (e) {
      return { error: String(e) };
    }
  }, [p.objetivo, ritmo, unidad, p.esquemas, p.flujo, p.guardado, p.colonias, p.p0table]);

  const casillas = (
    <div className="pi-plan-casillas">
      <label>
        <span className="ko-etiqueta">{tr("Cantidad")}</span>
        <Casilla valor={ritmoTxt} onCambio={setRitmo} />
      </label>
      <div className="seg seg-sm">
        {(["hora", "dia", "semana"] as const).map((u) => (
          <button key={u} className={unidad === u ? "active" : ""} onClick={() => setUnidad(u)}>
            {u === "hora" ? tr("Por hora") : u === "dia" ? tr("Por día") : tr("Por semana")}
          </button>
        ))}
      </div>
    </div>
  );
  if (r == null)
    return (
      <>
        {casillas}
        <p className="muted">{tr("Escribe cuánto quieres sacar: Koru calcula cómo tendría que ser tu producción.")}</p>
      </>
    );
  if ("error" in r) return (<>{casillas}<div className="ko-franja ojo">{r.error}</div></>);
  const x = r.ok;
  const H = HORAS_UNIDAD[unidad];
  const u = porUnidad(unidad);
  const totalAnadir = x.cifras.anadir.basica + x.cifras.anadir.avanzada + x.cifras.anadir.alta;
  const objetivoFila = x.filas[0];
  return (
    <>
      {casillas}
      <div className="kpis">
        <Kpi label={tr("Objetivo")} value={`${fmtCant(x.cifras.objetivoHora * H)} ${u}`} />
        <Kpi label={tr("Ya produces")} value={`${fmtCant(x.cifras.tienesHora * H)} ${u}`} pie={fmtPct(objetivoFila.cubierto)} />
        <Kpi label={tr("Te falta")} value={`${x.cifras.faltaHora > 0 ? restaTexto(x.cifras.objetivoHora * H, x.cifras.tienesHora * H) : "0"} ${u}`} />
        <Kpi
          label={tr("Fábricas que añadir")}
          value={fmtSp(totalAnadir)}
          pie={
            totalAnadir === 0
              ? tr("ninguna")
              : (["avanzada", "basica", "alta"] as const)
                  .filter((c) => x.cifras.anadir[c] > 0)
                  .map((c) => `${fmtSp(x.cifras.anadir[c])} ${claseCorta(c, x.cifras.anadir[c])}`)
                  .join(" · ")
          }
        />
        <Kpi
          label={tr("En guardado")}
          value={`${fmtSp(x.cifras.guardadoObjetivo)} ${tr("unidades")}`}
          pie={x.cifras.diasGuardadoObjetivo != null && x.cifras.guardadoObjetivo > 0 ? `${duracionTexto(x.cifras.diasGuardadoObjetivo * 24)} ${tr("del objetivo")}` : tr("nada guardado")}
        />
      </div>
      <h4 className="ko-etiqueta">{tr("Cómo tendría que ser tu producción")}</h4>
      <p className="muted small">{tr("Lo que tienes sale de las colonias de la vista, menos lo que gastan tus fábricas de otras cadenas.")}</p>
      {p.vista === "tablas" ? (
        <TablaSostenido x={x} nombre={p.nombre} indicePlanetas={p.indicePlanetas} p0table={p.p0table} />
      ) : (
      <div className="ko-rejilla">
        <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: COL_SOST }}>
          <span className="ko-etiqueta">{tr("Producto")}</span>
          <span className="ko-etiqueta">{tr("Necesitas")}</span>
          <span className="ko-etiqueta">{tr("Tienes")}</span>
          <span className="ko-etiqueta">{tr("Cubierto")}</span>
          <span className="ko-etiqueta">{tr("Qué te falta montar")}</span>
        </div>
        {x.filas.map((f) => (
          <FilaSostVista key={f.tipo} f={f} esObjetivo={f.tipo === x.objetivo} {...p} />
        ))}
      </div>
      )}
      <h4 className="ko-etiqueta">{tr("Ya lo tienes hecho")}</h4>
      {avisosHangares(x, p.nombrePj)}
      {x.guardados.length === 0 ? (
        <p className="muted">{tr("Nada guardado de esta cadena")}</p>
      ) : p.vista === "tablas" ? (
        <TablaGuardados x={x} nombre={p.nombre} indicePlanetas={p.indicePlanetas} p0table={p.p0table} />
      ) : (
        <div className="ko-rejilla">
          {x.guardados.map((g) => (
            <div key={g.tipo} className="ko-rejilla-fila" style={{ gridTemplateColumns: "minmax(14rem, 1.4fr) minmax(8rem, 0.8fr) minmax(14rem, 1.4fr)" }}>
              <div>
                <div className="ko-rejilla-cosa">
                  <img src={typeIcon(g.tipo, 32)} alt="" width={28} height={28} />
                  <div className="ko-rejilla-nombre">{p.nombre(g.tipo)}</div>
                </div>
              </div>
              <div className="ko-rejilla-valor">
                {fmtSp(g.unidades)} {tr("unidades")}
              </div>
              <div className="ko-rejilla-nota">
                {g.dias != null
                  ? `${tr("Cubre")} ${duracionTexto(g.dias * 24)} ${g.tipo === x.objetivo ? tr("del objetivo") : tr("de lo que pide la cadena")}`
                  : ""}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

const COL_SOST = "minmax(15rem, 1.5fr) minmax(7rem, 0.7fr) minmax(7rem, 0.7fr) minmax(6rem, 0.5fr) minmax(16rem, 1.5fr)";

/** «avanzadas», «básicas», «de alta tecnología» (para el pie de «Fábricas que añadir»). */
function claseCorta(c: ClaseFabrica, n: number): string {
  const uno = n === 1;
  return c === "basica" ? (uno ? tr("básica") : tr("básicas")) : c === "avanzada" ? (uno ? tr("avanzada") : tr("avanzadas")) : tr("de alta tecnología");
}

function FilaSostVista({ f, esObjetivo, ...p }: Props & { f: FilaSostenido; esObjetivo: boolean }) {
  const partes = montarPartes(f);
  return (
    <div className="ko-rejilla-fila" style={{ gridTemplateColumns: COL_SOST }}>
      <div>
        <div className="ko-rejilla-cosa">
          <img src={typeIcon(f.tipo, 32)} alt="" width={28} height={28} />
          <div>
            <div className="ko-rejilla-nombre">{p.nombre(f.tipo)}</div>
            <div className="ko-rejilla-nota">
              P{f.tier}
              {esObjetivo ? ` · ${tr("objetivo")}` : ""}
              {f.clase && f.fabricas != null ? ` · ${fabricasTexto(f.fabricas, f.clase)}` : ""}
              {f.pista ? ` · ${f.pista.tiposPlaneta.map((t) => nombreTipoPlaneta(t, p.p0table)).join(", ")}` : ""}
            </div>
          </div>
        </div>
      </div>
      <div className="ko-rejilla-valor">{fmtCant(f.pideHora)}/h</div>
      <div className="ko-rejilla-valor">{fmtCant(f.tienesHora)}/h</div>
      <div className="ko-rejilla-valor">{fmtPct(f.cubierto)}</div>
      <div>
        <div className="ko-rejilla-valor">
          {partes.join(" · ")}
        </div>
        {f.pista && f.faltaHora > 0 && f.pista.colonias.length > 0 && (
          <div className="ko-rejilla-nota">
            {tr("Ya tienes colonia en")}{" "}
            {f.pista.colonias
              .map((pl) => nombrePlaneta(pl.system_name, pl.planet_id, p.indicePlanetas) ?? `${pl.system_name ?? `#${pl.system_id}`} · ${nombreTipoPlaneta(pl.planet_type, p.p0table)}`)
              .join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}
