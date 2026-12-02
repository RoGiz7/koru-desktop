// Planetología · Planificador, «Quién puede hacerlo · tus personajes» (fase 3B). Carga lo de cada
// personaje y pinta lo que sale de `calcularPersonajes` (src/piPersonajes.ts). No cuenta nada.
//
// En NEUTRO: es un plan, no una avería. Lo único en ámbar es la franja de lo que no se pudo leer.
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getLang, tr } from "./i18n";
import { fmtSp } from "./format";
import { loadJson } from "./staticJson";
import type { Character, Planet, PlanetDetail } from "./types";
import { duracion, ROMANO, type CharSkillState, type SkillTraining } from "./entreno";
import {
  calcularPersonajes,
  SKILL_CENTRO_MANDO,
  SKILL_CONSOLIDACION,
  type Falta,
  type FilaPersonaje,
  type PersonajeEntrada,
  type PiEdificios,
  type Quien,
  type ResultadoPersonajes,
} from "./piPersonajes";

const SCOPE_SKILLS = "esi-skills.read_skills.v1";
const SCOPE_PLANETAS = "esi-planets.manage_planets.v1";

export type Carga = {
  edificios: PiEdificios;
  cat: SkillTraining;
  personajes: PersonajeEntrada[];
  nivelesConExtractor: number[];
  /** Colonias cuyo detalle no se pudo leer: no se sabe si tienen extractor. */
  sinDetalle: number;
};

/** Hasta `n` tareas a la vez (como los hangares): con veinte personajes, no veinte a la vez. */
async function enTandas<T>(items: readonly T[], n: number, f: (x: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (i < items.length) await f(items[i++]);
    }),
  );
}

/** Lo de TODOS los personajes de Koru (no solo los de la vista), una vez al abrir el Planificador.
 *  ★ Las colonias, personaje a personaje con `get_planets`: `get_planets_global` se salta en
 *  silencio al que falla, y aquí el que falla tiene que salir con su motivo (C6). Lo mismo las
 *  skills: `get_skill_states` no devuelve a quien no pudo leer, así que el que falta se nombra. */
export function useCargaPersonajes(characters: readonly Character[], details: ReadonlyMap<string, PlanetDetail>) {
  const [carga, setCarga] = useState<{ ok: Carga } | { error: string } | null>(null);
  const clave = characters.map((c) => c.character_id).join(",");
  useEffect(() => {
    let vivo = true;
    (async () => {
      const [edificios, cat] = await Promise.all([
        loadJson<PiEdificios | null>("/pi_edificios.json", null),
        loadJson<SkillTraining | null>("/skill_training.json", null),
      ]);
      if (!edificios || !cat) {
        if (vivo) setCarga({ error: tr("No se pudieron leer los datos de edificios o de skills (pi_edificios.json, skill_training.json).") });
        return;
      }
      let estados: CharSkillState[] | null = null;
      let errorSkills: string | null = null;
      try {
        estados = await invoke<CharSkillState[]>("get_skill_states");
      } catch (e) {
        errorSkills = String(e);
      }
      const colonias = new Map<number, Planet[] | { error: string }>();
      await enTandas(characters, 3, async (c) => {
        try {
          colonias.set(c.character_id, await invoke<Planet[]>("get_planets", { characterId: c.character_id }));
        } catch (e) {
          colonias.set(c.character_id, { error: String(e) });
        }
      });
      // El detalle de cada colonia, para saber cuáles tienen extractor: el que ya cargó la vista, y
      // el resto se pide (con caché y ETag, barato).
      const niveles: number[] = [];
      let sinDetalle = 0;
      const todas = [...colonias.values()].flatMap((x) => (Array.isArray(x) ? x : [])).filter((p) => p.planet_id > 0);
      await enTandas(todas, 3, async (p) => {
        let d = details.get(`${p.character_id}:${p.planet_id}`) ?? null;
        if (!d) {
          try {
            d = await invoke<PlanetDetail>("get_planet_detail", { characterId: p.character_id, planetId: p.planet_id });
          } catch {
            // No se tapa: cuenta como «sin detalle» y la pantalla lo dice en su franja.
            sinDetalle++;
            return;
          }
        }
        if (d.pins.some((pin) => pin.extractor != null)) niveles.push(p.upgrade_level);
      });
      const porId = new Map((estados ?? []).map((s) => [s.character_id, s]));
      const personajes: PersonajeEntrada[] = characters.map((c) => {
        const s = porId.get(c.character_id) ?? null;
        const col = colonias.get(c.character_id);
        return {
          id: c.character_id,
          nombre: c.name,
          skills: s,
          motivoSkills: s
            ? null
            : errorSkills
              ? `${tr("no se pudieron leer sus skills")} (${errorSkills})`
              : !c.scopes.includes(SCOPE_SKILLS)
                ? tr("sin permiso de skills")
                : tr("no se pudieron leer sus skills"),
          colonias: Array.isArray(col) ? col.length : null,
          motivoPlanetas: Array.isArray(col)
            ? null
            : !c.scopes.includes(SCOPE_PLANETAS)
              ? tr("sin permiso de planetas")
              : `${tr("no se pudieron leer sus colonias")} (${col?.error ?? "?"})`,
        };
      });
      if (vivo) setCarga({ ok: { edificios, cat, personajes, nivelesConExtractor: niveles, sinDetalle } });
    })();
    return () => {
      vivo = false;
    };
    // Una vez al abrir el Planificador (y si cambian los personajes de Koru). `details` no entra: lo
    // que ya cargó la vista solo ahorra peticiones, y si llega más tarde se pide igual.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);
  return carga;
}

/** El nombre de una skill de PI en el idioma de la app (del SDE, vía pi_edificios.json). */
function nombreSkill(ed: PiEdificios, id: number): string {
  const n = ed.skills[String(id)];
  return n ? (getLang() === "en" ? n.en : n.es) : `#${id}`;
}

/** «Ya puede», «No puede llevar más planetas», o lo que le falta con su tiempo. */
function faltaLineas(f: Falta, ed: PiEdificios): { principal: string; nota: string | null } {
  if (f.estado === "puede") return { principal: tr("Ya puede"), nota: null };
  if (f.estado === "noPuede") return { principal: tr("No puede llevar más planetas"), nota: null };
  const pasos = f.pasos.map((p) => `${nombreSkill(ed, p.skill)} ${ROMANO[p.desde] || "0"} → ${ROMANO[p.hasta]}`).join(" · ");
  return {
    principal: pasos,
    nota: f.minutos != null ? `${duracion(f.minutos)} · ${fmtSp(f.sp)} SP` : `${fmtSp(f.sp)} SP · ${tr("sin ritmo")}`,
  };
}

function quienTexto(q: Quien): string {
  if (q.tipo === "yaPueden") return `${tr("Ya pueden")}: ${q.nombres.join(` ${tr("y")} `)}`;
  if (q.tipo === "menosTarda") return `${tr("El que menos tarda")}: ${q.nombre}, ${duracion(q.minutos)}`;
  return tr("Ninguno puede, ni entrenando");
}

const retrato = (id: number) => `https://images.evetech.net/characters/${id}/portrait?size=64`;

type PropsBloque = {
  characters: readonly Character[];
  details: ReadonlyMap<string, PlanetDetail>;
  avanzadas: number | null;
  alta: number | null;
  esP4: boolean;
  /** La MISMA casilla de fábricas que «Por lotes» (misma preferencia): aquí también desde Sostenido. */
  casillaAv: React.ReactNode;
  vista: "visual" | "tablas";
};

const COL = "minmax(12rem, 1.1fr) minmax(13rem, 1.2fr) minmax(8rem, 0.7fr) minmax(11rem, 1fr) minmax(14rem, 1.3fr) minmax(14rem, 1.3fr)";

export function QuienPuede(p: PropsBloque) {
  const carga = useCargaPersonajes(p.characters, p.details);
  const r = useMemo((): { ok: ResultadoPersonajes } | { error: string } | null => {
    if (!carga) return null;
    if ("error" in carga) return carga;
    try {
      return {
        ok: calcularPersonajes({
          edificios: carga.ok.edificios,
          cat: carga.ok.cat,
          personajes: carga.ok.personajes,
          nivelesConExtractor: carga.ok.nivelesConExtractor,
          avanzadas: p.avanzadas,
          alta: p.esP4 ? p.alta : null,
        }),
      };
    } catch (e) {
      return { error: String(e) };
    }
  }, [carga, p.avanzadas, p.alta, p.esP4]);

  return (
    <>
      <h4 className="ko-etiqueta">{tr("Quién puede hacerlo · tus personajes")}</h4>
      {r == null ? (
        <p className="muted">{tr("Leyendo las skills y las colonias de tus personajes…")}</p>
      ) : "error" in r ? (
        <div className="ko-franja ojo">{r.error}</div>
      ) : (
        <Bloque r={r.ok} carga={carga && "ok" in carga ? carga.ok : null} {...p} />
      )}
    </>
  );
}

/** Lo que se pinta con la carga hecha (aparte para poder pintarlo sin cargar: el banco de Node). */
export function Bloque({ r, carga, ...p }: PropsBloque & { r: ResultadoPersonajes; carga: Carga | null }) {
  const ed = carga!.edificios;
  const sinLeer = r.filas.filter((f) => f.datos == null);
  return (
    <>
      {sinLeer.length > 0 && (
        <div className="ko-franja ojo">
          {tr("No se pudo leer todo de")} {fmtSp(sinLeer.length)} {sinLeer.length === 1 ? tr("personaje") : tr("personajes")}:{" "}
          {sinLeer.map((f) => `${f.nombre} (${f.motivos.join(" · ")})`).join(", ")}.
        </div>
      )}
      {carga!.sinDetalle > 0 && (
        <div className="ko-franja ojo">
          {tr("No se pudo leer el detalle de")} {fmtSp(carga!.sinDetalle)} {carga!.sinDetalle === 1 ? tr("colonia") : tr("colonias")}:{" "}
          {tr("el nivel de tus planetas de extracción puede ser más alto.")}
        </div>
      )}
      <div className="pi-plan-casillas">
        {p.casillaAv}
        <div className="small">
          {r.extraccion && (
            <div>
              {tr("Planeta de extracción como los tuyos")}: {tr("centro de mando a nivel")} {r.extraccion.nivel}
            </div>
          )}
          <div>
            {r.fabricas == null
              ? tr("Planeta de fábricas: escribe cuántas avanzadas; sin eso, solo sale el techo de cada uno.")
              : r.fabricas.nivel == null
                ? `${tr("Planeta de fábricas para")} ${casoFabTexto(r)}: ${tr("no caben en un planeta")} (${tr("techo")}: ${r.fabricas.techoNivel5})`
                : `${tr("Planeta de fábricas para")} ${casoFabTexto(r)}: ${tr("centro de mando a nivel")} ${r.fabricas.nivel} (${tr("techo, sin contar enlaces")})`}
          </div>
        </div>
      </div>
      {p.vista === "tablas" ? (
        <TablaPersonajes r={r} ed={ed} />
      ) : (
        <div className="ko-rejilla">
          <div className="ko-rejilla-fila cab" style={{ gridTemplateColumns: COL }}>
            <span className="ko-etiqueta">{tr("Personaje")}</span>
            <span className="ko-etiqueta">{tr("Skills")}</span>
            <span className="ko-etiqueta">{tr("Planetas")}</span>
            <span className="ko-etiqueta">{tr("Centro de mando")}</span>
            <span className="ko-etiqueta">{tr("Extracción")}</span>
            <span className="ko-etiqueta">{tr("Fábricas")}</span>
          </div>
          {r.filas.map((f) => (
            <FilaVisual key={f.id} f={f} ed={ed} r={r} />
          ))}
        </div>
      )}
      <div className="small" style={{ marginTop: "0.5rem" }}>
        {r.quien.extraccion && (
          <div>
            {tr("Planeta de extracción")} · {quienTexto(r.quien.extraccion)}
          </div>
        )}
        {r.quien.fabricas && (
          <div>
            {tr("Planeta de fábricas")} · {quienTexto(r.quien.fabricas)}
          </div>
        )}
      </div>
      <p className="muted small">
        {tr("El tiempo, con la cuenta de Estudios (estimado si el personaje no está entrenando nada). No cuenta el tope de los clones alfa.")}
      </p>
    </>
  );
}

function casoFabTexto(r: ResultadoPersonajes): string {
  const f = r.fabricas!;
  const av = `${fmtSp(f.avanzadas)} ${f.avanzadas === 1 ? tr("avanzada") : tr("avanzadas")}`;
  return f.alta > 0 ? `${av} ${tr("y")} ${fmtSp(f.alta)} ${tr("de alta tecnología")}` : av;
}

/** «Consolidación interplanetaria IV · Actualizaciones del centro de mando III». */
function skillsTexto(f: FilaPersonaje, ed: PiEdificios): string {
  const d = f.datos!;
  return `${nombreSkill(ed, SKILL_CONSOLIDACION)} ${ROMANO[d.consolidacion] || "0"} · ${nombreSkill(ed, SKILL_CENTRO_MANDO)} ${ROMANO[d.centroMando] || "0"}`;
}

/** «3 de 5 · 2 libres». */
function planetasTexto(f: FilaPersonaje): string {
  const d = f.datos!;
  return `${d.usados} ${tr("de")} ${d.posibles} · ${d.libres} ${d.libres === 1 ? tr("libre") : tr("libres")}`;
}

/** «nivel 4 · caben hasta 23 avanzadas». */
function centroTexto(f: FilaPersonaje): string {
  const d = f.datos!;
  return `${tr("nivel")} ${d.centroMando} · ${tr("caben hasta")} ${d.techoAvanzadas} ${tr("avanzadas")}`;
}

function CeldaCaso({ x, ed }: { x: Falta | null; ed: PiEdificios }) {
  if (!x) return <div className="ko-rejilla-nota">—</div>;
  const l = faltaLineas(x, ed);
  return (
    <div>
      <div className="ko-rejilla-valor">{l.principal}</div>
      {l.nota && <div className="ko-rejilla-nota">{l.nota}</div>}
    </div>
  );
}

function FilaVisual({ f, ed }: { f: FilaPersonaje; ed: PiEdificios; r: ResultadoPersonajes }) {
  const cosa = (
    <div>
      <div className="ko-rejilla-cosa">
        <img className="plan-cara" src={retrato(f.id)} alt="" />
        <div className="ko-rejilla-nombre">{f.nombre}</div>
      </div>
    </div>
  );
  if (!f.datos)
    return (
      <div className="ko-rejilla-fila" style={{ gridTemplateColumns: COL }}>
        {cosa}
        <div className="ko-rejilla-nota" style={{ gridColumn: "2 / -1" }}>
          {f.motivos.join(" · ")}
        </div>
      </div>
    );
  const d = f.datos;
  return (
    <div className="ko-rejilla-fila" style={{ gridTemplateColumns: COL }}>
      {cosa}
      <div>
        <div className="ko-rejilla-valor">{Math.round(d.porcentaje * 100)} %</div>
        <div className="ko-rejilla-nota">{skillsTexto(f, ed)}</div>
      </div>
      <div className="ko-rejilla-valor">{planetasTexto(f)}</div>
      <div className="ko-rejilla-valor">{centroTexto(f)}</div>
      <CeldaCaso x={f.extraccion} ed={ed} />
      <CeldaCaso x={f.fabricas} ed={ed} />
    </div>
  );
}

function TablaPersonajes({ r, ed }: { r: ResultadoPersonajes; ed: PiEdificios }) {
  const caso = (x: Falta | null) => {
    if (!x) return "—";
    const l = faltaLineas(x, ed);
    return l.nota ? `${l.principal} · ${l.nota}` : l.principal;
  };
  return (
    <div className="ko-rejilla-tabla">
      <table className="km-table">
        <thead>
          <tr>
            <th>{tr("Personaje")}</th>
            <th className="num">%</th>
            <th>{tr("Skills")}</th>
            <th>{tr("Planetas")}</th>
            <th>{tr("Centro de mando")}</th>
            <th>{tr("Extracción")}</th>
            <th>{tr("Fábricas")}</th>
          </tr>
        </thead>
        <tbody>
          {r.filas.map((f) => (
            <tr key={f.id}>
              <td>
                <span className="ko-rejilla-cosa">
                  <img className="plan-cara" src={retrato(f.id)} alt="" />
                  {f.nombre}
                </span>
              </td>
              {f.datos ? (
                <>
                  <td className="num">{Math.round(f.datos.porcentaje * 100)} %</td>
                  <td>{skillsTexto(f, ed)}</td>
                  <td>{planetasTexto(f)}</td>
                  <td>{centroTexto(f)}</td>
                  <td>{caso(f.extraccion)}</td>
                  <td>{caso(f.fabricas)}</td>
                </>
              ) : (
                <td colSpan={6} className="muted">
                  {f.motivos.join(" · ")}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
