// Planetología · Posible (tablero C del boceto): pinta lo que sale de `calcularPosible`
// (src/piPosible.ts). No cuenta nada. Cifras y avisos comunes a Visual y Tablas; debajo, una u otra
// según `koru-pi-vista`, el mismo selector que Producción.
//
// ⚠️ Corrige al boceto en dos sitios (brief de la fase 2): «a falta de uno» va agrupado POR EL
//   INSUMO QUE FALTA, no una fila por producto (con datos reales eran quince filas, y lo que decide
//   es qué insumo nuevo abre más); y «Guardado» es un valor en ISK, no una suma de unidades (unidades
//   de P1 y de P4 no se suman).
import { tr } from "./i18n";
import { fmtIsk, fmtSp, typeIcon } from "./format";
import type { Character } from "./types";
import { Kpi } from "./charts";
import { fmtCant, nombreTipoPlaneta, type P0Planets } from "./piComun";
import { nombrePlaneta } from "./planetas";
import type { CandidatoB, CompletoA, FalloHangar, GrupoFaltaUno, PistaA, ResultadoPosible } from "./piPosible";
import { usePref } from "./usePref";
import { PiPosibleTablas } from "./piPosibleTablas";

type VistaPi = "visual" | "tablas";
const esVista = (v: unknown): v is VistaPi => v === "visual" || v === "tablas";

/** Lo que se dice de un valor: ISK/día o ISK, «—» si falta un precio (nunca 0). */
export function valorTexto(v: number | null, preciosError: string | null, unidad: string): string {
  if (preciosError) return "—";
  return v == null ? `— (${tr("sin precio")})` : `${fmtIsk(v)} ${unidad}`;
}

/** Cuánto dura algo: hasta 48 h, en horas («41 h»); por encima, en días enteros hacia abajo («571
 *  días»). Con hangares de cientos de miles de unidades salía «13.709 h», que no se lee. Hacia abajo
 *  porque es lo que te da para seguro: 49 h son 2 días, no 3. */
export function duracionTexto(horas: number): string {
  if (horas <= 48) return `${fmtCant(horas)} h`;
  return `${fmtSp(Math.floor(horas / 24))} ${tr("días")}`;
}

/** «500 en planetas · 120 en hangares», «todo en planetas» o «todo en hangares». */
export function partido(enPlanetas: number, enHangares: number): string {
  if (enHangares === 0) return tr("todo en planetas");
  if (enPlanetas === 0) return tr("todo en hangares");
  return `${fmtSp(enPlanetas)} ${tr("en planetas")} · ${fmtSp(enHangares)} ${tr("en hangares")}`;
}

/** La pista de un insumo que falta (A7), en una línea. Sin prometer que quepa. */
export function pistaTexto(
  p: PistaA,
  nombre: (t: number) => string,
  indicePlanetas: ReadonlyMap<number, number> | null,
  p0table: P0Planets | null,
): string {
  if (p.clase === "gastas")
    return p.en.length > 0 ? `${tr("Lo gastas todo en")} ${p.en.map(nombre).join(", ")}` : tr("Lo gastas todo");
  if (p.clase === "fabrica") return `${tr("Se fabrica con")} ${p.insumos.map(nombre).join(", ")}`;
  const tipos = p.tiposPlaneta.map((t) => nombreTipoPlaneta(t, p0table)).join(", ");
  let s = `${tr("Sale de")} ${nombre(p.p0)} · ${tr("en planetas")} ${tipos}`;
  if (p.colonias.length > 0)
    s += `. ${tr("Ya tienes colonia en")} ${p.colonias
      .map((pl) => nombrePlaneta(pl.system_name, pl.planet_id, indicePlanetas) ?? `${pl.system_name ?? `#${pl.system_id}`} · ${nombreTipoPlaneta(pl.planet_type, p0table)}`)
      .join(", ")}`;
  return s;
}

/** Los avisos de los hangares (Posible B7, Planificador L10) y si están cargando. Una sola franja
 *  ámbar por motivo. Recibe solo lo de los hangares: lo usan las dos pestañas. */
export function avisosHangares(
  h: { fallos: readonly FalloHangar[]; hangaresCargando: boolean },
  nombrePj: (id: number) => string,
) {
  const permiso = h.fallos.filter((f) => f.motivo === "permiso");
  const noLeidos = h.fallos.filter((f) => f.motivo !== "permiso");
  return (
    <>
      {noLeidos.length > 0 && (
        <div className="ko-franja ojo">
          {tr("No se pudieron leer los hangares de")} {fmtSp(noLeidos.length)}{" "}
          {noLeidos.length === 1 ? tr("personaje") : tr("personajes")}: {tr("lo guardado puede ser más")} (
          {noLeidos.map((f) => nombrePj(f.personaje)).join(", ")}).
        </div>
      )}
      {permiso.length > 0 && (
        <div className="ko-franja ojo">
          {permiso.length === 1
            ? `${tr("A 1 personaje le falta el permiso de assets")} (${nombrePj(permiso[0].personaje)}).`
            : `${tr("A")} ${fmtSp(permiso.length)} ${tr("personajes les falta el permiso de assets")} (${permiso.map((f) => nombrePj(f.personaje)).join(", ")}).`}
        </div>
      )}
      {h.hangaresCargando && <p className="muted small">{tr("Leyendo tus hangares…")}</p>}
    </>
  );
}

function Icono({ tid, peq }: { tid: number; peq?: boolean }) {
  const px = peq ? 20 : 28;
  return <img src={typeIcon(tid, 32)} alt="" width={px} height={px} />;
}

export function PiPosibleVista({
  r,
  nombre,
  characters,
  indicePlanetas,
  precios,
  preciosError,
  p0table,
}: {
  r: ResultadoPosible;
  nombre: (t: number) => string;
  characters: Character[];
  indicePlanetas: ReadonlyMap<number, number> | null;
  /** Solo para decir de cuántos guardados falta el precio: la cuenta ya los tiene. */
  precios: ReadonlyMap<number, number>;
  preciosError: string | null;
  /** Para el nombre de los tipos de planeta de la pista. */
  p0table: P0Planets | null;
}) {
  // La MISMA clave que Producción: quien elige Tablas, la ve en las dos pestañas.
  const [vista, setVista] = usePref<VistaPi>("koru-pi-vista", "visual", esVista);
  const nombres = new Map(characters.map((c) => [c.character_id, c.name]));
  const nombrePj = (id: number) => nombres.get(id) ?? `#${id}`;
  const abreFaltaUno = r.faltaUno.reduce((s, g) => s + g.productos.length, 0);
  const g = r.guardado;
  const sinPrecio = g.porTipo.filter((t) => !precios.has(t.tipo)).length;
  const columnas = "minmax(13rem, 1fr) minmax(14rem, 1.3fr) minmax(14rem, 1.3fr)";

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
      <div className="kpis">
        <Kpi
          label={tr("A tiro con lo que te sobra")}
          value={fmtSp(r.completos.length)}
          pie={`${tr("y")} ${fmtSp(abreFaltaUno)} ${tr("a falta de un insumo")}`}
        />
        <Kpi
          label={tr("Te sobra cada hora")}
          value={fmtSp(r.sobran.length)}
          pie={
            r.sobran.length > 0 && r.sobran.length <= 2
              ? r.sobran.map((s) => nombre(s.tipo)).join(` ${tr("y")} `)
              : r.sobran.length === 1
                ? tr("producto")
                : tr("productos")
          }
        />
        <Kpi label={tr("A tiro con lo guardado")} value={fmtSp(g.candidatos.length)} pie={tr("Cantidad finita")} />
        <Kpi
          label={tr("Guardado")}
          value={preciosError ? "—" : `${fmtIsk(g.valor)} ISK`}
          pie={
            preciosError
              ? tr("No se pudieron cargar los precios")
              : `${fmtSp(g.porTipo.length)} ${g.porTipo.length === 1 ? tr("producto") : tr("productos")} · ${tr("planetas y hangares")}${sinPrecio > 0 ? ` · ${tr("falta el precio de")} ${fmtSp(sinPrecio)}` : ""}`
          }
        />
      </div>

      {vista === "tablas" ? (
        <PiPosibleTablas
          r={r}
          nombre={nombre}
          nombrePj={nombrePj}
          indicePlanetas={indicePlanetas}
          preciosError={preciosError}
          p0table={p0table}
        />
      ) : (
        <>
          {/* ---- A ---- */}
          <h4 className="ko-etiqueta">{tr("Con lo que te sobra cada hora")}</h4>
          {r.sobran.length === 0 ? (
            <p className="muted">{tr("No te sobra nada del P1 en adelante")}</p>
          ) : (
            <>
              <p className="muted small">
                {tr("Cada uno, con todo tu excedente: es esto o lo otro, no se suman.")}
              </p>
              {r.completos.length > 0 && (
                <div className="ko-rejilla">
                  <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: columnas }}>
                    <span className="ko-etiqueta">{tr("Podrías fabricar")}</span>
                    <span className="ko-etiqueta">{tr("Necesita")}</span>
                    <span className="ko-etiqueta">{tr("Te da para")}</span>
                  </div>
                  {r.completos.map((c) => (
                    <FilaCompleto key={c.esquemaId} c={c} nombre={nombre} columnas={columnas} preciosError={preciosError} />
                  ))}
                </div>
              )}
              {r.faltaUno.length > 0 && (
                <div className="ko-rejilla">
                  <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: "minmax(16rem, 1.2fr) minmax(16rem, 1.6fr)" }}>
                    <span className="ko-etiqueta">{tr("A falta de un insumo")}</span>
                    <span className="ko-etiqueta">{tr("Abriría")}</span>
                  </div>
                  {r.faltaUno.map((gr) => (
                    <FilaFaltaUno key={gr.insumo} g={gr} nombre={nombre} indicePlanetas={indicePlanetas} p0table={p0table} />
                  ))}
                </div>
              )}
              {r.faltaDosOMas > 0 && (
                <p className="muted small">
                  {tr("y")} {fmtSp(r.faltaDosOMas)} {tr("más a los que les faltan dos insumos")}
                </p>
              )}
            </>
          )}

          {/* ---- B ---- */}
          <h4 className="ko-etiqueta">{tr("Con lo que tienes guardado")}</h4>
          <p className="muted small">
            {tr("Lo de cada planeta es de la última vez que abriste la colonia en el juego; lo de los hangares, de la última lectura de tus assets.")}
          </p>
          {avisosHangares(r.guardado, nombrePj)}
          {g.candidatos.length === 0 ? (
            <p className="muted">{tr("Con lo guardado no llega a un ciclo de nada")}</p>
          ) : (
            <div className="ko-rejilla">
              <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: columnas }}>
                <span className="ko-etiqueta">{tr("Podrías fabricar")}</span>
                <span className="ko-etiqueta">{tr("Con lo guardado")}</span>
                <span className="ko-etiqueta">{tr("Te da para")}</span>
              </div>
              {g.candidatos.map((c) => (
                <FilaGuardado key={c.esquemaId} c={c} nombre={nombre} columnas={columnas} preciosError={preciosError} />
              ))}
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Lo fabricado y lo que valen sus insumos, las dos, sin restar (no sabemos impuestos de aduana ni
 *  transporte, así que no es un beneficio). Sin ningún precio, «Sin precio» a secas. */
function LineaValor({
  fabricado,
  insumos,
  unidad,
  preciosError,
}: {
  fabricado: number | null;
  insumos: number | null;
  unidad: string;
  preciosError: string | null;
}) {
  if (preciosError) return null;
  if (fabricado == null && insumos == null) return <div className="ko-rejilla-nota">{tr("Sin precio")}</div>;
  return (
    <div className="ko-rejilla-nota">
      {tr("Valdría")} {valorTexto(fabricado, null, unidad)} · {tr("sus insumos")} {valorTexto(insumos, null, unidad)} ({tr("precio medio")})
    </div>
  );
}

/** La primera celda de una fila. ⚠️ Envuelta en un `<div>`: `.ko-rejilla-cosa` como hija DIRECTA
 *  de `.ko-rejilla-fila` hereda el `flex-direction: column` de `.ko-rejilla-fila > *`, y salía el
 *  icono encima, el texto centrado y cada fila empezando en una x distinta (visto el 02-12). */
function Producto({ tid, nombre, tier, salida }: { tid: number; nombre: string; tier: number; salida: number }) {
  return (
    <div>
      <div className="ko-rejilla-cosa">
        <Icono tid={tid} />
        <div>
          <div className="ko-rejilla-nombre">{nombre}</div>
          <div className="ko-rejilla-nota">
            P{tier} · {fmtSp(salida)} {tr("por ciclo")}
          </div>
        </div>
      </div>
    </div>
  );
}

function FilaCompleto({
  c,
  nombre,
  columnas,
  preciosError,
}: {
  c: CompletoA;
  nombre: (t: number) => string;
  columnas: string;
  preciosError: string | null;
}) {
  return (
    <div className="ko-rejilla-fila" style={{ gridTemplateColumns: columnas }}>
      <Producto tid={c.producto} nombre={nombre(c.producto)} tier={c.tier} salida={c.salidaCiclo} />
      <div>
        {c.insumos.map((i) => (
          <div key={i.tipo} className="ko-rejilla-cosa">
            <Icono tid={i.tipo} peq />
            <div>
              <div className="ko-rejilla-nombre">{nombre(i.tipo)}</div>
              <div className="ko-rejilla-nota">
                {tr("Te sobran")} {fmtCant(i.sobraHora)}/h · {tr("pide")} {fmtCant(i.pideHora)}/h
              </div>
            </div>
          </div>
        ))}
      </div>
      <div>
        <div className="ko-rejilla-valor">
          {tr("Te da para")} {fmtSp(c.fabricas)} {c.fabricas === 1 ? tr("fábrica") : tr("fábricas")} · {fmtCant(c.productoHora)}/h
        </div>
        <div className="ko-rejilla-nota">
          {tr("Manda")} {nombre(c.manda)}
        </div>
        <LineaValor fabricado={c.valorDia} insumos={c.valorInsumosDia} unidad={`ISK/${tr("día")}`} preciosError={preciosError} />
      </div>
    </div>
  );
}

function FilaFaltaUno({
  g,
  nombre,
  indicePlanetas,
  p0table,
}: {
  g: GrupoFaltaUno;
  nombre: (t: number) => string;
  indicePlanetas: ReadonlyMap<number, number> | null;
  p0table: P0Planets | null;
}) {
  return (
    <div className="ko-rejilla-fila" style={{ gridTemplateColumns: "minmax(16rem, 1.2fr) minmax(16rem, 1.6fr)" }}>
      {/* En un <div>: ver la trampa en `Producto`. */}
      <div>
        <div className="ko-rejilla-cosa">
          <Icono tid={g.insumo} />
          <div>
            <div className="ko-rejilla-nombre">
              {tr("Con")} {nombre(g.insumo)} {tr("abrirías")} {fmtSp(g.productos.length)}
            </div>
            <div className="ko-rejilla-nota">{g.motivo === "gastasTodo" ? tr("Lo gastas todo") : tr("No lo produces")}</div>
            <div className="ko-rejilla-nota">{pistaTexto(g.pista, nombre, indicePlanetas, p0table)}</div>
          </div>
        </div>
      </div>
      <div>
        {g.productos.map((p) => (
          <div key={p.esquemaId} className="ko-rejilla-cosa">
            <Icono tid={p.producto} peq />
            <div>
              <div className="ko-rejilla-nombre">
                {nombre(p.producto)} <span className="muted small">P{p.tier}</span>
              </div>
              <div className="ko-rejilla-nota">
                {tr("ya te sobra")} {p.yaSobran.map(nombre).join(", ")}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function FilaGuardado({
  c,
  nombre,
  columnas,
  preciosError,
}: {
  c: CandidatoB;
  nombre: (t: number) => string;
  columnas: string;
  preciosError: string | null;
}) {
  return (
    <div className="ko-rejilla-fila" style={{ gridTemplateColumns: columnas }}>
      <Producto tid={c.producto} nombre={nombre(c.producto)} tier={c.tier} salida={c.salidaCiclo} />
      <div>
        {c.insumos.map((i) => (
          <div key={i.tipo} className="ko-rejilla-cosa">
            <Icono tid={i.tipo} peq />
            <div>
              <div className="ko-rejilla-nombre">
                {nombre(i.tipo)} · {fmtSp(i.enPlanetas + i.enHangares)}
              </div>
              <div className="ko-rejilla-nota">{partido(i.enPlanetas, i.enHangares)}</div>
            </div>
          </div>
        ))}
      </div>
      <div>
        <div className="ko-rejilla-valor">
          {fmtSp(c.ciclos)} {c.ciclos === 1 ? tr("ciclo") : tr("ciclos")} · {fmtSp(c.unidades)} {tr("unidades")}
        </div>
        <div className="ko-rejilla-nota">
          {duracionTexto(c.horasUnaFabrica)} {tr("de una fábrica")} · {tr("manda")} {nombre(c.manda)}, {tr("que se acaba antes")}
        </div>
        <LineaValor fabricado={c.valor} insumos={c.valorInsumos} unidad="ISK" preciosError={preciosError} />
        {c.usaGuardadoQueAlimenta.length > 0 && (
          <div className="ko-rejilla-nota ko-ojo">
            {tr("Usaría guardado que hoy alimenta a tus fábricas")} ({c.usaGuardadoQueAlimenta.map(nombre).join(", ")})
          </div>
        )}
      </div>
    </div>
  );
}
