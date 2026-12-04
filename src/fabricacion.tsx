// Fabricación — fase 1 (brief-fabricacion-1, 04-12): la sección nueva con la pestaña «Plan».
//
// Aquí solo se CARGA: pedidos, catálogos, fichas, planos, vías, trabajos en marcha, skills y el
// stock personaje a personaje. La cuenta es `fabPlan` (src/fabPlan.ts) y la pintura,
// `FabPlanVista` (src/fabPlanVista.tsx). Plan de producción (pedidos.tsx) sigue como estaba: esta
// sección vive aparte hasta que lo cubra entero.
//
// ⚠️ Lo que no se pudo leer NO es un cero. Un personaje sin permiso de assets, uno cuya lectura
//   falla y uno cuya foto llega incompleta salen APARTE, en la franja ámbar, y el plan cuenta sin
//   ellos diciéndolo. Antes de esta fase el stock de Pedidos daba 0 en silencio cuando la lectura
//   fallaba (`.catch(() => setStockRows([]))`): «te falta todo» con el hangar lleno.
import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { tr, getLang } from "./i18n";
import { loadJson } from "./staticJson";
import { loadNewEden } from "./neweden";
import { usePref } from "./usePref";
import { esFaltaPermiso } from "./errores";
import { makeBonosFor, makeTimeFor, planoPorProducto, ADV_INDUSTRY_SKILL, INDUSTRY_SKILL, REACTIONS_SKILL } from "./fabCuenta.ts";
import type { BpIndustry, BpTree, IndustryRigs, Facility } from "./fabCuenta.ts";
import { formulaPorProducto, makeReactBonosFor } from "./fabReaccion.ts";
import { repartirStock, type FabStockFila } from "./fabStock.ts";
import { fabPlan, type FabPlanResult } from "./fabPlan.ts";
import type { OwnedBp, ProductionOrder, WipEntry } from "./pedidosPlan";
import type { Tab } from "./constants";
import type { Blueprint, Character } from "./types";
import { FabPlanVista } from "./fabPlanVista";
import { FabEnMarchaVista } from "./fabEnMarchaVista";
import { FabPosibleVista } from "./fabPosibleVista";
import { FranjaHangares, VISTA_KEY, esVista, type VistaFab } from "./fabPlanComun";
import { ADV_MASS_PRODUCTION, MASS_PRODUCTION } from "./pedidosCalendario";
import { ADV_MASS_REACTIONS, MASS_REACTIONS, calcularRanuras, trabajosDeWip } from "./fabRanuras.ts";
import { calcularEnMarcha } from "./fabEnMarcha.ts";
import { calcularPosible } from "./fabPosible.ts";
import { calendarioDelPlan } from "./fabCalendario.ts";
import { argsAsignar, nombrePedido, pedidosQueRompen, productosPedibles } from "./fabPedidos.ts";
import type { PedidosApi } from "./fabPlanVista";

/** Un job sin entregar, tal como lo devuelve `orders_wip` (el mismo que usa Plan de producción). */
type WipJob = {
  job_id: number;
  character_id: number;
  activity_id: number;
  product_type_id: number | null;
  blueprint_type_id: number;
  runs: number;
  status: string | null;
  end_date: string | null;
  completed_date: string | null;
};
type MType = { i: number; n: string; g: number };
export type CharSkills = { character_id: number; name: string; levels: Record<number, number> };

/** Un personaje cuyo stock NO entra en el plan, y por qué. */
export type FalloStock = { personaje: number; motivo: "permiso" | "error" | "incompleta"; detalle?: string };

/** La misma clave que Industria y Plan de producción: la ficha de fabricar es una preferencia
 *  común, y si ya calculas en un Sotiyo allí, aquí empiezas en el mismo. */
const PICK_KEY = "koru_bom_facility";
/** La ficha de REACCIONAR: clave nueva, solo de esta sección. */
const REACTOR_KEY = "koru_fab_reactor";
const ASSETS_SCOPE = "esi-assets.read_assets.v1";
/** Cuántos personajes a la vez (como Planetología): ESI va a su ritmo y nueve de golpe no lo acortan. */
const HANGARES_A_LA_VEZ = 3;

type PestanaFab = "marcha" | "posible" | "plan";
const esPestana = (v: unknown): v is PestanaFab => v === "marcha" || v === "posible" || v === "plan";
/** La MISMA clave que Plan de producción: trocear es una preferencia, no de una pantalla. 0 = no. */
const TROZO_KEY = "koru_ped_trozo";
const esTrozo = (v: unknown): v is number => typeof v === "number" && v >= 0;

const esId = (v: unknown): v is number => typeof v === "number" && v >= 0;
const esIdOAuto = (v: unknown): v is number => typeof v === "number" && v >= -1;

export function FabricacionSection({
  subject,
  onIr,
  onDonde,
}: {
  subject: number | "global";
  onIr: (t: Tab) => void;
  /** Abrir Assets buscando ese nombre: «Ver dónde está» (como «Ver dónde» en Plan de producción). */
  onDonde: (nombre: string) => void;
}) {
  const es = getLang() === "es";
  // Se abre en la última pestaña usada; la primera vez, en Plan.
  const [pestana, setPestana] = usePref<PestanaFab>("koru-fab-pestana", "plan", esPestana);
  const [chunkH, setChunkH] = usePref<number>(TROZO_KEY, 24, esTrozo);
  // ⚠️ Visual / Tablas se guarda AQUÍ y baja a las pestañas, no en cada una: Plan se queda montado
  // (oculto) al cambiar de pestaña, y con su propio usePref seguiría con el valor de cuando se montó
  // después de cambiarlo en En marcha.
  const [vista, setVista] = usePref<VistaFab>(VISTA_KEY, "visual", esVista);
  /** Abrir una pieza en Plan desde Posible: el número cambia en cada petición. */
  const [abrirEnPlan, setAbrirEnPlan] = useState<{ tid: number; orderId: number | null; n: number } | null>(null);
  // 0 = sin ficha. Se guardan como número (usePref): la clave de fabricar la comparten Industria y
  // Pedidos, que la escriben como texto («123»); JSON.parse de «123» es el número 123, así que se
  // leen igual en los tres sitios.
  const [pickFab, setPickFab] = usePref<number>(PICK_KEY, 0, esId);
  // -1 = nunca elegido: con UNA sola ficha con reactor, se elige sola. Elegir «— sin reactor —»
  // guarda 0, y entonces se respeta (si no, con una sola ficha no habría forma de quitarla).
  const [pickReactor, setPickReactor] = usePref<number>(REACTOR_KEY, -1, esIdOAuto);

  const [errores, setErrores] = useState<string[]>([]);
  const fallo = (que: string) => (e: unknown) => {
    console.error(que, e);
    setErrores((xs) => [...xs, `${que}: ${String(e)}`]);
  };

  const [orders, setOrders] = useState<ProductionOrder[] | null>(null);
  const [ind, setInd] = useState<BpIndustry | null>(null);
  const [tree, setTree] = useState<BpTree | null | undefined>(undefined);
  const [ir, setIr] = useState<IndustryRigs | null | undefined>(undefined);
  const [names, setNames] = useState<Map<number, string> | null>(null);
  const [grupos, setGrupos] = useState<Map<number, number>>(new Map());
  const [skillNames, setSkillNames] = useState<Record<string, string>>({});
  const [vols, setVols] = useState<Map<number, number>>(new Map());
  const [sys, setSys] = useState<{ id: number; s: number }[] | null>(null);
  const [facs, setFacs] = useState<Facility[] | null>(null);
  const [vias, setVias] = useState<Map<number, string> | null>(null);
  const [wipJobs, setWipJobs] = useState<WipJob[] | null>(null);
  const [asignados, setAsignados] = useState<Map<number, number> | null>(null);
  const [personajes, setPersonajes] = useState<Character[] | null>(null);
  const [bps, setBps] = useState<Blueprint[] | null>(null);
  const [skills, setSkills] = useState<CharSkills[] | null>(null);
  const [ahora, setAhora] = useState(() => Date.now());

  // ---- Fase 4a: los pedidos y la asignación de trabajos se escriben desde aquí, con los MISMOS
  // comandos que Plan de producción (order_save, order_delete, order_job_set) y en las mismas tablas.
  // Solo se escribe cuando el piloto guarda, cambia, borra o asigna: abrir la sección no toca nada.
  /** La lista de pedidos no se pudo leer: «No hay pedidos activos» sería mentira. */
  const [pedidosNoLeidos, setPedidosNoLeidos] = useState(false);
  const recargarPedidos = () =>
    invoke<ProductionOrder[]>("orders_list")
      .then((r) => {
        setOrders(r);
        setPedidosNoLeidos(false);
      })
      .catch((e) => {
        fallo("orders_list")(e);
        setPedidosNoLeidos(true);
      });
  const recargarAsignados = () =>
    invoke<[number, number][]>("order_jobs_list")
      .then((r) => setAsignados(new Map(r)))
      .catch(fallo("order_jobs_list"));
  /** Lo último que NO se pudo guardar. Aparte de «No se pudo leer»: lo que no se guardó no está en
   *  la base, y quien lo escribió tiene que saberlo aunque la lectura vaya bien. */
  const [errorGuardar, setErrorGuardar] = useState("");
  const [ocupado, setOcupado] = useState(false);
  async function escribir<T>(que: string, f: () => Promise<T>): Promise<{ ok: true; v: T } | { ok: false }> {
    setOcupado(true);
    try {
      const v = await f();
      setErrorGuardar("");
      return { ok: true, v };
    } catch (e) {
      console.error(que, e);
      setErrorGuardar(`${que}: ${String(e)}`);
      return { ok: false };
    } finally {
      setOcupado(false);
    }
  }
  async function guardarPedido(o: ProductionOrder): Promise<number | null> {
    const r = await escribir("order_save", () => invoke<number>("order_save", { order: o }));
    if (!r.ok) return null;
    await recargarPedidos();
    return r.v;
  }
  async function borrarPedido(o: ProductionOrder): Promise<boolean> {
    if (o.id == null) return false;
    const r = await escribir("order_delete", () => invoke("order_delete", { id: o.id }));
    if (!r.ok) return false;
    // Rust borra también sus asignaciones: esos trabajos vuelven a automático.
    await Promise.all([recargarPedidos(), recargarAsignados()]);
    return true;
  }
  /** De qué pedido es un trabajo (En marcha). `valor`: «auto», «0» o el id del pedido. Tras guardar
   *  se releen las asignaciones, y el plan (que las usa) se rehace solo. */
  async function asignarTrabajo(jobId: number, valor: string): Promise<boolean> {
    const r = await escribir("order_job_set", () => invoke("order_job_set", argsAsignar(jobId, valor)));
    if (!r.ok) return false;
    await recargarAsignados();
    return true;
  }

  useEffect(() => {
    void recargarPedidos();
    loadJson<BpIndustry | null>("/bp_industry.json", null).then((d) => {
      // ⚠️ loadJson cae a su valor por defecto si el fichero no se lee: con `{}` el plan saldría
      // vacío como si no hubiera nada que fabricar. Con null se dice.
      if (d == null || Object.keys(d).length === 0) fallo("bp_industry.json")("vacío");
      else setInd(d);
    });
    loadJson<BpTree | null>("/bp_tree.json", null).then(setTree);
    loadJson<IndustryRigs | null>("/industry_rigs.json", null).then(setIr);
    loadJson<MType[]>("/market_types.json", []).then((m) => {
      if (m.length === 0) fallo("market_types.json")("vacío");
      setNames(new Map(m.map((t) => [t.i, t.n])));
      setGrupos(new Map(m.map((t) => [t.i, t.g])));
    });
    loadJson<Record<string, string>>("/skill_names.json", {}).then(setSkillNames);
    // Los m³ de «Comprar» y de «Hay que mover». Sin el fichero, «—» en esas columnas, no un 0.
    loadJson<Record<string, number> | null>("/type_volumes.json", null).then((d) => {
      if (d == null) fallo("type_volumes.json")("vacío");
      else setVols(new Map(Object.entries(d).map(([k, v]) => [Number(k), v])));
    });
    loadNewEden()
      .then((d) => setSys(d.systems))
      .catch((e) => {
        fallo("neweden.json")(e);
        setSys([]);
      });
    invoke<Facility[]>("facility_list").then(setFacs).catch((e) => {
      fallo("facility_list")(e);
      setFacs([]);
    });
    invoke<[number, string][]>("sourcing_list")
      .then((r) => setVias(new Map(r)))
      .catch(fallo("sourcing_list"));
    void recargarAsignados();
    invoke<Character[]>("list_characters").then(setPersonajes).catch(fallo("list_characters"));
    // Los trabajos en marcha: al entrar y cada 5 minutos (el auto_sync los refresca cada 30).
    let vivo = true;
    const cargarWip = () =>
      invoke<WipJob[]>("orders_wip")
        .then((r) => {
          if (!vivo) return;
          setWipJobs(r);
          setAhora(Date.now());
        })
        .catch(fallo("orders_wip"));
    void cargarWip();
    const t = window.setInterval(cargarWip, 5 * 60 * 1000);
    return () => {
      vivo = false;
      window.clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tus planos: en Global, los de todos tus personajes.
  useEffect(() => {
    setBps(null);
    const b =
      subject === "global"
        ? invoke<Blueprint[]>("get_blueprints_global")
        : invoke<Blueprint[]>("get_blueprints", { characterId: subject });
    b.then(setBps).catch(fallo("get_blueprints"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject]);

  // Las skills que pide CUALQUIER plano o fórmula del catálogo, más las de velocidad. Una sola
  // lectura: el plan cambia al elegir una vía, y las skills no deberían releerse por eso.
  const skillIds = useMemo(() => {
    if (!ind) return "";
    // ⚠️ Y las de RANURA (fase 3): sin ellas, todo personaje saldría con una sola ranura de cada clase.
    const s = new Set<number>([INDUSTRY_SKILL, ADV_INDUSTRY_SKILL, REACTIONS_SKILL, MASS_PRODUCTION, ADV_MASS_PRODUCTION, MASS_REACTIONS, ADV_MASS_REACTIONS]);
    for (const v of Object.values(ind)) {
      for (const [sk] of v.m?.sk ?? []) s.add(sk);
      for (const [sk] of v.r?.sk ?? []) s.add(sk);
    }
    return [...s].sort((a, b) => a - b).join(",");
  }, [ind]);
  useEffect(() => {
    if (!skillIds) return;
    invoke<CharSkills[]>("get_skill_levels_all", { ids: skillIds.split(",").map(Number) })
      .then(setSkills)
      .catch(fallo("get_skill_levels_all"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skillIds]);

  // ---- El stock, personaje a personaje (como Planetología con get_pi_hangar_stock). ----
  const quien = useMemo(() => {
    if (!personajes) return null;
    return subject === "global" ? personajes : personajes.filter((p) => p.character_id === subject);
  }, [personajes, subject]);
  const claveQuien = (quien ?? []).map((p) => `${p.character_id}:${p.sin_acceso ? 0 : 1}:${p.scopes.includes(ASSETS_SCOPE) ? 1 : 0}`).join(",");
  const [stock, setStock] = useState<{ filas: FabStockFila[]; fallos: FalloStock[]; leidos: number; total: number; listo: boolean } | null>(null);
  useEffect(() => {
    if (!quien) return;
    let vivo = true;
    const fallos: FalloStock[] = [];
    const cola: number[] = [];
    for (const p of quien) {
      // Sin el permiso de assets (o con el acceso retirado) no se pregunta: se dice.
      if (p.sin_acceso || !p.scopes.includes(ASSETS_SCOPE)) fallos.push({ personaje: p.character_id, motivo: "permiso" });
      else cola.push(p.character_id);
    }
    const filas: FabStockFila[] = [];
    const total = cola.length;
    let leidos = 0;
    setStock({ filas: [], fallos: [...fallos], leidos: 0, total, listo: false });
    const trabajador = async () => {
      for (;;) {
        const pj = cola.shift();
        if (pj == null) return;
        try {
          const r = await invoke<{ filas: FabStockFila[]; completa: boolean }>("get_fab_stock", { characterId: pj });
          // ⚠️ Una foto incompleta NO entra a medias: contar la mitad de un hangar es decir «te
          // falta» de lo que tienes. Sale aparte y el plan cuenta sin ella, diciéndolo.
          if (r.completa) filas.push(...r.filas);
          else fallos.push({ personaje: pj, motivo: "incompleta" });
        } catch (e) {
          console.error("get_fab_stock", pj, e);
          fallos.push({ personaje: pj, motivo: esFaltaPermiso(e) ? "permiso" : "error", detalle: String(e) });
        }
        leidos++;
        if (vivo) setStock({ filas: [], fallos: [...fallos], leidos, total, listo: false });
      }
    };
    Promise.all(Array.from({ length: Math.min(HANGARES_A_LA_VEZ, cola.length) }, trabajador)).then(() => {
      if (vivo) setStock({ filas, fallos, leidos, total, listo: true });
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claveQuien]);

  // ---- Fichas ----
  const fabricas = useMemo(() => (facs ?? []).filter((f) => f.eligible && f.has_mfg), [facs]);
  const reactores = useMemo(() => (facs ?? []).filter((f) => f.eligible && f.has_reactor), [facs]);
  const fab = fabricas.find((f) => f.id === pickFab) ?? null;
  const reactor =
    reactores.find((f) => f.id === pickReactor) ?? (pickReactor === -1 && reactores.length === 1 ? reactores[0] : null);
  const secDe = (f: Facility | null) => (f ? (sys ?? []).find((x) => x.id === f.system_id)?.s ?? null : null);
  const bonosFor = useMemo(() => makeBonosFor(fab, ir ?? null, secDe(fab), es), [fab, ir, sys, es]); // eslint-disable-line react-hooks/exhaustive-deps
  const timeFor = useMemo(() => makeTimeFor(fab, ir ?? null, secDe(fab)), [fab, ir, sys]); // eslint-disable-line react-hooks/exhaustive-deps
  const reactBonosFor = useMemo(() => makeReactBonosFor(reactor, ir ?? null, secDe(reactor), es), [reactor, ir, sys, es]); // eslint-disable-line react-hooks/exhaustive-deps
  /** «Aquí» = las estructuras de las dos fichas juntas. null = ninguna con estructura conocida:
   *  entonces todo cuenta como aquí (ver `repartirStock`), y se dice en pantalla. */
  const instalaciones = useMemo(() => {
    const s = new Set<number>();
    for (const f of [fab, reactor]) if (f?.structure_id != null) s.add(f.structure_id);
    return s.size > 0 ? s : null;
  }, [fab, reactor]);

  // ---- Lo que entra al motor ----
  const bpByProduct = useMemo(() => planoPorProducto(ind), [ind]);
  const reactByProduct = useMemo(() => formulaPorProducto(ind), [ind]);
  const owned = useMemo(() => {
    // Igual que Plan de producción: mejor ME y TE por plano; un original quita el límite de runs;
    // si no, la suma de las runs que quedan en las copias.
    const m = new Map<number, OwnedBp>();
    for (const b of bps ?? []) {
      const cur = m.get(b.type_id) ?? { me: b.me, te: b.te, bpo: false, runs: 0 };
      cur.me = Math.max(cur.me, b.me);
      cur.te = Math.max(cur.te, b.te);
      if (b.runs === -1) cur.bpo = true;
      else if (b.runs > 0) cur.runs += b.runs;
      m.set(b.type_id, cur);
    }
    return m;
  }, [bps]);
  const wip = useMemo(() => {
    const m = new Map<number, WipEntry[]>();
    if (!ind || !wipJobs || !asignados) return m;
    for (const j of wipJobs) {
      if (j.product_type_id == null) continue;
      if (subject !== "global" && j.character_id !== subject) continue;
      const b = ind[String(j.blueprint_type_id)];
      const act = j.activity_id === 1 ? b?.m : b?.r;
      const porRun = act?.out?.[0]?.[1] ?? 1;
      // Entregado y aún no visto en los assets: está disponible ya (ver `orders_wip`).
      const entregado = j.status === "delivered";
      const fin = entregado ? ahora : j.end_date ? Date.parse(j.end_date) : ahora;
      if (!m.has(j.product_type_id)) m.set(j.product_type_id, []);
      m.get(j.product_type_id)!.push({
        jobId: j.job_id,
        units: j.runs * porRun,
        fin: isFinite(fin) ? fin : ahora,
        entregado,
        owner: asignados.get(j.job_id),
      });
    }
    return m;
  }, [ind, wipJobs, asignados, subject, ahora]);
  const chars = useMemo(
    () => (skills ?? []).filter((c) => subject === "global" || c.character_id === subject),
    [skills, subject],
  );
  const repartido = useMemo(
    () => (stock?.listo ? repartirStock(stock.filas, instalaciones) : null),
    [stock, instalaciones],
  );

  const listo =
    orders != null && ind != null && tree !== undefined && ir !== undefined && names != null && vias != null &&
    wipJobs != null && asignados != null && bps != null && skills != null && repartido != null && sys != null && facs != null;
  const { plan, planError, rompen } = useMemo((): { plan: FabPlanResult | null; planError: string; rompen: ProductionOrder[] } => {
    if (!listo) return { plan: null, planError: "", rompen: [] };
    const calcular = (os: ProductionOrder[]) =>
      fabPlan({
        orders: os,
        ind: ind!,
        tree: tree ?? null,
        bpByProduct,
        reactByProduct,
        owned,
        vias: vias!,
        stock: repartido!,
        wip,
        bonosFor,
        timeFor,
        reactBonosFor,
        chars,
        groupOf: (t) => grupos.get(t) ?? null,
        ahora,
      });
    try {
      return { plan: calcular(orders!), planError: "", rompen: [] };
    } catch (e) {
      // Un dato roto no deja la pantalla en blanco: se dice cuál fue y, si falla con un pedido
      // concreto, con cuál (cada uno se calcula solo, SOLO para decirlo: el plan no se parte). Las
      // tarjetas de los pedidos salen igual, sin plan, para poder arreglarlo desde aquí.
      console.error("fabPlan", e);
      return { plan: null, planError: String(e), rompen: pedidosQueRompen(orders!, calcular) };
    }
  }, [listo, orders, ind, tree, bpByProduct, reactByProduct, owned, vias, repartido, wip, bonosFor, timeFor, reactBonosFor, chars, grupos, ahora]);

  // ---- Guardar una vía: vale para ese tipo en todos los objetivos, y el plan se rehace entero. ----
  const [guardando, setGuardando] = useState<number | null>(null);
  async function elegirVia(tid: number, via: string) {
    setGuardando(tid);
    try {
      await invoke("sourcing_set", { typeId: tid, via });
      const n = new Map(vias ?? []);
      if (via === "") n.delete(tid);
      else n.set(tid, via);
      setVias(n);
    } catch (e) {
      fallo("sourcing_set")(e);
    } finally {
      setGuardando(null);
    }
  }

  // ⚠️ `get_skill_levels_all` OMITE sin avisar al personaje sin permiso de skills o sin token vivo
  //   (Rust, `continue`). Aquí se dice: si no, sus trabajos saldrían «Nadie puede lanzarlo» sin
  //   explicar por qué.
  const sinSkills = useMemo(() => {
    if (!quien || !skills) return [];
    const leidos = new Set(skills.map((c) => c.character_id));
    return quien.filter((p) => !leidos.has(p.character_id)).map((p) => p.name);
  }, [quien, skills]);

  const nombrePj = (id: number) => personajes?.find((p) => p.character_id === id)?.name ?? `#${id}`;
  const nombre = (t: number) => names?.get(t) ?? `#${t}`;
  const nombreObjetivo = (orderId: number | null) => {
    const o = (orders ?? []).find((x) => (x.id ?? null) === orderId);
    return o ? o.product_name || nombre(o.product_type_id) : tr("Sin objetivo");
  };

  // ---- Fase 3: ranuras, en marcha, posible y calendario (src/fab*.ts, puros). ----
  const vivos = useMemo(
    () => (wipJobs && ind ? trabajosDeWip(wipJobs.filter((j) => subject === "global" || j.character_id === subject), ind).trabajos : null),
    [wipJobs, ind, subject],
  );
  const ranuras = useMemo(() => {
    if (!quien || !skills || !vivos) return null;
    // Un personaje sin skills leídas: `levels` null (no se sabe), no «0 ranuras».
    return calcularRanuras(
      quien.map((p) => ({ character_id: p.character_id, name: p.name, levels: skills.find((c) => c.character_id === p.character_id)?.levels ?? null })),
      vivos,
    );
  }, [quien, skills, vivos]);
  const enMarcha = useMemo(
    () => (ranuras && vivos ? calcularEnMarcha(vivos, plan?.objetivos ?? [], ranuras, ahora) : null),
    [ranuras, vivos, plan, ahora],
  );
  const ctxFase3 = useMemo(
    () =>
      ind && repartido
        ? { ind, tree: tree ?? null, bpByProduct, reactByProduct, owned, timeFor, reactBonosFor, bonosFor, stock: repartido, wip }
        : null,
    [ind, tree, bpByProduct, reactByProduct, owned, timeFor, reactBonosFor, bonosFor, repartido, wip],
  );
  const posible = useMemo(
    () => (plan && ctxFase3 && ranuras && vivos ? calcularPosible(plan.objetivos, ctxFase3, chars, ranuras, vivos, ahora) : null),
    [plan, ctxFase3, ranuras, vivos, chars, ahora],
  );
  const calendario = useMemo(
    () => (plan && ctxFase3 && vivos ? calendarioDelPlan(plan.objetivos, ctxFase3, chars, vivos, { ahora, chunkH }) : null),
    [plan, ctxFase3, vivos, chars, ahora, chunkH],
  );
  /** Desde Posible o desde la cola de En marcha: esa pieza, abierta en Plan. */
  const abrirEnPlanDesde = (tid: number, orderId: number | null) => {
    setAbrirEnPlan((x) => ({ tid, orderId, n: (x?.n ?? 0) + 1 }));
    setPestana("plan");
  };
  const productos = useMemo(() => productosPedibles(bpByProduct, names ?? new Map()), [bpByProduct, names]);
  const pedidosApi: PedidosApi = {
    orders: orders ?? [],
    leidos: orders != null ? "si" : pedidosNoLeidos ? "error" : "cargando",
    productos,
    guardar: guardarPedido,
    borrar: borrarPedido,
    ocupado,
  };
  const fichas = { fabricas, reactores, fab, reactor, onFab: setPickFab, onReactor: setPickReactor };

  return (
    <div className="fpl">
      <div className="tabs bp-subtabs">
        {(
          [
            ["marcha", tr("En marcha")],
            ["posible", tr("Posible")],
            ["plan", tr("Plan")],
          ] as [PestanaFab, string][]
        ).map(([k, label]) => (
          <button key={k} className={`tab${pestana === k ? " active" : ""}`} onClick={() => setPestana(k)}>
            {label}
          </button>
        ))}
      </div>
      {errores.length > 0 && (
        <div className="ko-franja ojo">
          {tr("No se pudo leer")}: {errores.join(" · ")}
        </div>
      )}
      {sinSkills.length > 0 && (
        <div className="ko-franja ojo">
          {tr("No se leyeron las skills de")} {sinSkills.length} {sinSkills.length === 1 ? tr("personaje") : tr("personajes")} (
          {sinSkills.join(", ")}): {tr("no cuentan para lanzar trabajos.")}
        </div>
      )}
      {errorGuardar && (
        <div className="ko-franja ojo">
          {tr("No se pudo guardar")}: {errorGuardar}
        </div>
      )}
      {planError && (
        <div className="ko-franja ojo">
          {tr("El plan no se pudo calcular")}: {planError}
          {rompen.length > 0 &&
            ` · ${rompen.length === 1 ? tr("falla con el pedido") : tr("falla con los pedidos")} ${rompen
              .map((o) => nombrePedido(o, tr("pedido propio"), nombre))
              .join(", ")}`}
        </div>
      )}
      {pestana === "marcha" && (
        <FabEnMarchaVista
          enMarcha={enMarcha}
          ranuras={ranuras}
          cal={calendario}
          objetivos={plan?.objetivos ?? []}
          planListo={plan != null}
          ahora={ahora}
          chunkH={chunkH}
          setChunkH={setChunkH}
          nombre={nombre}
          nombrePj={nombrePj}
          nombreObjetivo={nombreObjetivo}
          skillNames={skillNames}
          vista={vista}
          setVista={setVista}
          posible={posible}
          onAbrir={abrirEnPlanDesde}
          orders={orders ?? []}
          asignados={asignados}
          onAsignar={asignarTrabajo}
          ocupado={ocupado}
          {...fichas}
        />
      )}
      {pestana === "posible" && (
        <>
          <FranjaHangares stock={stock} nombrePj={nombrePj} />
          {!planError && (
            <FabPosibleVista
              posible={posible}
              ranuras={ranuras}
              objetivos={plan?.objetivos ?? []}
              owned={owned}
              ahora={ahora}
              nombre={nombre}
              nombrePj={nombrePj}
              nombreObjetivo={nombreObjetivo}
              skillNames={skillNames}
              onAbrir={abrirEnPlanDesde}
              onIrPlan={() => setPestana("plan")}
              {...fichas}
            />
          )}
        </>
      )}
      {/* El Plan se queda MONTADO y solo se oculta: guarda su objetivo, su filtro y la pieza abierta al
          ir y volver de las otras pestañas, y la petición de abrir una pieza desde Posible se atiende
          una sola vez (si se montara de nuevo, la volvería a abrir cada vez). */}
      <div hidden={pestana !== "plan"}>
      <FabPlanVista
        vista={vista}
        setVista={setVista}
        fechas={calendario?.fechas ?? null}
        abrirPieza={abrirEnPlan}
        plan={plan}
        cargando={!listo && !planError}
        stock={stock}
        nombrePj={nombrePj}
        names={names ?? new Map()}
        skillNames={skillNames}
        bpByProduct={bpByProduct}
        reactByProduct={reactByProduct}
        owned={owned}
        fabricas={fabricas}
        reactores={reactores}
        fab={fab}
        reactor={reactor}
        onFab={setPickFab}
        onReactor={setPickReactor}
        instalacionesConocidas={instalaciones != null}
        onVia={elegirVia}
        guardando={guardando}
        onIr={onIr}
        onDonde={onDonde}
        onError={fallo}
        vols={vols}
        ctx={ind ? { ind, tree: tree ?? null, bpByProduct, reactByProduct, owned, timeFor, reactBonosFor } : null}
        ir={ir ?? null}
        bonosFor={bonosFor}
        chars={chars}
        pedidos={pedidosApi}
      />
      </div>
    </div>
  );
}
