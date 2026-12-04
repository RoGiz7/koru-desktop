# Koru Desktop — reglas de la casa

App de escritorio para EVE Online. **Tauri v2 + React/TypeScript + Rust**, local-first, sin
servidor propio, con autoactualización. La usan unas veinte personas a diario, así que **una
release mala llega a todas las máquinas sola**: las puertas de abajo son lo único que lo separa.

El autor público del repo es **RoGiz7**. Úsalo en código, comentarios, documentación y commits.

**Habla y escribe en castellano**: con el autor, en los comentarios, en la documentación y en
los mensajes de commit. El proyecto entero está en español. (Los commits, sin acentos — ver
ESTILO al final.) La app es bilingüe ES/EN de cara al usuario, pero eso es otra cosa: son las
cadenas de `src/i18n.ts`, no la forma de trabajar.


## 📍 ALCANCE — este repo es SOLO la app de escritorio

En la carpeta de al lado conviven **otros proyectos distintos que comparten nombre y nada de
código**: un módulo en Python/Django para Alliance Auth (estadísticas de corporación, lunas,
impuestos, auditor), la web de la corporación, y unos flujos de automatización con n8n y Baserow
para los tickets.

➡️ **Nada de eso se toca desde aquí.** Si una tarea habla de tickets, del auditor, de lunas, de
PAPs o del servidor de Alliance Auth, **no es de este repo**: dilo y pregunta antes de tocar nada.

⚠️ Y ojo con `documentacion/`: es una carpeta compartida con material de todos esos proyectos.
Encontrar algo ahí dentro **no significa** que pertenezca a koru-desktop.

---

## 🔒 PRIVACIDAD — lo primero, y no se negocia

1. **Nunca el nombre real del autor.** En nada que vaya al repo. El alias es RoGiz7.
2. **`documentacion/` NUNCA sube.** Contiene datos de juego personales. ⚠️ **HAY DOS**, y el mismo
   candado (`.gitignore`) tapa las dos: una DENTRO de la copia de trabajo (notas de release,
   `nombres_privados.txt`) y otra HERMANA, al lado del repo (Chatlogs, Gamelogs, los zip del SDE).
   `check_privacidad.py` busca `nombres_privados.txt` en las dos, en ese orden. El comentario del
   `.gitignore` solo menciona la hermana: está incompleto.
3. **Nada de los logs reales en texto público**: ni sistemas, ni nombres de piloto, ni
   corporaciones, ni canales de intel, ni fechas de actividad. Vale para código, comentarios,
   changelog, notas de release y mensajes de commit. Para ejemplos, usa sistemas genéricos (Jita).
4. **Antes de publicar: `python scripts/check_privacidad.py`.** Mira prosa Y código fuente.
5. **Koru no tiene telemetría, y es una decisión**, no un olvido: la comunidad de EVE es sensible
   al opsec y Koru es local-first. No propongas añadirla.

---

## 🚨 LA REGLA QUE ATRAVIESA TODO

> **Lo que falla en silencio, falla dos veces.**

Este proyecto ha pagado esa lección muchas veces y siempre igual: **el fallo daba VERDE**.
`Finished` sin `Compiling` · un comprobador que miraba 3 ficheros de 13 · un badge diciendo
«Activo» con el motor parado · un grep que no miraba los ficheros nuevos.

De ahí tres hábitos obligatorios:

- **Nada de `.catch(() => {})` vacío ni de `unwrap_or(false)` sobre un error.** Un catch vacío
  escondió durante días que a una ventana le faltaba una capacidad. Si falla, que se vea.
- **Un comprobador que no puede fallar no está comprobando.** Si añades una guarda, prueba también
  que salta cuando debe saltar.
- **Al arreglar, ataca la CAUSA, no el mensaje.** Un cartel que explica mejor un fallo que sigue
  ahí retira la señal que llevaba a la causa, y el fallo vuelve meses después.

---

## ✅ PUERTAS antes de entregar

```
npx tsc --noEmit -p tsconfig.json        # siempre
cargo check                              # si tocaste Rust
python scripts/audit_i18n.py             # si tocaste textos: 0 cadenas sin inglés
python scripts/check_privacidad.py       # siempre antes de publicar
node scripts/verificar_dialogos.mjs      # siempre: ni confirm, ni alert, ni prompt del navegador en src/ (en la app no se ven)
node scripts/verificar_plan.mjs          # si tocaste src/plan.ts
node scripts/verificar_salud_intel.mjs   # si tocaste src/saludIntel.ts
node scripts/verificar_lista_personajes.mjs  # si tocaste src/listaPersonajes.ts
node scripts/verificar_skillcheck.mjs    # si tocaste src/skillCheck.ts o extract_skill_reqs.py
node scripts/verificar_posiciones.mjs    # si tocaste src/posiciones.ts
node scripts/verificar_wallet.mjs        # si tocaste src/walletTotales.ts
node scripts/verificar_pi.mjs            # si tocaste src/piFlujo.ts, src/planetas.ts o public/planet_index.json
node scripts/verificar_pi_posible.mjs    # si tocaste src/piPosible.ts o src/piPrecios.ts (o piFlujo.ts: Posible sale de su cuenta)
node scripts/verificar_pi_planificador.mjs  # si tocaste src/piPlanificador.ts o src/piCasilla.ts (o piFlujo.ts / piPosible.ts: el sostenido cuenta con calcularPiFlujo y la pista sale de Posible)
node scripts/verificar_pi_personajes.mjs # si tocaste src/piPersonajes.ts, src/entreno.ts o public/pi_edificios.json
node scripts/verificar_entreno.mjs       # si tocaste src/entreno.ts o src/planEstudios.tsx (Estudios tiene que dar lo mismo que en 033cdec)
node scripts/verificar_estilo.mjs        # si tocaste src/App.css: esquinas rectas fuera de su lista blanca
node scripts/verificar_fabricacion.mjs   # si tocaste src/fabCuenta.ts, src/fabReaccion.ts o src/fabCiencia.ts (o public/industry_rigs.json, bp_industry.json, bp_tree.json, invention.json)
node scripts/verificar_fab_stock.mjs     # si tocaste src/fabStock.ts (y cargo test si tocaste clasificar_fab_stock en Rust)
node scripts/verificar_pedidos_plan.mjs  # si tocaste src/pedidosPlan.ts o src/pedidosCalendario.ts (o fabCuenta.ts: el plan usa su matFactor, matQty y skillFactor)
node scripts/verificar_fab_plan.mjs      # si tocaste src/fabPlan.ts (o fabCuenta.ts, fabReaccion.ts, pedidosPlan.ts, pedidosCalendario.ts o pedidosObtencion.tsx: R15 compara con el plan de hoy y las familias se atan a sus grupos)
node scripts/verificar_fab_pedidos.mjs   # si tocaste src/fabPedidos.ts (o fabPlan.ts: F9 y F10 pasan por el plan de verdad)
node scripts/verificar_fab_calendario.mjs # si tocaste src/fabRanuras.ts, fabEnMarcha.ts, fabPosible.ts o fabCalendario.ts (o fabPlan.ts, fabCuenta.ts, fabReaccion.ts o pedidosCalendario.ts: las ranuras, quienPuede y lo que pide cada trabajo salen de ahí). Comparte el caso del Nyx con verificar_fab_plan: scripts/caso_nyx_fab.mjs
```

- ⚠️ **`Finished` sin `Compiling` NO es un build verde.** Si cargo no recompiló, no probaste nada.
- ⚠️ **dev ≠ release.** Hay fallos que solo salen en la build de producción. Lo que se afirma de
  una release se comprueba en el `.exe` de release.
- ⚠️ `audit_i18n.py` es puerta, no opcional: saltársela ya hizo salir 17 cadenas solo en español.
- ⚠️ **En esta consola (Windows, cp1252), `audit_i18n.py` se lanza con `PYTHONIOENCODING=utf-8`.**
  Sin eso, el emoji de su mensaje de ÉXITO revienta al imprimirse y el traceback tapa el veredicto:
  parece que la puerta ha fallado cuando ha pasado. Una puerta que parece fallar cuando pasa es una
  puerta que la gente deja de mirar. El veredicto real es el código de salida (0 / 1), no el texto.
- ⚠️ **`verificar_entreno.mjs` también necesita la historia**: compara la cuenta del tiempo de
  entrenamiento con la de Estudios tal como estaba en `033cdec`, antes de moverla a `src/entreno.ts`.
- ⚠️ **`verificar_fabricacion.mjs` y `verificar_fab_stock.mjs` también necesitan la historia**: su
  parte A ejecuta el código de industria tal como estaba en `aeb3fb3` (antes de sacarlo a módulos)
  y exige que dé lo mismo BIT A BIT. Sin historia dan error a propósito. Si cambias una cuenta A
  PROPÓSITO, la parte A caerá: es lo esperado; se cambia la prueba en el mismo commit y se dice.
  `verificar_pedidos_plan.mjs` no la necesita: sus pruebas de que puede fallar son copias
  retocadas de `src/` en una carpeta temporal.
- ⚠️ **`verificar_pi.mjs` necesita la historia de git.** Dos de sus controles sacan cuentas viejas
  con `git show` y exigen que fallen: la de `4e165df` (los casos del llenado) y la de `df14163` (las
  migajas de lo guardado). En un clon sin historia (`--depth 1`) da error A PROPÓSITO: saltarse
  esos controles en silencio dejaría la batería sin dos de las pruebas de que puede fallar.

## 📦 SDE — antes de integrar uno nuevo

```
python scripts/sde_check.py      # ¿nos importa esta release? qué tablas y qué extractores
```

1. 🚨 **LOS ZIPS DEL SDE VIVEN EN LA CARPETA HERMANA**, no en la de dentro:
   **`../documentacion/sde-source/`** visto desde la raíz del repo. Los 28 extractores sin
   argumentos hacen `sorted(glob(RAIZ/".."/"documentacion"/"sde-source"/"*jsonl.zip"))[-1]`.
   Bajar el zip a `documentacion/sde-source/` (la de dentro) lo deja donde NADIE lo lee, y —peor—
   una comprobación escrita con esa misma ruta relativa **imprime el zip nuevo en verde mientras
   los extractores usan el viejo**. Pasó el 26-11 y lo cazó quien ejecutaba, no quien lo escribió.
2. **Comprueba el NOMBRE del zip**, con la ruta de los extractores. Un zip bajado como
   `...-jsonl (1).zip` **no encaja en el glob** y usarán el viejo EN SILENCIO. Mejor aún: leer el
   `buildNumber` de dentro del propio zip, que no depende de cómo se llame el fichero.
3. **Orden de regeneración** (no hay lanzador, se lanzan a mano):
   `extract_ships` → `extract_neweden` → `extract_industry_sde` → `extract_bp_tree` →
   `extract_industry_rigs` → `extract_rig_targets` → `extract_places_i18n` /
   `extract_ship_names_i18n` / `extract_ship_cargo` → el resto (entre ellos `extract_planet_index`,
   que no depende de ningún otro: el nombre de cada colonia en Planetología). Y al final
   `build_pi_p0_planets.py`, que lee `market_types.json` y el SDE (el nombre en español de los P0):
   `sde_check.py` no lo descubre, porque solo mira `extract_*.py`.
   Solo `bp_tree`, `industry_rigs` e `industry_sde` reciben `<zip> <public>`; los demás, nada.
4. **LA PRUEBA DE ORO para cualquier cambio en un generador**: ejecútalo con el SDE **ANTERIOR** y
   exige que reproduzca **byte a byte** el fichero que ya existía. Si no lo reproduce, el que está
   mal es el generador.
5. **Revisa el diff CLAVE POR CLAVE, no por líneas**: casi todos esos JSON son una sola línea
   minificada y `git diff` no dice nada útil de ellos.
6. **`sde_check.py --guardar-base` solo AL FINAL**, con la regeneración ya revisada.

## 🏷️ RELEASE

- **La versión va en SEIS sitios**: `package.json` · `package-lock.json` (×2) ·
  `src-tauri/tauri.conf.json` · `src-tauri/Cargo.toml` · `src-tauri/Cargo.lock`.
- 🚨 **Cámbialos POR NÚMERO DE LÍNEA, nunca con un reemplazo global**: un reemplazo global destroza
  la entrada del changelog de la versión anterior, que debe quedarse como está.
- `releaseDraft: true`: CI sube a un BORRADOR. Nada llega a nadie hasta publicarlo a mano.
- **El repaso del changelog es obligatorio.** Ha cazado cifras falsas en cuatro releases seguidas.
  **No afirmes un número que no hayas contado.** Si no lo has medido, no se escribe.

## ✍️ ESTILO

- **Antes de tocar interfaz, lee `docs/ESTILO.md`**: el color solo es juicio, todo color sale de
  las variables del tema, iconos de EVE sin emoji, contraste AA en todos los temas, y las piezas
  `ko-*` que hay que usar en vez de inventar otras.
- **Comentarios que explican la TRAMPA y el PORQUÉ**, no lo que hace la línea. Si algo está escrito
  de una forma rara, el comentario dice qué pasó cuando se escribió de la forma obvia.
- **Mensajes de commit**: en español SIN acentos (compatibilidad de terminal), título corto, y
  cuerpo que cuenta qué estaba mal, por qué, y con qué se comprobó. Terminan con los trailers de
  atribución que ya usan los commits anteriores — míralos con `git log -1`.
- No reescribas historia publicada. Si algo publicado está mal, se corrige con un commit nuevo que
  lo diga.
