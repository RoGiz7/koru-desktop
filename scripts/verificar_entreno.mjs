// Comprobador de src/entreno.ts: la cuenta del tiempo de entrenamiento, sacada de Estudios.
//
//   node scripts/verificar_entreno.mjs
//
// ★ POR QUÉ EXISTE. En la fase 3B de Planetología la cuenta de Estudios (SP de un nivel, ritmo de
//   una skill, el factor del ritmo medido, el formato de la duración) se movió a un módulo
//   compartido. Mover código que da cifras a la gente es la forma más fácil de cambiarlas sin que
//   nadie lo note. Así que esto compara el módulo nuevo con el código de ANTES, tal como estaba en
//   git (`033cdec:src/planEstudios.tsx`), sobre miles de casos inventados, y exige lo mismo.
//
// ⚠️ Dos controles TIENEN que fallar: una spDeNivel sin el redondeo, y un cambio de una línea en
//   la cuenta de los personajes de Estudios. Si no fallan, la prueba no distingue nada.
// ⚠️ Necesita la historia de git (como verificar_pi): en un clon `--depth 1` da error a propósito.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import * as nuevo from "../src/entreno.ts";

const BASE = "033cdec";
let fallos = 0;
let cuenta = 0;
const ok = (c, m) => {
  cuenta++;
  if (!c) {
    fallos++;
    console.log("  ✗", m);
  } else console.log("  ✓", m);
};

let viejoFuente;
try {
  viejoFuente = execFileSync("git", ["show", `${BASE}:src/planEstudios.tsx`], { encoding: "utf8" }).replace(/\r\n/g, "\n");
} catch (e) {
  console.log(`✗ no puedo leer ${BASE}:src/planEstudios.tsx de git (¿clon sin historia?): ${e.message}`);
  process.exit(1);
}
const nuevaFuente = readFileSync(new URL("../src/planEstudios.tsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

/** Un trozo exacto del fichero viejo, de `desde` hasta el final de `hasta`. Si no está, falla. */
function trozo(fuente, desde, hasta) {
  const i = fuente.indexOf(desde);
  const j = i < 0 ? -1 : fuente.indexOf(hasta, i);
  if (i < 0 || j < 0) throw new Error(`no encuentro «${desde.slice(0, 50)}» en la versión vieja`);
  return fuente.slice(i, j + hasta.length);
}

// Las piezas de ANTES, tal cual, en un módulo .ts suelto (Node quita los tipos).
const piezas = [
  trozo(viejoFuente, "type SkillState =", "  skills: SkillState[];\n};\n"),
  trozo(viejoFuente, "const POS_ATTR", "  return attrs[ip] + attrs[is] / 2;\n}\n"),
  trozo(viejoFuente, "type SkillTraining", "}>;\n"),
  trozo(viejoFuente, "function spDeNivel", "  return Math.round(rango * 250 * Math.pow(2, 2.5 * (nivel - 1)));\n}\n"),
  trozo(viejoFuente, "function duracion(min: number): string {", "  return `${h} h ${m} m`;\n}\n"),
  // El factor vivía dentro del useMemo de Estudios: se envuelve en una función con su mismo texto.
  "export function calibracionVieja(c: CharSkillState, cat: SkillTraining) {\n" +
    trozo(viejoFuente, "        let factor = 1;\n", "            calibrado = true;\n          }\n        }\n") +
    "  return { factor, calibrado };\n}\n",
  "export { ritmoDeSkill, spDeNivel, duracion };\n",
];
const dir = mkdtempSync(join(tmpdir(), "koru-verificar-entreno-"));
const ruta = join(dir, "estudios_viejo.ts");
writeFileSync(ruta, piezas.join("\n"));
const viejo = await import(pathToFileURL(ruta).href);

// Datos inventados con semilla fija.
let semilla = 20261202;
const azar = () => {
  semilla = (semilla * 1103515245 + 12345) % 2 ** 31;
  return semilla / 2 ** 31;
};
const entre = (a, b) => a + Math.floor(azar() * (b - a + 1));
const cat = {};
for (let id = 1; id <= 300; id++) cat[String(id)] = { r: entre(1, 16), p: entre(164, 168), s: entre(164, 168), g: 0 };
cat["301"] = { r: 3, p: 999, s: 164, g: 0 }; // atributo desconocido: ritmo null
const personaje = () => {
  const sinAtributos = azar() < 0.1;
  const entrena = azar() < 0.7;
  return {
    character_id: entre(1, 1e6),
    character_name: "Piloto de prueba",
    total_sp: 0,
    rate_sp_min: entrena ? 15 + azar() * 30 : azar() < 0.5 ? null : 0,
    attributes: sinAtributos ? null : [entre(17, 32), entre(17, 32), entre(17, 32), entre(17, 32), entre(17, 32)],
    training_skill_id: entrena ? (azar() < 0.9 ? entre(1, 301) : 9999) : azar() < 0.5 ? null : entre(1, 300),
    skills: [],
  };
};

console.log(`Estudios: las piezas movidas dan lo mismo que en ${BASE}`);
{
  let mal = 0;
  let n = 0;
  for (let r = 1; r <= 16; r++)
    for (let nivel = 0; nivel <= 5; nivel++) {
      n++;
      if (nuevo.spDeNivel(r, nivel) !== viejo.spDeNivel(r, nivel)) mal++;
    }
  ok(mal === 0, `spDeNivel: ${n} pares rango × nivel, ${mal} distintos`);

  mal = 0;
  n = 0;
  const minutos = [0, -5, Infinity, NaN, 0.4, 1, 59.6, 60, 61, 1439.4, 1440, 1441, 2 * 1440 + 3 * 60 + 7];
  for (let i = 0; i < 20000; i++) minutos.push(azar() * 200 * 1440);
  for (const m of minutos) {
    n++;
    if (nuevo.duracion(m) !== viejo.duracion(m)) mal++;
  }
  ok(mal === 0, `duracion: ${n} valores (bordes incluidos), ${mal} distintos`);

  mal = 0;
  n = 0;
  let calibrados = 0;
  let sinRitmo = 0;
  for (let i = 0; i < 5000; i++) {
    const c = personaje();
    for (const id of Object.keys(cat)) {
      const t = cat[id];
      n++;
      if (nuevo.ritmoDeSkill(c.attributes, t.p, t.s) !== viejo.ritmoDeSkill(c.attributes, t.p, t.s)) mal++;
    }
    const a = nuevo.calibracion(c, cat);
    const b = viejo.calibracionVieja(c, cat);
    n++;
    if (a.factor !== b.factor || a.calibrado !== b.calibrado) mal++;
    if (a.calibrado) calibrados++;
    else sinRitmo++;
  }
  ok(mal === 0, `ritmoDeSkill y el factor: ${n} casos con 5.000 personajes inventados, ${mal} distintos`);
  ok(calibrados > 0 && sinRitmo > 0, `y la prueba no es trivial: ${calibrados} calibrados, ${sinRitmo} sin calibrar`);

  // El tiempo de una skill como lo cuenta Estudios: SP que faltan / (ritmo × factor).
  mal = 0;
  for (let i = 0; i < 5000; i++) {
    const c = personaje();
    const id = String(entre(1, 300));
    const t = cat[id];
    const nivel = entre(1, 5);
    const ya = entre(0, viejo.spDeNivel(t.r, nivel));
    const cuenta = (m, cal) => {
      const falta = Math.max(0, m.spDeNivel(t.r, nivel) - ya);
      const base = m.ritmoDeSkill(c.attributes, t.p, t.s);
      const ritmo = base ? base * cal.factor : null;
      return m.duracion(ritmo && ritmo > 0 ? falta / ritmo : Infinity);
    };
    if (cuenta(nuevo, nuevo.calibracion(c, cat)) !== cuenta(viejo, viejo.calibracionVieja(c, cat))) mal++;
  }
  ok(mal === 0, `el tiempo de una skill, de punta a punta: 5.000 casos, ${mal} distintos`);
}

console.log("Estudios: fuera de lo movido, su cuenta de personajes es la misma, línea a línea");
// El cuerpo del useMemo de los personajes, viejo y nuevo. La única diferencia permitida: el bloque
// del factor, que ahora es una llamada a calibracion().
const BLOQUE_FACTOR = trozo(viejoFuente, "        let factor = 1;\n", "            calibrado = true;\n          }\n        }\n");
const LLAMADA = "        const { factor, calibrado } = calibracion(c, cat);\n";
const filas = (f) => trozo(f, "  const filas = useMemo(", "\n  }, [");
const igualQueAntes = (nuevoTexto) => filas(viejoFuente).replace(BLOQUE_FACTOR, LLAMADA) === filas(nuevoTexto);
ok(igualQueAntes(nuevaFuente), "el useMemo de los personajes de Estudios: igual que antes salvo el factor");

console.log("Controles que TIENEN que fallar");
{
  const spSinRedondeo = (r, n) => r * 250 * Math.pow(2, 2.5 * (n - 1));
  let distintos = 0;
  for (let r = 1; r <= 16; r++) for (let n = 1; n <= 5; n++) if (spSinRedondeo(r, n) !== viejo.spDeNivel(r, n)) distintos++;
  ok(distintos > 0, `control: una spDeNivel sin redondeo se nota (${distintos} pares distintos)`);
  const tocado = nuevaFuente.replace("const falta = Math.max(0, objetivoSp - actual);", "const falta = Math.max(0, objetivoSp);");
  ok(tocado !== nuevaFuente && !igualQueAntes(tocado), "control: cambiar una línea de la cuenta de Estudios (no restar lo que ya tiene) se nota");
}

console.log(`\n${cuenta - fallos}/${cuenta} ${fallos === 0 ? "bien" : "MAL"}`);
process.exit(fallos === 0 ? 0 : 1);
