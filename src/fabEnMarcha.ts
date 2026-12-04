// Fabricación · fase 3 — «¿Qué tengo en el horno?». Puro: sin React, sin invoke, sin Date.now().
//
// Todos los trabajos SIN RECOGER de los personajes en vista (fabricación y reacción): de quién, qué,
// runs, unidades, cuándo acaba, en qué situación y para qué objetivo del plan.
//
//   · Situación: en marcha · para recoger (`ready`, o `active` con el fin ya pasado) · pausado.
//   · Para qué objetivo: el que dice el PLAN, por los `jobId` de `partesEnMarcha` (si sirve a varios,
//     todos, en el orden del plan). La asignación a mano (`order_jobs_list`) ya entra en el plan: no
//     se mira aparte, para que esto y el plan no puedan decir cosas distintas.
//   · Los ENTREGADOS recientes que `orders_wip` trae para no contar dos veces NO son «en marcha»:
//     fuera de la lista.

import type { ObjetivoPlan } from "./fabPlan.ts";
import { ocupaRanura, paraRecoger } from "./fabRanuras.ts";
import type { Ranuras, TrabajoVivo } from "./fabRanuras.ts";

export type Situacion = "enMarcha" | "paraRecoger" | "pausado";

export type FilaEnMarcha = TrabajoVivo & {
  situacion: Situacion;
  /** Los pedidos (`order.id`) a los que sirve, en el orden del plan. Vacío = sin objetivo. */
  objetivos: (number | null)[];
};

export type EnMarcha = {
  /** Primero lo que está para recoger; luego por fin, el que antes acaba primero. */
  filas: FilaEnMarcha[];
  cifras: {
    trabajos: number;
    deFabricacion: number;
    deReaccion: number;
    paraRecoger: number;
    /** El siguiente que acaba de los que AÚN CORREN (ni pausados ni para recoger). */
    siguiente: FilaEnMarcha | null;
    delPlan: number;
    fueraDelPlan: number;
    libres: Ranuras["totales"];
  };
};

export function calcularEnMarcha(trabajos: TrabajoVivo[], objetivos: ObjetivoPlan[], ranuras: Ranuras, ahora: number): EnMarcha {
  // jobId → los pedidos a los que sirve, en el orden del plan y sin repetir.
  const para = new Map<number, (number | null)[]>();
  for (const o of objetivos)
    for (const p of o.piezas)
      for (const x of p.partesEnMarcha) {
        if (x.jobId == null || x.entregado) continue;
        const l = para.get(x.jobId) ?? [];
        if (!l.includes(o.order.id ?? null)) l.push(o.order.id ?? null);
        para.set(x.jobId, l);
      }
  const filas: FilaEnMarcha[] = trabajos
    .filter(ocupaRanura)
    .map((t) => ({
      ...t,
      situacion: (paraRecoger(t, ahora) ? "paraRecoger" : t.estado === "paused" ? "pausado" : "enMarcha") as Situacion,
      objetivos: para.get(t.jobId) ?? [],
    }))
    .sort(
      (a, b) =>
        Number(b.situacion === "paraRecoger") - Number(a.situacion === "paraRecoger") ||
        (a.fin ?? Infinity) - (b.fin ?? Infinity) ||
        a.jobId - b.jobId,
    );
  const corren = filas.filter((f) => f.situacion === "enMarcha");
  return {
    filas,
    cifras: {
      trabajos: filas.length,
      deFabricacion: filas.filter((f) => f.clase === "fabricacion").length,
      deReaccion: filas.filter((f) => f.clase === "reaccion").length,
      paraRecoger: filas.filter((f) => f.situacion === "paraRecoger").length,
      siguiente: corren.find((f) => f.fin != null) ?? null,
      delPlan: filas.filter((f) => f.objetivos.length > 0).length,
      fueraDelPlan: filas.filter((f) => f.objetivos.length === 0).length,
      libres: ranuras.totales,
    },
  };
}
