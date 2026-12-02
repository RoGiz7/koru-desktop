import { useMemo, useState } from "react";
import { tr, getLang } from "./i18n";
import { fmtSp, typeIcon } from "./format";
import type { PiSchematic } from "./types";
import { buildOutIndex, nombreP0, nombreTipoPlaneta, p0Footprint, tierOf, type P0Planets, type PiMio } from "./piComun";

/** La pestaña Cadenas: el explorador y el planificador inverso, tal cual estaban. El objetivo del
 *  planificador vive aquí porque lo comparten los dos (pulsar un producto en el explorador lo
 *  carga en el planificador). */
export function PiCadenas({
  schematics,
  p0table,
  mine,
}: {
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  mine: PiMio;
}) {
  const [planTarget, setPlanTarget] = useState<string>(""); // objetivo del planificador inverso
  return (
    <>
      <ChainsExplorer
        schematics={schematics}
        p0table={p0table}
        mine={mine}
        onPick={setPlanTarget}
      />
      <InversePlanner
        schematics={schematics}
        p0table={p0table}
        mine={mine}
        target={planTarget}
        onTarget={setPlanTarget}
      />
    </>
  );
}

/** Explorador de cadenas P0→P4: los 68 esquemas + 15 P0 por tier, coloreados por tu estado.
 *  Verde = lo produces hoy · ámbar = tienes todos sus insumos directos (podrías añadir la
 *  fábrica / extractor) · gris = te falta. R1b (SPEC §2 "Cadenas"). */
function ChainsExplorer({
  schematics,
  p0table,
  mine,
  onPick,
}: {
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  mine: PiMio;
  /// Clic en un producto P1-P4 → cargarlo en el planificador inverso.
  onPick: (sid: string) => void;
}) {
  const outIndex = useMemo(() => buildOutIndex(schematics), [schematics]);
  const p0set = useMemo(
    () => new Set<number>(p0table ? Object.keys(p0table.p0).map(Number) : []),
    [p0table],
  );

  const rows = useMemo(() => {
    if (!p0table) return [];
    const memo = new Map<number, number>();
    // ¿produces este typeID hoy? P0 = lo extraes; P1-P4 = sale de tus fábricas.
    const produces = (tid: number) => (p0set.has(tid) ? mine.p0.has(tid) : mine.outputs.has(tid));
    type Node = { tid: number; name: string; state: "green" | "amber" | "gray" };
    const out: { tier: number; nodes: Node[] }[] = [0, 1, 2, 3, 4].map((tier) => ({ tier, nodes: [] }));

    for (const [tidStr, info] of Object.entries(p0table.p0)) {
      const tid = Number(tidStr);
      const state: Node["state"] = mine.p0.has(tid)
        ? "green"
        : info.planets.some((pk) => mine.planetTypes.has(pk))
          ? "amber" // tienes el tipo de planeta, podrías poner el extractor
          : "gray";
      out[0].nodes.push({ tid, name: nombreP0(info), state });
    }
    for (const v of Object.values(schematics)) {
      const tid = v.out[0];
      const tier = tierOf(tid, schematics, outIndex, p0set, memo);
      if (tier < 1 || tier > 4) continue;
      const state: Node["state"] = mine.outputs.has(tid)
        ? "green"
        : v.in.every(([itid]) => produces(itid))
          ? "amber" // ya produces todos sus insumos directos
          : "gray";
      out[tier].nodes.push({ tid, name: getLang() === "es" ? v.n.es : v.n.en, state });
    }
    for (const r of out) r.nodes.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }, [schematics, p0table, mine, outIndex, p0set]);

  if (!p0table) return null;

  return (
    <div className="pi-chains">
      <h3>{tr("Cadenas P0→P4")}</h3>
      <p className="muted small">
        {tr("Lo que produces (verde), lo que podrías hacer con tus insumos (ámbar) y lo que te falta (gris).")}
      </p>
      {rows.map((row) => (
        <div key={row.tier} className="pi-chain-row">
          <span className="pi-chain-label">{`P${row.tier}`}</span>
          <div className="pi-chain-nodes">
            {row.nodes.map((n) => {
              const sid = outIndex.get(n.tid);
              const clickable = row.tier >= 1 && sid != null;
              return (
                <span
                  key={n.tid}
                  className={`pi-chip pi-chip-${n.state}${clickable ? " pi-chip-click" : ""}`}
                  title={n.name}
                  onClick={clickable ? () => onPick(sid) : undefined}
                >
                  <img src={typeIcon(n.tid, 32) ?? undefined} alt="" width={16} height={16} />
                  {n.name}
                </span>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Planificador inverso: elige un producto PI y te dice qué P0 hacen falta, de qué tipos de
 *  planeta salen, y qué te falta según tus colonias actuales. R1b (SPEC §1.4 / §2). */
function InversePlanner({
  schematics,
  p0table,
  mine,
  target,
  onTarget,
}: {
  schematics: Record<string, PiSchematic>;
  p0table: P0Planets | null;
  mine: PiMio;
  /// Objetivo controlado por el padre (para que el explorador de cadenas pueda cargarlo).
  target: string;
  onTarget: (sid: string) => void;
}) {
  const outIndex = useMemo(() => buildOutIndex(schematics), [schematics]);
  const p0set = useMemo(
    () => new Set<number>(p0table ? Object.keys(p0table.p0).map(Number) : []),
    [p0table],
  );

  // Opciones del selector: todos los productos P1–P4, ordenados por tier y nombre.
  const options = useMemo(() => {
    const memo = new Map<number, number>();
    const list = Object.entries(schematics).map(([sid, v]) => ({
      sid,
      name: getLang() === "es" ? v.n.es : v.n.en,
      tier: tierOf(v.out[0], schematics, outIndex, p0set, memo),
    }));
    list.sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
    return list;
  }, [schematics, outIndex, p0set]);

  const plan = useMemo(() => {
    if (!target || !p0table) return null;
    const sch = schematics[target];
    if (!sch) return null;
    const foot = p0Footprint(sch.out[0], schematics, outIndex, p0set);
    const rows = [...foot.entries()]
      .map(([tid, qty]) => {
        const info = p0table.p0[String(tid)];
        const planets = info ? info.planets : [];
        return {
          tid,
          qty,
          name: info ? nombreP0(info) : `#${tid}`,
          planets,
          haveP0: mine.p0.has(tid),
          havePlanet: planets.some((pk) => mine.planetTypes.has(pk)),
        };
      })
      .sort((a, b) => b.qty - a.qty);
    const neededPlanets = new Set<string>();
    for (const r of rows) for (const pk of r.planets) neededPlanets.add(pk);
    const missing = rows.filter((r) => !r.haveP0).length;
    return { sch, rows, neededPlanets, missing };
  }, [target, schematics, outIndex, p0set, p0table, mine]);

  if (Object.keys(schematics).length === 0 || !p0table) return null;

  return (
    <div className="pi-planner">
      <h3>{tr("Planificador inverso")}</h3>
      <p className="muted small">
        {tr("Elige qué quieres fabricar: te digo qué P0 hacen falta, de qué tipos de planeta salen, y qué te falta según tus colonias.")}
      </p>
      <select
        className="pi-select"
        value={target}
        onChange={(e) => onTarget(e.target.value)}
      >
        <option value="">{tr("— Elige un producto PI —")}</option>
        {options.map((o) => (
          <option key={o.sid} value={o.sid}>
            {`P${o.tier} · ${o.name}`}
          </option>
        ))}
      </select>

      {plan && (
        <div className="pi-plan">
          <div className="pi-row small">
            <strong>{tr("Receta")}:</strong>
            {plan.sch.in.map(([itid, iq]) => (
              <span key={itid} className="pi-prod">
                <img src={typeIcon(itid, 32) ?? undefined} alt="" width={18} height={18} />
                {fmtSp(iq)}
              </span>
            ))}
            <span className="muted">
              → {fmtSp(plan.sch.out[1])}/{Math.round(plan.sch.t / 60)}min
            </span>
          </div>

          <table className="pi-p0-table small">
            <thead>
              <tr>
                <th>{tr("P0 necesario")}</th>
                <th>{tr("por ciclo")}</th>
                <th>{tr("Tipos de planeta")}</th>
                <th title={tr("✓ ya lo extraes · ◐ tienes el planeta pero no ese extractor · ✗ te falta el tipo de planeta")}>
                  {tr("Tú")}
                </th>
              </tr>
            </thead>
            <tbody>
              {plan.rows.map((r) => (
                <tr key={r.tid} className={r.haveP0 ? "pi-ok" : r.havePlanet ? "pi-warn" : "pi-dead"}>
                  <td>
                    <img src={typeIcon(r.tid, 32) ?? undefined} alt="" width={16} height={16} />{" "}
                    {tr(r.name)}
                  </td>
                  <td>{fmtSp(Math.round(r.qty))}</td>
                  <td className="muted">{r.planets.map((pk) => nombreTipoPlaneta(pk, p0table)).join(", ")}</td>
                  <td>{r.haveP0 ? "✓" : r.havePlanet ? "◐" : "✗"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <p className="muted small">
            {tr("Cantidades por un ciclo del objetivo (ratios teóricos del árbol, no de tu producción real).")}{" "}
            {plan.missing === 0
              ? tr("Ya extraes todos los P0 que necesita.")
              : `${tr("Te faltan P0 por extraer:")} ${plan.missing}.`}
          </p>
        </div>
      )}
    </div>
  );
}
