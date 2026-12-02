// Comprobador de src/piPersonajes.ts: Planetología · Planificador, «Quién puede hacerlo» (fase 3B).
//
//   node scripts/verificar_pi_personajes.mjs
//
// Con los edificios REALES (public/pi_edificios.json, del SDE) y los rangos reales de las dos
// skills (public/skill_training.json). Los personajes son inventados: ni un nombre real.
//
// ⚠️ El control (contar el nivel ENTERO en vez de restar los SP que el personaje ya tiene en la
//   skill) TIENE que fallar el caso «sin hueco». Si no falla, los casos no distinguen nada.
import { readFileSync } from "node:fs";
import {
  calcularPersonajes,
  nivelExtraccion,
  nivelFabricas,
  techo,
  SKILL_CENTRO_MANDO as CM,
  SKILL_CONSOLIDACION as IC,
} from "../src/piPersonajes.ts";
import { spDeNivel } from "../src/entreno.ts";

let fallos = 0;
let cuenta = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};
const cerca = (a, b) => a != null && Math.abs(a - b) < 1e-9;

const ED = JSON.parse(readFileSync(new URL("../public/pi_edificios.json", import.meta.url), "utf8"));
const CAT = JSON.parse(readFileSync(new URL("../public/skill_training.json", import.meta.url), "utf8"));
const R_IC = CAT[String(IC)].r;
const R_CM = CAT[String(CM)].r;

/** Un personaje inventado. attrs [carisma, inteligencia, memoria, percepción, voluntad]; las dos
 *  skills de PI van por carisma (primario) e inteligencia (secundario). */
const pj = (nombre, { ic = 0, icSp, cm = 0, cmSp, colonias = 0, attrs = [20, 20, 20, 20, 20], rate = null, entrena = null } = {}) => ({
  id: nombre.length * 1000 + nombre.charCodeAt(0),
  nombre,
  skills: {
    character_id: 1,
    character_name: nombre,
    total_sp: 0,
    rate_sp_min: rate,
    attributes: attrs,
    training_skill_id: entrena,
    skills: [
      { skill_id: IC, level: ic, sp: icSp ?? (ic ? spDeNivel(R_IC, ic) : 0) },
      { skill_id: CM, level: cm, sp: cmSp ?? (cm ? spDeNivel(R_CM, cm) : 0) },
    ],
  },
  motivoSkills: null,
  colonias,
  motivoPlanetas: null,
});
const calc = (personajes, o = {}, op) =>
  calcularPersonajes({ edificios: ED, cat: CAT, personajes, nivelesConExtractor: [4], avanzadas: null, alta: null, ...o }, op);
const fila = (r, nombre) => r.filas.find((f) => f.nombre === nombre);

console.log("C1. Techos por nivel de centro de mando (con su lanzadera)");
{
  const av = [0, 1, 2, 3, 4, 5].map((n) => techo(ED, n, "avanzada"));
  const al = [0, 1, 2, 3, 4, 5].map((n) => techo(ED, n, "alta"));
  ok(av.join() === "0,6,16,20,23,26", `avanzadas: ${av.join(" · ")} (0 · 6 · 16 · 20 · 23 · 26)`);
  ok(al.join() === "0,3,7,12,16,19", `alta tecnología sola: ${al.join(" · ")} (0 · 3 · 7 · 12 · 16 · 19)`);
}

console.log("C2. Qué nivel pide cada caso");
{
  const q = [20, 23, 24, 27].map((a) => nivelFabricas(ED, a, 0));
  ok(q.join() === "3,4,5,", `20, 23, 24 y 27 avanzadas: ${q.map((x) => x ?? "no caben").join(" · ")} (3 · 4 · 5 · no caben)`);
  ok(nivelExtraccion([2, 4, 3]) === 4 && nivelExtraccion([]) === null, "extracción: el nivel más alto de las colonias con extractor; sin ninguna, no sale");
  const r = calc([pj("Alfa", { ic: 3, cm: 5, colonias: 1 })], { avanzadas: 27, nivelesConExtractor: [] });
  ok(r.extraccion === null && r.quien.extraccion === null, "sin colonias con extractor, el caso de extracción no sale");
  ok(r.fabricas?.nivel === null && r.fabricas.techoNivel5 === 26 && r.filas[0].fabricas === null && r.quien.fabricas === null,
    "27 avanzadas: «no caben en un planeta (techo: 26)», y no se calcula quién puede");
  const v = calc([pj("Alfa", { ic: 3, cm: 5, colonias: 1 })]);
  ok(v.fabricas === null && v.filas[0].datos.techoAvanzadas === 26, "casilla vacía: del caso de fábricas solo el techo de cada personaje (26 a nivel 5)");
}

console.log("C3 y C4. Por personaje");
{
  const r = calc(
    [
      pj("Holgado", { ic: 3, cm: 5, colonias: 2 }),
      pj("Lleno", { ic: 3, icSp: 40000, cm: 5, colonias: 4 }),
      pj("Corto", { ic: 4, cm: 2, cmSp: 6000, colonias: 2 }),
      pj("Ambas", { ic: 2, icSp: 6000, cm: 1, cmSp: 1000, colonias: 3 }),
      pj("Tope", { ic: 5, cm: 5, colonias: 6 }),
    ],
    { avanzadas: 20 },
  );
  const h = fila(r, "Holgado");
  ok(h.datos.usados === 2 && h.datos.posibles === 4 && h.datos.libres === 2 && cerca(h.datos.porcentaje, 0.8),
    `hueco y nivel de sobra: 2 de 4, 2 libres, ${h.datos.porcentaje * 100} %`);
  ok(h.extraccion.estado === "puede" && h.fabricas.estado === "puede", "… «Ya puede» en los dos casos (extracción a nivel 4, fábricas a nivel 3)");

  const l = fila(r, "Lleno");
  const spL = spDeNivel(R_IC, 4) - 40000;
  ok(l.extraccion.estado === "falta" && l.extraccion.pasos.length === 1 && l.extraccion.pasos[0].skill === IC &&
     l.extraccion.pasos[0].desde === 3 && l.extraccion.pasos[0].hasta === 4 && l.extraccion.pasos[0].sp === spL,
    `sin hueco: Consolidación III → IV, ${spL} SP (los del nivel IV menos los 40.000 que ya tiene)`);
  ok(cerca(l.extraccion.minutos, spL / (20 + 20 / 2)), "… y el tiempo, SP / (carisma + inteligencia / 2), sin cola: factor 1");

  const c = fila(r, "Corto");
  const spC = spDeNivel(R_CM, 4) - 6000;
  ok(c.extraccion.estado === "falta" && c.extraccion.pasos.length === 1 && c.extraccion.pasos[0].skill === CM &&
     c.extraccion.pasos[0].hasta === 4 && c.extraccion.pasos[0].sp === spC,
    `hueco pero centro de mando corto: Actualizaciones II → IV, ${spC} SP`);
  ok(c.fabricas.estado === "falta" && c.fabricas.pasos[0].hasta === 3, "… y para 20 avanzadas (nivel 3), II → III");

  const a = fila(r, "Ambas");
  const spA = spDeNivel(R_IC, 3) - 6000 + spDeNivel(R_CM, 4) - 1000;
  ok(a.extraccion.estado === "falta" && a.extraccion.pasos.length === 2 && a.extraccion.sp === spA &&
     cerca(a.extraccion.minutos, a.extraccion.pasos[0].minutos + a.extraccion.pasos[1].minutos),
    `le faltan las dos: el total es la suma (${spA} SP)`);

  const t = fila(r, "Tope");
  ok(t.extraccion.estado === "noPuede" && t.fabricas.estado === "noPuede", "Consolidación a V y lleno: «No puede llevar más planetas»");

  ok(r.filas[0].nombre === "Holgado", `orden: primero los que ya pueden (${r.filas.map((f) => f.nombre).join(", ")})`);
  ok(r.filas[r.filas.length - 1].nombre === "Tope", "… y al final los que no tienen tiempo («no puede»)");
  ok(r.quien.extraccion.tipo === "yaPueden" && r.quien.extraccion.nombres.join() === "Holgado", "C5: «Ya pueden: Holgado»");
}

console.log("C4. Con la cola: el factor del ritmo medido, como Estudios");
{
  // Entrena la 2495 a 45 SP/min con un modelo de 30 (20 + 20/2): factor 1,5.
  const r = calc([pj("Medido", { ic: 3, icSp: 40000, cm: 5, colonias: 4, rate: 45, entrena: IC })]);
  const f = fila(r, "Medido");
  ok(f.datos.calibrado && cerca(f.extraccion.minutos, (spDeNivel(R_IC, 4) - 40000) / 45), "calibrado: SP / (30 × 1,5)");
}

console.log("C5. Quién, con empates");
{
  // Mismo tiempo (100 min), distinto SP: gana el de menos SP aunque su nombre vaya después.
  const mucho = pj("Aaa", { ic: 3, cm: 1, cmSp: spDeNivel(R_CM, 2) - 2000, colonias: 1, attrs: [15, 10, 20, 20, 20] }); // 2000 SP a 20/min
  const poco = pj("Zzz", { ic: 3, cm: 1, cmSp: spDeNivel(R_CM, 2) - 1000, colonias: 1, attrs: [5, 10, 20, 20, 20] }); // 1000 SP a 10/min
  const r = calc([mucho, poco], { nivelesConExtractor: [2] });
  ok(r.quien.extraccion.tipo === "menosTarda" && r.quien.extraccion.nombre === "Zzz" && cerca(r.quien.extraccion.minutos, 100),
    `a igual tiempo, menos SP: ${r.quien.extraccion.nombre} (100 min)`);
  // Mismo tiempo y mismos SP: por nombre.
  const r2 = calc([pj("Beta", { ic: 3, cm: 1, colonias: 1 }), pj("Alfa", { ic: 3, cm: 1, colonias: 1 })], { nivelesConExtractor: [2] });
  ok(r2.quien.extraccion.nombre === "Alfa" && r2.filas[0].nombre === "Alfa", "a igual tiempo y SP, por nombre: Alfa");
  // Varios que ya pueden: todos, por nombre.
  const r3 = calc([pj("Gamma", { ic: 3, cm: 5, colonias: 1 }), pj("Beta", { ic: 3, cm: 5, colonias: 1 })]);
  ok(r3.quien.extraccion.tipo === "yaPueden" && r3.quien.extraccion.nombres.join() === "Beta,Gamma", "«Ya pueden: Beta y Gamma»");
  const r4 = calc([pj("Tope", { ic: 5, cm: 5, colonias: 6 })]);
  ok(r4.quien.extraccion.tipo === "nadie", "si ninguno puede ni tiene tiempo: nadie");
}

console.log("Sin ritmo y sin permiso");
{
  const sinRitmo = pj("Ciego", { ic: 3, icSp: 40000, cm: 5, colonias: 4, attrs: null });
  const otro = pj("Lento", { ic: 3, icSp: 40000, cm: 5, colonias: 4, attrs: [17, 17, 17, 17, 17] });
  const sinPermiso = { id: 9, nombre: "Cerrado", skills: null, motivoSkills: "sin permiso de skills", colonias: null, motivoPlanetas: "sin permiso de planetas" };
  const r = calc([sinRitmo, otro, sinPermiso]);
  const c = fila(r, "Ciego");
  ok(c.datos.sinRitmo && c.extraccion.estado === "falta" && c.extraccion.minutos === null && c.extraccion.sp === spDeNivel(R_IC, 4) - 40000,
    "sin ritmo: los SP que le faltan, sin tiempo");
  ok(r.quien.extraccion.nombre === "Lento", "… y no entra en «el que menos tarda» aunque le falten los mismos SP");
  const s = fila(r, "Cerrado");
  ok(s.datos === null && s.extraccion === null && s.motivos.join(" · ") === "sin permiso de skills · sin permiso de planetas",
    "sin permiso: la fila sale con el motivo y SIN cifras (ni «0 planetas» ni «nivel 0»)");
  ok(r.filas[r.filas.length - 1].nombre === "Cerrado", "… al final");
  let lanza = false;
  try {
    calc([{ id: 1, nombre: "X", skills: null, motivoSkills: null, colonias: 1, motivoPlanetas: null }]);
  } catch {
    lanza = true;
  }
  ok(lanza, "sin skills y sin motivo: error de programa, no una fila vacía");
}

console.log("Control que TIENE que fallar: contar el nivel entero en vez de restar los SP que ya tiene");
{
  const r = calc([pj("Lleno", { ic: 3, icSp: 40000, cm: 5, colonias: 4 })], {}, { restarYaTiene: false });
  const sp = fila(r, "Lleno").extraccion.sp;
  ok(sp !== spDeNivel(R_IC, 4) - 40000 && sp === spDeNivel(R_IC, 4), `control: sin restar salen ${sp} SP en vez de ${spDeNivel(R_IC, 4) - 40000}: el caso «sin hueco» lo caza`);
}

console.log(`\n${cuenta - fallos}/${cuenta} ${fallos === 0 ? "bien" : "MAL"}`);
process.exit(fallos === 0 ? 0 : 1);
