# Dónde estamos — actualizado 2026-12-04 (v0.60.0 PUBLICADA, `v0.60.0` = `87a61d2`; en `origin/main` hasta `a847455` (Fabricación fases 0 a 3, sin publicar); en local y sin push: Fabricación fase 4a —los pedidos desde la sección—, sus dos retoques y este HANDOFF)

> Léelo ANTES de empezar nada. Y **actualízalo al terminar**: este fichero existe para que una
> sesión nueva arranque sin que nadie le recuente la historia. Si miente, hace más daño que bien.
> Las reglas que no se negocian están en `CLAUDE.md` (raíz).

## ▶ RETOMAR AQUÍ (04-12, tarde) · Fabricación, 4a: los dos retoques de «Visto en pantalla (17:05)». En local y SIN push; SIN ver en pantalla

**Estado:** sección «Visto en pantalla (04-12, 17:05)» del brief de la 4a (no sube). Dos commits encima
de los de la 4a, `ed0651d` y `63d92c8`, y este HANDOFF. Sin push. Ninguna cuenta cambia.

1. **Fuera `window.confirm`** (`ed0651d`). En la app no pregunta: la papelera de un pedido lo borraba
   sin más, y así está en la versión publicada. Los tres sitios (pedidos en Plan de producción, la
   ficha de Industria, el plan de Escalaciones) y el formulario de pedido borran ahora con UNA pieza,
   **`src/borrarDosPasos.tsx`**: el botón pasa a la pregunta, en su sitio, con «Sí, borrar» y «No»;
   «No», pulsar fuera o Escape la deshacen; el foco va a «No»; mientras borra, espera. De Industria y
   Escalaciones solo cambia ese botón. **`scripts/verificar_dialogos.mjs`** (puerta «siempre», 3/3)
   prohíbe `confirm` / `alert` / `prompt` del navegador en `src/`, con los nueve `alert` que quedan
   en una lista exacta de pendientes (decidido con RoGiz7: ver el punto 25).
2. **Los pedidos se tocan aunque el plan no se calcule** (`63d92c8`). Las tarjetas salen de la lista
   de pedidos (`tarjetasObjetivos`), no del plan: sin plan, sin barra ni fecha, pero con Editar,
   prioridad, estado y borrar. La franja del error dice con qué pedido falla (`pedidosQueRompen`:
   cada activo calculado solo; el plan no se parte). Separar «un objetivo roto, el resto con plan»
   obligaría a tocar `fabPlan.ts`: no se ha hecho. **Ningún pedido real rompe hoy el plan** (los
   4.093 productos, con 1 y 1.000 unidades, y cantidades raras): el caso es inventado y está pintado
   en Node. `verificar_fab_pedidos` 27/27 (F11, F12).

**Por mirar en pantalla, en orden:**
1. La papelera de un pedido en Plan de producción (activos y cerrados): pregunta, «No», Escape y
   pulsar fuera la deshacen; «Sí, borrar» borra.
2. Lo mismo con la ficha de Industria (✕) y con «Borrar plan» en Escalaciones.
3. «Borrar pedido» dentro del formulario de Fabricación.
4. Que la fila de objetivos de Plan salga igual que antes con el plan calculado, y que mientras
   carga se vean ya las tarjetas (sin fecha), no «No hay pedidos activos».

## ▶ ANTES (04-12, tarde) · Fabricación, fase 4a: los pedidos desde la sección. VISTO (04-12, 17:05)

**Estado:** `documentacion/brief-fabricacion-4a-pedidos.md` (no sube), encima de `a847455`. Cuatro
commits, de `0f95ea6` a `2c905de`, y este HANDOFF. Sin push. Rust, tablas, `fabPlan.ts`, el
calendario, Posible e Industria, sin tocar: ninguna cuenta cambia (las puertas, con sus números de
antes: fab_plan 77, fab_calendario 58, fab_stock 25, fabricacion 49, pedidos_plan 28, estilo 6).

**Qué hace:** apuntar, cambiar y borrar un pedido, y decir de qué pedido es un trabajo, sin salir de
Fabricación. Mismos comandos (`order_save`, `order_delete`, `order_job_set`, `orders_list`,
`order_jobs_list`) y mismas tablas que Plan de producción, que sigue entera al lado hasta la 4f.
Abrir la sección no escribe nada.

**Piezas:**
- **`src/fabPedidos.ts`** (puro) con **`scripts/verificar_fab_pedidos.mjs`** (21/21: F1–F10 con
  pedidos inventados, F9 y F10 por el `fabPlan` de verdad, y once versiones equivocadas). Orden de
  los activos (`sortOrders`), cerrados, lista de productos, nombre de un pedido en un selector, de
  quién es un trabajo (`asignacionDe`, `paraDe`), opciones del selector, lo que va a `order_job_set`
  y el estado que Koru propone (`estadoPropuesto`).
- **`src/pedidoForm.tsx`**: EL formulario, para las dos pantallas. Lo de una sola entra por ranuras:
  `extra` (Plan de producción mete ahí su «Jobs y pedidos», ahora `JobsDelPedido` en `pedidos.tsx`,
  igual que antes) y `onBorrar` (Fabricación borra desde él, en dos pasos en la página). Sin emoji.
- **Plan** (`fabPlanVista.tsx`): «Nuevo pedido» junto a «Objetivos»; el formulario debajo de los
  objetivos; en cada tarjeta Editar, ▲ ▼, «Prioridad manual», la nota, «Marcar en curso» / «Marcar
  listo» (solo cuando Koru lo propone, como hoy) y el selector de estado; «Pedidos cerrados (N)»
  plegado debajo. Un pedido nuevo queda elegido.
- **En marcha** (`fabEnMarchaVista.tsx`): «Para: …» y el selector de pedido en cada trabajo, en Visual
  y Tablas; «asignado a mano»; lo de un pedido cerrado, «(cerrado)».
- **`fabricacion.tsx`**: guarda, borra y asigna; un fallo sale en la franja «No se pudo guardar» y el
  formulario se queda abierto con lo escrito.

**Decidido al hacerlo (para revisar):**
- «Marcar en curso» y «Marcar listo» son PROPUESTAS, como en Plan de producción: listo cuando el
  casco no lanza nada, no le falta nada y lo que le llega de trabajos ya está entregado; en curso
  cuando está pendiente y el plan le reparte algún trabajo. El selector deja cualquier estado.
- Un trabajo asignado a mano a un pedido activo cuyo plan no lo usa dice «Para: … (su plan no lo
  usa)», en vez de «Sin objetivo».
- La lista de productos: comprobado que no deja elegir uno que solo sale de reacción (4.093
  productos con plano de fabricar; ninguno es también salida de una fórmula).
- En la pantalla vieja cambian tres cosas pequeñas del formulario: sin emoji, un aviso si el precio
  no se entiende, y se monta de nuevo en cada apertura (con ✎ en otro pedido sin cerrar el primero,
  seguía con lo escrito del anterior).

**Comprobado** en Node (esbuild + `react-dom/server`, pedidos inventados): la tarjeta pinta «· ✓» con
entrega a 30 días y «· 5 días tarde» con una pasada; el selector de En marcha con un trabajo
automático y otro asignado a un pedido cerrado; en los dos idiomas.

**Por mirar en pantalla, en orden:**
1. «Nuevo pedido»: elegir producto, guardar; queda elegido y su plan sale. Sin producto no guarda.
2. Ese pedido en Plan de producción, igual (cliente comprobado, fecha, precio «5,2b», nota).
3. Editar desde la tarjeta y desde Plan de producción, y que cada pantalla vea lo de la otra.
4. ▲ ▼ y el orden de las tarjetas; «Prioridad manual: +N».
5. Cambiar el estado; el pedido pasa a «Pedidos cerrados» y se reabre desde allí.
6. Borrar en dos pasos («Sí, borrar» / «No»).
7. Con fecha de entrega: «· ✓» o «N días tarde» en la tarjeta.
8. En marcha con trabajos de verdad: cambiar el pedido de uno, «asignado a mano», volver a
   Automático; y que «Jobs y pedidos» de Plan de producción diga lo mismo.
9. Un fallo al guardar (difícil de provocar): la franja y el formulario abierto.

## ▶ ANTES (04-12, tarde) · Fabricación, fase 3: los seis retoques vistos en pantalla. SUBIDO (`a847455`)

**Estado:** sección «Visto en pantalla (04-12, 14:40)» del brief de la fase 3 (no sube). RoGiz7 vio
el paso 2 con su plan (sin trabajos en marcha): ranuras, Posible, el objetivo sin fecha y las cifras
cuadran. Seis retoques en `5f1fe63`, **sin volver a ver en pantalla**:
1. Cola: columna «Material de fuera» («lo tienes» / «te falta X» / «te faltan N tipos»); la fila abre
   la pieza en Plan. Sale de `Corto.deFuera` en `fabPosible.ts`: ni de otro trabajo del plan ni
   cubierto por lo que está en marcha. Lo que la cola dice «ya» sigue siendo la regla C4 (para la
   fecha); la columna dice qué falta conseguir antes.
2. Posible: con lo de otra estación o una nave que no llega, `Donde.resto` (la siguiente pista) y
   «…; el resto, <pista>».
3. En marcha: personaje sin trabajos = una línea; orden: con trabajos, ranuras, nombre.
4. Plan: las siete cifras en una fila (`.kpis.fpl-cifras`); por debajo de 1100 px, 4 + 3.
5. Tarjeta sin fecha: la pieza pulsable, sin skills. La tarjeta es ahora un div con rol de botón.
6. Niveles de skill en romanos en toda la sección: `skillsTexto` en `fabPlanComun.tsx`.

`verificar_fab_calendario.mjs`: **58/58** (A11, B8 y tres versiones equivocadas nuevas).

**Por mirar en pantalla:** que la columna «Material de fuera» case con Posible pieza a pieza, y la
franja de cifras del Plan a tu ancho de ventana (el corte de 1100 px está puesto a ojo).

## ▶ ANTES (04-12, tarde) · Fabricación, fase 3 PASO 2: las pantallas En marcha, Posible y la fecha en Plan. VISTO (04-12, 14:40)

**Estado:** sección «Visto bueno al paso 1 (04-12, 14:20)» del brief de la fase 3 (no sube), encima
del paso 1. Commits `f79db83` (el precio por unidad en la tarjeta Comprar y `fechaCorta`, LA forma
de escribir una fecha en la sección), `9c8b85a` (Posible da `seg` y `receta`), `dfe74cb` (las
pantallas, sin enchufar), `c273108` (las pestañas y la fecha en Plan) y este HANDOFF. Sin push. Rust,
`fabPlan.ts`, `pedidosCalendario.ts`, Industria, Plan de producción y los datos del piloto, sin tocar.

**Piezas:** `src/fabEnMarchaVista.tsx`, `src/fabPosibleVista.tsx`, `src/fabCalendarioVista.tsx` (la
cola «Lo siguiente», lo bloqueado y la fecha del objetivo). En `src/fabPlanComun.tsx`, lo común a las
tres pestañas: conmutador, franja de hangares y fichas de instalación.

**Decidido al hacerlo (para revisar en pantalla):**
- **Posible va en UNA forma (tablas), sin Visual / Tablas**: son frases por trabajo; unas teselas
  dirían lo mismo. El brief pedía decirlo en vez de forzar dos pantallas iguales.
- **Plan se queda MONTADO (oculto)** al cambiar de pestaña: guarda objetivo, filtro y pieza abierta.
  Por eso Visual / Tablas vive en `fabricacion.tsx` y baja por props: con un `usePref` propio, Plan
  seguía con el valor viejo.
- **Las skills de ranura** (3387, 24625, 45748, 45749) se leen ahora en Fabricación: sin ellas todos
  salían con una ranura.
- **La cola se ordena por inicio**, con las partes de una pieza juntas y en orden (el calendario la
  da por fin, y la parte 2 salía antes que la 1).
- «Las fechas cuentan desde…» cuenta los tipos a comprar, a sacar de otras vías y a traer (el brief
  decía «comprar y traer»; las otras vías también se dan por puestas).
- Trocear comparte preferencia con Plan de producción (`koru_ped_trozo`).

**Visto por RoGiz7 (04-12, 14:40)** sin trabajos en marcha: lo de trabajos corriendo (pausado, más
trabajos que ranuras, para recoger, lo programado en hueco) sigue solo pintado en Node.

## ▶ ANTES (04-12, tarde) · Fabricación, fase 3 PASO 1: la cuenta de En marcha, Posible y el calendario. VISTO BUENO (04-12, 14:20)

**Estado:** `documentacion/brief-fabricacion-3-en-marcha-posible-calendario.md` (no sube), solo el
paso 1, encima de `c32dc65` (la fase 2, subida). Sin push. **No hay pantalla todavía**: el paso 2 no
se empieza hasta que RoGiz7 dé el visto bueno a las fechas del calendario. Rust, sin tocar
(`orders_wip` ya trae personaje, actividad, estado y fin). `fabPlan.ts` y `pedidosCalendario.ts`,
sin tocar.

**Piezas (todas puras):**
- `src/fabRanuras.ts` — ranuras por personaje y clase (`ranurasDe` de Pedidos, importada; reacción
  con cero sin Reactions), `trabajosDeWip` (de `orders_wip` a trabajos en unidades) y `libreDesde`.
- `src/fabEnMarcha.ts` — los trabajos sin recoger, su situación y para qué objetivo (por los `jobId`
  de `partesEnMarcha`), con sus cifras.
- `src/fabPosible.ts` — runs posibles con lo de «aquí», grupos, quién puede con ranura libre y dónde
  está lo que falta. `pideMateriales` repite la cuenta de R5/R6 del motor: la prueba exige que dé
  BIT A BIT los `materiales` de cada pieza.
- `src/fabCalendario.ts` — el núcleo (`repartir`, no sabe nada del catálogo) y el adaptador
  (`calendarioDelPlan`).
- `scripts/verificar_fab_calendario.mjs` (**53/53**, puerta nueva en `CLAUDE.md`) y
  `scripts/caso_nyx_fab.mjs` (el caso del Nyx, sacado de `verificar_fab_plan.mjs` sin cambiar nada:
  sigue 77/77).

**El caso fijo de la fase 3 salió a la unidad a la primera:** ranuras, cifras de En marcha y los 19
trabajos de Posible con todos sus materiales cortos.

**Decidido con RoGiz7 (04-12):** la cota de C6 con troceo es la cadena con la parte MÁS GRANDE de
cada pieza; la del brief (cada pieza entera) solo vale sin trocear, porque con troceo las partes de
una pieza corren a la vez (Nyx a 24 h: 17,5 días frente a una cota de 25,9).

**Decisiones que el brief no cubre, para revisar con el visto bueno:**
- Lo que ESPERA a una pieza que nadie puede lanzar tampoco se programa («bloqueado»): programarlo
  como si el material ya estuviera daría fechas que no existen en «lo siguiente».
- Un trabajo PAUSADO ocupa su ranura hasta su fin (si ya pasó, hasta ahora): ESI no dice cuándo se
  reanuda.
- Con más trabajos que ranuras (se bajó una skill con trabajos dentro), las ranuras se liberan al
  ritmo de los ÚLTIMOS en acabar.
- «Dónde está lo que falta» con una vía guardada que no es ninguna de las conocidas: sale como esa
  vía, tal cual.

**Pendiente de contrastar con el juego:**
- **El tope de 30 días por parte de más de una run (C5)** lo dio RoGiz7 de memoria.
- **No se mira dónde está el plano** al decir «puedes lanzar ya»: tiene que estar en la instalación.
  La pantalla lo dirá en una línea.

## ▶ ANTES (04-12, tarde) · Fabricación, fase 2: la pieza abierta y la vista Tablas. SUBIDA (`c32dc65`)

**Estado:** `documentacion/brief-fabricacion-2-pieza-y-tablas.md` (no sube), pasos 1 y 2, encima de
`f37460e` (la fase 1, ya subida). Sin push. Rust, sin tocar. Industria, Plan de producción y el
esquema de la BD, sin tocar.

**RoGiz7 la vio con su Nyx (04-12, 13:30):** las cuentas cuadran (runs, «lo que pediría», duración
de la reacción, la lista de la compra suma lo que dice la cabecera). Pidió cuatro retoques de
pantalla (sección «Visto en pantalla (04-12, 13:30)» del brief), hechos en `6b69ffb` y **SIN volver a
ver**: «Solo el trabajo: los materiales van aparte» bajo el coste; Minar, Planetología y LP en un
renglón «Otras vías» (salvo la vigente, que sigue en tarjeta); el precio por unidad con dos
decimales por debajo de 1.000 ISK en la lista de la compra; y el total de m³ en «Hay que mover».
«Copiar lista» ya está probada en el juego: la compra múltiple la acepta entera (31 tipos). El
resumen con una pieza abierta se queda arriba, como está (decidido con RoGiz7).

**Segunda tanda (04-12, 13:45), `33e54a9`, SIN ver en pantalla:**
- La vía guardada que Koru no sabe contar (`traer`…) es ahora una tarjeta más en la pieza abierta, la
  vigente, con «Elegida» y su texto. No se puede elegir; «Volver a la vía por defecto» saca de ella.
- «A comprar» del resumen dice los m³ y lleva «Copiar lista» y «Ver lista»; cifra nueva «Hay que
  mover» (neutra) con sus m³ y «Ver lista». «Ver lista» = pulsar Tablas + cerrar la pieza + foco en
  la tabla. Así se llega a las dos listas también desde Visual.
- **`src/fabListas.ts`** (nuevo, puro): la compra, lo que hay que mover, sus sumas y el texto que se
  copia. Lo usan el resumen, las tablas y la clave de los precios. `verificar_fab_plan.mjs` gana su
  batería E y siete cuentas equivocadas: **77/77**. El filtro que queda en la tesela
  (`fabPlanVista.tsx`, el precio de UNA pieza) no es una lista y no se ha movido.

**Paso 1 — dos añadidos al motor (`src/fabPlan.ts`):**
- **`siLaHicieras` ampliado (1a):** ya no es solo de las sin decidir, sino de TODA pieza con plano o
  fórmula publicados que no despliega (vía comprar, minar…) y a la que le falta algo. Con el plano
  tuyo, con tu ME; si no, a ME 0. El tipo gana `tuyo` y `me`. El plan no cambia.
- **`quienPuede(receta, personajes)` (1b)** y **`recetaTrabajo`**: los aptos del más rápido al más
  lento con su duración, para la vía que la pieza usa o la que no. El primero da `trabajoSeg` bit a
  bit (A15 lo exige en las 19 piezas con runs del Nyx).
- `verificar_fab_plan.mjs`: **66/66**. A14 reproduce a la unidad las trece de
  `fab-plan-caso-nyx-fase2.json`. Ningún número esperado de las 58 de antes cambia: A6 y B5 comparaban
  el mapa o la entrada ENTEROS y ahora miran lo mismo que miraban (las sin decidir, con sus campos de
  la fase 1). Seis cuentas equivocadas nuevas, todas caen.

**Paso 2 — la pantalla:**
- `src/fabPlanComun.tsx` — lo que comparten Visual, Tablas y la pieza abierta (nombres, barra,
  selector de vía, formatos). Sacado sin cambiar la pantalla (comprobado en Node, texto idéntico).
- `src/fabPiezaAbierta.tsx` — tablero B. Sustituye a las bandas; Escape o «Volver al plan» vuelven
  con el mismo filtro, la misma vista y la misma altura. Una tarjeta por vía válida, SIN veredicto.
  Coste con `costeFabricar` / `costeReaccion` e índice del sistema de la ficha (`get_industry_index`,
  `get_type_adjusted_prices`, como Industria). La tesela es pulsable con teclado (`role="button"`:
  no puede ser un <button> porque lleva dentro el selector).
- `src/fabPlanTablas.tsx` — tablero C, con el conmutador de Planetología (`koru-fab-vista`): piezas
  por etapa, lista de la compra con «Copiar lista» y lo que hay que mover.
- **«Copiar lista» (nombre, tabulador, cantidad) NO está probado en el juego.** Lo prueba RoGiz7.

**Deuda para la fase 4** (con Resultados, y cuando se retire Plan de producción):
- Minar, Planetología y LP solo enlazan a su sección. Las estimaciones de `pedidosObtencion.tsx` (tu
  ritmo de minería por mena, lo que dan tus colonias, la mejor oferta de LP) no se han portado.
- **El coste COMPLETO de fabricar** (el trabajo + lo que te falte por comprar, a varios niveles; lo
  que falte por comprar seguirá saliendo de `fabListas.ts`). Hoy
  la tarjeta da solo el del trabajo y lo dice; al lado de «Comprar», que sí es todo, se leía como si
  fabricar costara treinta veces menos.

**Visto en la fase 2 y no tocado:**
- **`costeFabricar` y `costeReaccion` revientan con un plano sin materiales** (`act.in` sin
  definir: el punto 10 de abajo). La pieza abierta lo esquiva y lo dice; las funciones no se tocan.
- **Con «Todos juntos», las tarjetas de las vías NO elegidas** de una pieza que sale en varios
  objetivos no tienen cuenta: `siLaHicieras` va por objetivo y no se suma. La pantalla lo dice y
  pide elegir un objetivo.
- **Elegir en una tarjeta la vía que ya es la de por defecto la GUARDA** (queda «Elegida»); para
  volver a «Por defecto» hay un enlace aparte. Es lo mismo que hace el selector.
- **Escape con un desplegable nativo abierto** depende del navegador: lo normal es que cierre el
  desplegable y no la pieza, pero no se ha visto.
- **El formato de las cifras es de todo Koru y no casa entre sí**: punto decimal en ISK (`fmtIsk`:
  «6.30 B», y desde los retoques «15.37» en el precio por unidad de la lista de la compra) y coma en
  días y porcentajes («3,5 d», «4,52 %»). No se toca aquí.
- **Una vía guardada que no es válida** (`traer`…) sale con el texto «no sabe contar» aunque sea una
  vía conocida guardada para una pieza que ya no la admite (p. ej. «fabricar» de algo cuyo plano dejó
  de publicarse): no se distingue un caso del otro. No se ha visto en ningún piloto.

## ▶ ANTES (04-12) · Fabricación, fase 1, PASOS 1 y 2: el stock, el motor y la pestaña Plan. SUBIDA (`f37460e`)

**Estado:** los pasos 1 y 2 de `documentacion/brief-fabricacion-1-el-plan.md` (no sube; lee también
sus secciones «Decisión tras tu parada del paso 1» y «Visto bueno al paso 1», al final). Encima de
`608d3b9`, sin push. **RoGiz7 la abrió con su Nyx (04-12, 12:20)**: las cifras cuadran a la unidad
con la pantalla vieja. Pidió ocho retoques de pantalla (sección «Visto en pantalla» del brief), ya
hechos en `1e01f42` y SIN volver a ver en pantalla. Industria y el Plan de producción no se han tocado (ni
`pedidosPlan.ts`, ni `pedidosCalendario.ts`, ni `pedidosObtencion.tsx`), ni el esquema de la BD.

**Paso 2 — la sección «Fabricación»** (clave `fabricacion`, grupo Industria, debajo de Plan de
producción), una sola pestaña «Plan»:
- **`src/fabricacion.tsx` solo carga.** El stock, personaje a personaje con `get_fab_stock`, tres a la
  vez. El que no tiene el permiso de assets (o tiene el acceso retirado), el que falla y el que llega
  INCOMPLETO no entran a medias: salen en una franja ámbar y el plan cuenta sin ellos, diciéndolo.
  Igual con las skills: `get_skill_levels_all` (Rust) omite sin avisar al personaje sin token, y la
  sección lo dice en otra franja. Cada error de carga sale en pantalla (no hay catch vacío).
- **`src/fabPlanVista.tsx` pinta el tablero A:** cifras · objetivos (uno, o «Todos juntos») ·
  instalaciones («Fabricar en» con la clave de siempre, `koru_bom_facility`; «Reaccionar en» con la
  nueva `koru_fab_reactor`, oculto si ninguna ficha tiene reactor) · filtros con su cuenta y la
  leyenda · bandas por etapa (la materia prima, por familias) con sus teselas. El selector de vía de
  la tesela guarda con `sourcing_set` y el plan se rehace entero; «Por defecto» borra la guardada.
- **En `fabPlan.ts`, dos piezas para la pantalla:** `viaPorDefecto` (la regla R2, sacada para que el
  selector diga lo mismo que el motor) y `juntarObjetivos` («Todos juntos»: suma por tipo, la etapa más
  alta en la que aparece, y el estado decidido con lo sumado). `verificar_fab_plan.mjs` pasa a 58/58.
- **«Listo, como mínimo» NO se pinta** (retoque 5): R10 en una sola ranura daba 121 días con una
  reacción de 514 runs. El motor la sigue calculando y la prueba la sigue mirando; vuelve a pantalla
  con el calendario de ranuras (fase 3). En su sitio, «Trabajo por lanzar» en tiempo de ranura.
- **Los bloques de combustible van en «piezas intermedias», y es la REGLA** (RoGiz7, 04-12): la etapa
  dice qué ES la pieza, no de dónde la sacas. Lo mismo una reacción que compras: sigue en «reacciones».
- **Sin abrir la pantalla**, la vista se renderizó en Node (esbuild + `renderToString`) con un plan de
  prueba: con pedidos, sin pedidos, sin plan y con un plano sin materiales. No revienta. Eso NO
  sustituye a mirarla.

**Paso 1 — piezas:**
- **`get_fab_stock` (Rust, `commands.rs`)** — los assets de UN personaje, cada montón subido a su
  raíz y clasificado: hangar · bodega · montado · ensamblada · recuperación (`clasificar_fab_stock`,
  pura, 7 pruebas de `cargo test`). Bodega = lo que cuelga de la nave ensamblada más cercana con
  `Cargo`, `FleetHangar`, `ShipHangar`, los que acaban en `Hold` (lista del enum de ESI, 89 valores)
  y, POR EL NOMBRE, `SpecializedMaterialBay` y `MoonMaterialBay`. Lo demás, montado. Dice si la
  foto está completa. El front aún no lo llama: la carga personaje a personaje es del paso 2.
- **`repartirStock` en `src/fabStock.ts`** — aquí · nave · fuera (lo que cuenta) y montado ·
  ensambladas · recuperación (lo que no). Las dos instalaciones (fabricar y reaccionar) son un solo
  «aquí» en esta fase; moverlo entre ellas es de Transporte. `verificar_fab_stock.mjs` pasa a 25/25.
- **`src/fabPlan.ts`** — el motor nuevo (R1–R14 del brief). Lo de fondo: las vías DESPLIEGAN
  (`fabricar` y `reaccionar`), la demanda se AGREGA por tipo (R3), «sin decidir» con su «si la
  hicieras», «como mínimo» de abajo arriba. «Libre» (R8) es solo stock FÍSICO: los sobrantes de R5
  cubren al objetivo siguiente pero no son libres.
- **`scripts/verificar_fab_plan.mjs`** (54/54): A) el caso fijo del Nyx a la unidad, copiado como
  literales; B) once casos pequeños, uno por regla; C) R15 sobre el catálogo entero; D) 22 cuentas
  equivocadas, cada una tumba su caso.

**R15, medido:** con todos los planos tuyos a ME 10, de 4.093 productos 4.036 salen iguales, 16
difieren por R3 (todos módulos T2 «Polarized», analizadores y drones: mismas runs, una unidad menos
de algún material al redondear una vez en vez de por rama) y 40 por R13 (los que se piden a sí
mismos). Sin ningún plano tuyo: 4.052 iguales y los 40 de R13. **Ninguno por otra cosa.** El
Apotheosis (plano sin materiales) no se puede comparar: el plan de hoy revienta con él (ver 15).
La duración del casco, idéntica a la del calendario de hoy en todos los comparados.

### ▶ ANTES (03-12) · Fabricación, fase 0: la cuenta sale de la pantalla. SUBIDA (`608d3b9`)

**Estado:** nueve commits encima de `aeb3fb3` (lo que hay en `origin/main`), de `83beeb6` al de este
HANDOFF. **Sin push.** De Rust, solo tres comentarios (el último commit: nombres fuera). El brief es `documentacion/brief-fabricacion-0-la-cuenta-fuera.md`
(no sube), con su «Decisión tras el paso 0» al final.

**Qué es:** las fórmulas de industria vivían dentro de `industry.tsx` (y algún trozo dentro del JSX)
y los casos contrastados con el juego solo existían como comentarios. Se han sacado a módulos puros
CORTANDO Y PEGANDO, sin cambiar ninguna cifra de pantalla, y cada caso del juego es ahora una prueba
que puede fallar. `industry.tsx` pasa de 3.842 a 3.192 líneas (−650).

**Piezas:**
- **`src/fabCuenta.ts`** — fabricar: bonos y tiempo de la ficha, factor de material, árbol, coste
  del trabajo, coste por unidad del build-vs-buy, lista de la compra y el % del veredicto 🔧/🛒.
  `pedidos.tsx`, `pedidosPlan.ts` y `pedidosCalendario.ts` importan de aquí (antes había copias).
- **`src/fabStock.ts`** — el stock total y el de la instalación. Con `verificar_fab_stock.mjs` (9/9).
- **`src/fabReaccion.ts`** — reaccionar: bonos, familia, árbol, hojas, compra, coste y duración (que
  antes se calculaba dentro del JSX).
- **`src/fabCiencia.ts`** — inventar y copiar: probabilidad, VEO, tasa, tiempo por intento, niveles,
  decryptors, cadena hacia atrás, datacores que faltan, y la copia con su bruto TRUNCADO.
- **`scripts/verificar_fabricacion.mjs`** (49/49), en tres partes:
  A) cada cuenta del módulo contra el texto de `aeb3fb3` ejecutado tal cual, en miles de entradas
  al azar con los JSON de verdad, BIT A BIT (necesita la historia de git);
  B) los casos del juego con los números a mano (valor exacto con 1e-6 Y el entero del juego con
  `Math.round`, nunca `floor`);
  C) doce cuentas equivocadas conocidas, cada una tumba su caso, y dos cambios en el texto viejo que
  la parte A tiene que ver.
- **`scripts/verificar_pedidos_plan.mjs`** (28/28): lo que hacen HOY el plan y el calendario de
  Pedidos (P1–P9, C1–C5), con catorce cambios pequeños sobre una copia de `src/` en una carpeta
  temporal que tumban cada uno su caso. No necesita historia.

**Casos del juego:** reproducidos a la unidad el 1, 2, 3, 3b, 4 (más un 4b que distingue `ceil` de
`round`, porque el 4 no lo distingue), 5, el tiempo del 7, el 8 y el 9. **Con entradas
reconstruidas**, y lo dice el nombre de cada prueba: el 6 (VEO 8.066.700 y bruto 650.156: solo el
total y el impuesto son del juego), la tasa del 7 (índice sacado del total: fija la forma de la
fórmula, no el índice) y la probabilidad del 7 (skills 4/6). El 9 va **sin ficha**.

**Lo que ha dicho el código distinto del brief** (gana el código, y así está la prueba):
- a igual prioridad y fecha, los pedidos se desempatan por **id**, no por fecha de creación;
- el troceo del calendario calcula el número de partes con el personaje **más rápido**.

**Falta verlo en pantalla.** RoGiz7 compara capturas de Industria y del Plan de producción de antes y
de después, el mismo día (índices y precios ajustados cambian a diario). `cargo check` en verde tras
quitar los nombres de los comentarios de Rust (recompiló: `Checking koru-desktop`).

**Nombres en Rust, resuelto:** los tres comentarios de Rust que aún nombraban un sistema y una
estructura reales ya no lo hacen, y los dos nombres están en `nombres_privados.txt` (5 entradas).
Comprobado que `check_privacidad.py` SALTA si se vuelve a escribir uno en un comentario.

### Fabricación: visto y no tocado

Todo esto ya era así ANTES de la fase 0; arreglarlo cambiaría cifras o pantallas, y eso es de su fase.

1. **El filtro de «rig de laboratorio»** (`mat === 0` y coste o tiempo distinto de 0) deja pasar rigs
   que no son de esa actividad: los de solo TIEMPO de fabricación (p. ej. el 37148) y los de UNA
   actividad científica en las otras (un rig de copia abarata la invención, y al revés).
2. **La etiqueta «Impuesto de centro (X %)»** (y la cabecera en modo fabricar) enseña `st.tax`, el
   general, mientras el valor usa `taxFor(st, "mfg")`.
3. **La cabecera enseña el ME del plano abierto**, pero la cuenta usa el MEJOR ME que tienes.
4. **En Pedidos, `owned` junta el mejor ME y el mejor TE**, que pueden ser de copias distintas.
5. **La invención no avisa si faltan precios ajustados**: el VEO sale con lo que haya.
6. **`costeFabricar` y `costeUnidadFabricar` no cobran la misma tasa**: el segundo usa el impuesto
   GENERAL y toma el índice sin mirar si la ficha tiene planta. El veredicto 🔧/🛒 puede usar otro
   número que el coste de arriba. Comentado encima de `costeUnidadFabricar`.
7. **La cantidad de reacción no lleva el mínimo de 1 por run** que sí lleva fabricar: hay 205
   entradas de reacción con base menor que 38, donde la diferencia podría verse.
8. **Sin contrastar con el juego: el tiempo de copia CON rigs y estructura.** El único caso apuntado
   (459 s / 45.900 s) cuadra sin ficha.
9. **40 productos se piden a sí mismos** en su receta: desplegarlos en el árbol revienta la pila.
10. **17 planos tienen fabricación sin materiales** (16 sin publicar y el 29267): abrir uno revienta
    el panel («a.in is not iterable»).
11. **4 planos tienen invención sin producto** (`out` vacío): la pestaña Inventar revienta con ellos.
12. **Cada actividad elige el nivel de skills a su manera**: la copia toma el máximo de cada skill
    entre todos los personajes por separado (sin mirar requisitos); la duración de reacción, el mejor
    personaje APTO; la leyenda de reacción, cada personaje con el suyo.
13. **`secBand` manda a nula los sistemas entre 0 y 0,05** (se redondean a 0,0).

Los recuentos de 9, 10 y 11 están fijados en `verificar_fabricacion.mjs`: si un SDE los cambia, la
prueba lo dice.

Vistos en la fase 1 (paso 1), tampoco tocados:

14. **En el motor nuevo, una pieza cubierta con un SOBRANTE de un objetivo anterior sale
    «cubierta», no «esperando»**, aunque ese sobrante sale de un trabajo que aún no existe. Es lo que
    hace hoy el plan (P9) y se ha dejado así a propósito (decisión de RoGiz7, 04-12).
15. **El plan de hoy (`planOrders`) revienta con un pedido del Apotheosis** («act.in is not
    iterable»): es el mismo plano sin materiales del punto 10, ahora en Pedidos. El motor nuevo lo
    calcula (1 run, nada que pedir); `pedidosPlan.ts` no se toca.

Vistos en la fase 1 (paso 2), tampoco tocados:

16. **Una vía «fabricar» guardada desde Fabricación rompe el botón ↗ de la tabla de obtención de
    Plan de producción**: `pedidosObtencion.tsx` no conoce esa vía (`VIA["fabricar"]` no existe) y al
    pulsar revienta. Solo si ese tipo sale además como «falta» en el plan viejo. El fichero no se toca
    en esta fase.
17. **`get_skill_levels_all` (Rust) se salta en silencio al personaje sin token vivo.** La sección
    nueva lo dice; el calendario de Plan de producción, no.
18. **El stock de Plan de producción sigue dando cero en silencio si su lectura falla**
    (`.catch(() => setStockRows([]))` en `pedidos.tsx`). La sección nueva no lo usa.
19. **«Con plano te llega para N de M» solo sale con UN objetivo elegido**: R8 es por objetivo y en
    «Todos juntos» no se suma (el «libre» lo comparten). Desde los retoques la sección se abre con
    el primer objetivo, así que se ve de entrada.
20. **En «Todos juntos», un tipo que es el casco de un objetivo va con los cascos y sin selector de
    vía**, aunque en otro objetivo sea un componente. Eligiendo ese otro objetivo, el selector sale.

Vistos en la fase 4a, tampoco tocados:

21. ~~Si el plan no se puede calcular, la pestaña Plan no enseña los pedidos~~ **CERRADO** (`63d92c8`):
    las tarjetas salen de la lista de pedidos, y la franja dice con qué pedido falla.
22. ~~Plan de producción sigue borrando con `window.confirm`~~ **CERRADO** (`ed0651d`): en la app no
    preguntaba y borraba directamente. Ahora, en dos pasos en la página en todos los borrados.
23. **«Marcar listo» de Plan de producción y el de Fabricación no salen de la misma cuenta**: el viejo
    mira `planOrders` (`enHangar`, `recienEntregado`); el nuevo, el casco de `fabPlan`. En los casos
    normales coinciden; con stock repartido entre objetivos de otra forma, uno puede proponerlo y el
    otro no. Son propuestas: el clic es del piloto.
24. **«Jobs y pedidos» de Plan de producción ofrece pedidos cerrados del mismo producto** para
    asignar (`p.product_type_id === t.tid`); el selector de Fabricación, solo los activos (y el
    cerrado que ya tiene guardado).
25. **Quedan nueve `alert(` del navegador, que en la app con toda probabilidad tampoco se ven**: los
    cinco avisos de sincronización de `App.tsx` (killmails, histórico, reproceso, minería, wallet) y
    cuatro de las fichas de Industria, entre ellos «No se pudo guardar la ficha» y «No se pudo borrar
    la ficha»: **esos fallos estarían pasando en silencio**. No eran de este trozo. Están en la lista
    de pendientes de `verificar_dialogos.mjs`, que cae si aparece uno nuevo y si uno de la lista ya no
    está (al quitarlo, se quita de la lista en el mismo commit).
26. **Un objetivo que rompe el plan se lleva el plan entero**: la franja lo nombra, pero los demás
    objetivos tampoco tienen plan mientras tanto. Separarlo es de `fabPlan.ts`.

**Lo que esta fase ARREGLA en la sección NUEVA** (en las pantallas viejas sigue igual):
- **El stock:** se distingue aquí · dentro de una nave · en otra estación, y lo montado en naves, las
  naves ensambladas y lo que está en recuperación NO cuentan y se dice. Una lectura que falla o llega
  incompleta ya no es un cero.
- **Las vías:** `fabricar` y `reaccionar` despliegan su receta; sin plano tuyo la pieza sale «sin
  decidir» con su «si la hicieras», en vez de pedirse entera o fabricarse a ME 0 sin decirlo.
- **El 9** (los 40 ciclos: R13 no los despliega, y se marcan) **y el 10** (planos sin materiales, también
  el 15 en Pedidos): el motor nuevo los calcula sin reventar.

## ▶ ANTES (02-12, noche) · Planetología 3B, «Quién puede hacerlo»: en local y SIN push; SIN ver en pantalla

**Estado:** cinco commits encima de `a2d37f2` (lo que hay en `origin/main`), de `a79efff` al de este
HANDOFF. **Sin push.** El brief es `documentacion/brief-planetologia-3b-personajes.md` (no sube).

**Qué responde:** «para llevar un planeta más, ¿a cuál de mis personajes le falta menos?». Un bloque
al final del Planificador, en los dos modos, con dos casos: un planeta de extracción «como los
tuyos» (el nivel de centro de mando más alto de tus colonias con extractor) y uno de fábricas para
las avanzadas que escribas (el menor nivel en el que caben con su lanzadera). Lo que falta se mide en
TIEMPO de entrenamiento, con la cuenta de Estudios.

**Piezas:**
- **`public/pi_edificios.json`**, de `extract_industry_sde.py`: MW y tf de cada clase de edificio y
  del centro de mando por nivel, y los nombres de las dos skills (2495, 2505) en los dos idiomas
  (`skill_names.json` solo trae el inglés). ⚠️ **Los niveles 1 a 5 del centro de mando salen de tipos
  SIN PUBLICAR** («Limited», «Standard», «Improved», «Advanced», «Elite» … Command Center): si un SDE
  los quita, la regeneración falla y no escribe nada. Las cifras comprobadas a mano van en el script
  como guarda. La fábrica de alta tecnología solo existe en baldío y templado, y la guarda lo exige.
- **`src/entreno.ts`**: la cuenta del tiempo de entrenamiento, sacada TAL CUAL de Estudios. Con
  **`scripts/verificar_entreno.mjs`** (8/8), que la compara con la de antes (git, `033cdec`).
- **`src/piPersonajes.ts`** (la cuenta, pura) con **`scripts/verificar_pi_personajes.mjs`** (29/29).
- **`src/piPersonajesVista.tsx`**: la carga y el bloque, en Visual y en Tablas. La carga es de TODOS
  los personajes de Koru, al abrir el Planificador; las colonias, personaje a personaje con
  `get_planets` (no la global, que se salta al que falla). Las casillas de fábricas suben a
  `PiPlanificadorVista`: «Por lotes» y este bloque escriben en la misma.

**Comprobado** solo en Node (pintado con personajes inventados). **Falta verlo en pantalla**: lo que
mirará RoGiz7 es que el personaje de sus cinco colonias salga con sus planetas y su hueco, que skills
y niveles coincidan con la hoja del juego, y que el tiempo de una skill coincida con el de Estudios.

⏳ **PENDIENTE de «Quién puede hacerlo»** (apuntado, sin hacer):
1. **No cuenta el tope de los clones alfa**: Estudios no sabe nada de ellos, y esta pantalla usa su
   cuenta. La pantalla lo dice.
2. **El techo de fábricas no cuenta los enlaces**, que gastan y dependen de la colocación. La
   pantalla dice «techo, sin contar enlaces».
3. **Hay un SDE nuevo publicado (build 3772124, con cambios en `types`)** sin integrar: lo vio
   `sde_check` el 02-12 al regenerar. No se ha hecho `--guardar-base`.

## ▶ ANTES (02-12, noche tarde) · Planetología 3A, «Planificador»: SUBIDA (`a2d37f2`); vista una vez en pantalla

**Estado:** once commits encima de `8264532`, de `f502c25` al de su HANDOFF. Subidos después
(`a2d37f2`). El brief es `documentacion/brief-planetologia-3a-planificador.md`
(no sube); su sección final, «Decisión tras el paso 1», manda sobre lo de arriba (la S4 corregida).

**Qué responde:** «quiero conseguir X: ¿cuánto me da lo que tengo, y cómo tendría que ser mi
producción?». Dos modos que no se mezclan:
- **Por lotes** (una vez, con lo guardado de Posible): lo máximo que sale, qué P1 se acaba antes,
  la cadena por productos (pide · de lo guardado · a fabricar · queda) y el trabajo en horas de
  fábrica, «como mínimo» con las fábricas que digas.
- **Sostenido** (cada hora): la cadena hasta el P0, qué tienes de cada cosa (lo producido menos lo
  que se llevan tus fábricas de otras cadenas) y qué te falta montar: «+N fábricas <clase>» si falta
  capacidad, «las que tienes van al N %» si están frenadas y no llegan, «Cubierto» si llega.

**Piezas:**
- **`src/piPlanificador.ts`** (la cuenta, pura) con **`scripts/verificar_pi_planificador.mjs`**
  (81/81): los casos fijos del brief a la unidad (máximo 37 = 7 + 30; 3 h con 10 fábricas; el
  sostenido a 6/h, 144/día, 1.008/semana), los (a)-(d) de la S4, 400 redes al azar para la
  invariante («nunca ni una cosa ni la otra con tienes < pide») y controles que tienen que fallar.
  El sostenido se prueba con colonias contadas por `calcularPiFlujo` y los esquemas reales.
  También el detalle de L5 («siguiente», del bloque «Para fabricar más») y la lectura de las casillas.
- **`src/piCasilla.ts`**: de lo escrito en una casilla solo cuentan los dígitos («87.929» es 87929).
- **`src/piPlanificadorVista.tsx`** (selector, cifras, Visual) y **`src/piPlanificadorTablas.tsx`**.
  Mismo selector Visual / Tablas (`koru-pi-vista`). Todo con `usePref` (`koru-pi-plan-*`).
- **La pestaña Cadenas se fue**: su rejilla por nivel es ahora «Quiero conseguir», en neutro. Fuera
  `piCadenas.tsx`, sus 13 cadenas de i18n, los colores de estado escritos a mano de `.pi-chip` y
  `tierOf` / `p0Footprint` / `PiMio` de `piComun.ts`. Una pestaña «cadenas» guardada cae en Producción.
- **Los hangares** se leen al abrir Posible O el Planificador, una sola lectura: el efecto depende
  de `quiereHangares`, no de la pestaña.

**Visto en pantalla por RoGiz7 (02-12, 19:15 y 19:20)** —la cuenta bien en los dos modos, rehecha
a mano— y arreglado, un commit por punto: la casilla leía «87.929» como 87 (`a66341a`, eran
`type="number"`); fuera las filas con «pide 0» (`cbaa737`); el bloque «Para fabricar más» con lo que
le falta al ciclo siguiente (`fa9a567`: la cuenta devuelve además `siguiente` y `ritmoHora`, sin
cambiar ninguna cifra, decidido por RoGiz7); la línea dice el máximo y lo pedido (`90777c0`); y
Sostenido en neutro, con «van al N %» y la falta restada con el redondeo de las cifras de al lado
(`2e9e3a4`). **Esos cinco arreglos, aún sin ver en pantalla.**

⏳ **PENDIENTE del Planificador** (apuntado, sin hacer):
1. **Con los esquemas reales, cada P0 lo consume un solo esquema P1**: lo que se llevan «otras
   cadenas» de un P0 sale siempre 0 (probado). Si algún día no es así, la S2 ya lo resta.
2. **En la prueba de estrés, pocas filas tienen otra cadena consumiendo** (5 filas de 2.254, en 400 redes): la
   invariante está asegurada por la cuenta, pero esa rama está poco ejercitada al azar.

## ▶ ANTES (02-12, noche) · Planetología 2, «Posible»: SUBIDA (`8264532`); vista una vez en pantalla

**Estado:** diez commits encima de `573d7e5`, de `934eddf` al de las
cabeceras de Tablas. Subidos después (`8264532`). No se publica todavía: RoGiz7 quiere un lote más grande. El brief es
`documentacion/brief-planetologia-2-posible.md` (no sube); su sección final, «Decisión tras el paso
0», manda sobre lo de arriba.

**Qué responde:** «con lo que ya me sobra y con lo que tengo guardado, ¿qué podría fabricar un
escalón más arriba?». Dos bloques que no se mezclan: lo que sobra cada hora (sostenido, `netoHora`
de piFlujo) y lo guardado (una vez: pines de las colonias de la vista + hangares de sus personajes).
Del P1 en adelante. Cada candidato se calcula solo y con todo («esto o lo otro»): no hay totales.

**Piezas:**
- **`get_pi_hangar_stock { characterId, ids }`** (Rust, `934eddf`): suma por `type_id` lo pedido,
  esté donde esté, con `fetch_all_assets_checked`. Devuelve `{ unidades, completa }`. No resuelve
  nombres (rápido), no escribe en la BD, usa la caché de ESI. Sin permiso → `Err` «Falta permiso».
  Por qué existe: `assets::detail` tira el indicador de foto completa y devuelve Ok a medias.
- **`src/piPosible.ts`** (la cuenta, pura) con **`scripts/verificar_pi_posible.mjs`** (32/32: los
  casos del brief, los cinco excedentes de RoGiz7 con los esquemas reales y dos controles que tienen
  que fallar: el excedente repartido y lo guardado por debajo de un ciclo).
- **`src/piPosibleVista.tsx`** (cifras, avisos y Visual) y **`src/piPosibleTablas.tsx`**. Mismo
  selector que Producción (`koru-pi-vista`). Piezas de ESTILO de siempre: ninguna nueva.
- **La carga** (`planetologia.tsx`): los hangares se piden SOLO al abrir Posible, personaje a
  personaje, tres a la vez, con lo anterior en pantalla mientras llega lo nuevo. Quien falla o sale
  incompleto va a una `.ko-franja.ojo` con su nombre; sin permiso de assets, a otra. Nunca como «0 en
  hangares».

**Lo que verá RoGiz7** con sus cinco excedentes (Agua 180/h, Bacteria 144, Oxígeno 141, Metales
tóxicos 141, Biocombustible 134): un completo, Cultivos de prueba a 3,6 fábricas y 18/h (manda la
Bacteria); quince a falta de uno en nueve grupos (Metales reactivos abre 3; Biomasa, Electrolitos,
Metales preciosos y Proteínas, 2; Compuesto oxidante, Estructuras quirales, Fibras industriales y
Plasmoide, 1); «y 2 más a los que les faltan dos insumos». Comprobado en `verificar_pi_posible`.

**Visto en pantalla por RoGiz7 (02-12, 16:40)** —la cuenta bien, los hangares de 9 personajes
leídos— y arreglado, un commit por punto: los precios se piden de los 83 tipos de PI, no de los de
tus pines (`f920394`: Posible salía casi entero «sin precio»); la primera celda de Visual,
envuelta en un `<div>` (`a6b2ff2`); los tipos de planeta en español del SDE en toda Planetología
(`3f027c3`); las duraciones de más de 48 h, en días (`28377f6`); y las cabeceras de Tablas, con
mayúscula. **Esos cinco arreglos, aún sin ver en pantalla.**

⏳ **PENDIENTE de Posible** (apuntado, sin hacer):
1. **Las vistas de assets no dicen cuándo la foto está incompleta, y Global se salta en silencio al
   personaje que falla** (`assets::detail` y `get_assets_detail_global`, seis pantallas). Cosa
   aparte: Posible no los usa.
2. **Aduanas: sin comprobar** si ESI enseña lo que hay dentro. En la copia de la BD del 02-12 no
   salió ninguna fila que lo pareciera. En pantalla no se dice nada.

## ▶ ANTES (02-12, tarde) · Planetología 1: CERRADA con datos reales y SUBIDA (`573d7e5`)

**Estado:** 25 commits encima de `8256668` (de `1099ce1` a `573d7e5`), en `origin/main`, sin
publicar.
RoGiz7 lo ha visto todo en pantalla: hasta `35faacb` (aspecto BIEN: las tres pestañas, Visual, el
detalle, otro tema y el Cazador), y después las secciones 12 (`cc939fa` a `1d9ae04`) y 13
(`6a71ba8`, Tablas) con sus cinco programas reales en marcha: **vistas y comprobadas con datos
reales** (brief, 14). Falta el changelog, que se escribe ahora que está visto. El brief
(`documentacion/brief-planetologia-1-flujo-y-produccion.md`, que no sube) manda: sus secciones
numeradas del final corrigen a las de arriba.

**La comprobación con datos reales (02-12, 15:30):** cinco extractores iniciados hoy, todos de
900 s y 24 h, con `qty_per_cycle` 6772, 7142, 9138, 7152 y 7280 (leídos en una copia de la BD).
La ventana del juego con el programa en marcha no da la media: da la «Producción del ciclo actual».
La fórmula da esa cifra a la unidad en los cinco (son los casos fijos de CICLO de
`verificar_pi.mjs`), y el ritmo de P1 y el valor del día cuadran con la cuenta.
⚠️ **La convención del «ciclo actual»**, por si un día se enseña: el cliente enseña el ciclo
`floor(transcurrido / cycle_time) − 1` (la de la documentación oficial). A 1 h 34 min de iniciar
es el de índice 5, no el 6. A la media no le afecta. `cicloExtractor(base, cycle_time, i)`
(`piFlujo.ts`) da un ciclo suelto, y `mediaExtractor` es la suma de esos: una sola fórmula.

**Sección 12 (02-12, tarde), un commit por punto:**
- **12.1 El ritmo del extractor** (`cc939fa`): `qty_per_cycle` de ESI es la BASE de la fórmula del
  cliente, no lo que sale por ciclo; `qty_per_cycle × 3600 / cycle_time` daba un 28-35 % de más en
  programas de un día. `mediaExtractor` (`piFlujo.ts`) cuenta los n ciclos como el juego y da la
  media del programa entero (su «Promedio por hora»). La usan el motor, el detalle y el Histórico.
  Sin `install_time`: la base, marcada `ritmoAprox` y con «≈» (en la copia de la BD del 02-12 no
  pasaba en ninguno de los 320 programas). Las constantes (atributos 1683 y 1687 del SDE) las vigila
  `extract_industry_sde.py`: si cambian, falla sin escribir.
  ⚠️ **Comprobado solo con ciclos de 15 min**: cuatro totales de un día (la ventana antes de
  iniciar) y cinco ciclos de programas en marcha, todos a la unidad. **Con ciclos más largos, sin
  comprobar con datos reales**: nos fiamos de la documentación oficial. Todos los programas
  guardados el 02-12 son de 900 s y 24 h.
- **12.2 «Te falta» es lo de fuera** (`7c5cd15`): el P0 que le falta a una colonia con extractor no
  cuenta (lo explica su fila: «Extractor parado», «No extraes X aquí» o, en neutro, «El extractor da
  para el N % de las fábricas»). El de un planeta sin extractor, sí. Del P1 en adelante, igual.
- **12.3 «Caducan pronto»** (`df14163`): a la mayor de las horas de aviso (hoy 8), no a 24 h fijas;
  el motor lo recibe como parámetro. Las horas de aviso viven ahora en `planetologia.tsx`.
- **12.4 Las migajas** (`c4c44b8`): lo guardado que no llega a un ciclo de una fábrica de la
  colonia no cuenta ni deja nota.
- **12.5 Los P0 en español** (`f5c5123`): campo `es` en `pi_p0_planets.json`, del SDE, desde
  `build_pi_p0_planets.py` (que `sde_check.py` no descubre: va a mano, al final del orden).
- **12.6 El detalle** (`1d9ae04`): fábricas agrupadas, el extractor parado sin ritmo, y los
  almacenes con nombre. De paso, `fmtHours` ya no dice «21h 60m».
- **13 Tablas** (`6a71ba8`): el P0 de una colonia con extractor ya no sale como neto negativo
  («Produces 21.624 · Gastas 21.624 · Neto −345.023» parecía un error). Va a 0, y el texto dice
  «Las fábricas piden N/h: el extractor da para el P %». Lo de fuera sigue en negativo y en ámbar.

**Qué hay:**
- **La cuenta** (`src/piFlujo.ts`, pura, probada por `scripts/verificar_pi.mjs`, 134/134): lo que
  SALE de la red y lo que FALTA, mirando las rutas. Una fábrica cuenta solo si tiene ruta de
  entrada para cada insumo. El P0 se cuadra POR COLONIA (no viaja); del P1 en adelante, en toda la
  red. El ritmo de cada fábrica sale de un **llenado progresivo exacto** (cumple las propiedades 1
  y 2 del brief en 1500 redes al azar con semilla fija). Dos pasadas: «sostenido» (lo que la red
  aguanta sola) y «ahora» (contando lo guardado EN la colonia mientras dure). «Te falta» es por
  fábrica, marcado de raíz o arrastrado. La batería falla con la regla vieja, con el P0 en toda la
  red, sin lo guardado, con el reparto a pleno ritmo de `4e165df`, con toda la falta contada como de
  fuera y con las migajas de `df14163` (estas dos últimas, sacadas de git: necesita la historia).
- **La pantalla**, en pestañas (`.tabs.bp-subtabs`, recordada en `koru-pi-pestana`): Producción
  (por defecto), Cadenas (explorador y planificador inverso, tal cual) e Histórico (tal cual).
  (⚠️ Cadenas se fue en la fase 3A: ver arriba.)
  Ficheros: `planetologia.tsx` (armazón y carga), `piComun.ts`, `piProduccion.tsx` (vista Visual),
  `piProduccionTablas.tsx` (vista Tablas), `piCadenas.tsx`, `piHistorico.tsx`, `planetas.ts`.
- **Producción**: franja (Sale de tu red · Ahora, con lo guardado si da otra cosa · Colonias ·
  Extractores parados · Caducan en menos de 8 h · Fábricas sin ruta · Te falta), avisos, y debajo
  Visual (`.ko-rejilla`, una fila por colonia) o Tablas (por producto y por colonia), con el
  selector recordado en `koru-pi-vista`. Fuera la «capacidad bruta» y las tarjetas.
- **El nombre del planeta** («Jita IV»): `scripts/extract_planet_index.py` → `public/planet_index.json`
  (205.626 bytes, 68.407 planetas), pedido con `loadJson` solo al abrir Planetología.
- Piezas de estilo nuevas: el tono `"ojo"` de `Kpi` y `.ko-rejilla` (apuntadas en `docs/ESTILO.md`).
- `usePref` salió de `cazador.tsx` a `src/usePref.ts`, con la clave entera (las del Cazador, las
  mismas de siempre).

**Visto en pantalla el 02-12** (brief, 13 y 14): cada fila con «El extractor da para el N % de las
fábricas» en neutro, «Te falta» y «Caducan en menos de 8 h» a 0 y sin color, los P0 en español, el
detalle agrupado, y en Tablas el neto a 0 con la frase del porcentaje.

⏳ **PENDIENTE de Planetología** (apuntado, sin hacer):
1. **`src/pedidosObtencion.tsx:161-210` lleva otra copia de la regla vieja** (capacidad) para
   estimar plazos de PI. Pasará a `piFlujo.ts` cuando se rehaga «Plan de producción».
2. **`pi_program` guarda duplicados** (mismo pin, `install_time` a 1 s): «Programas registrados»
   del Histórico sale de más. El arreglo es en Rust; brief aparte.
3. **Las fábricas de dos o tres insumos, sin comprobar con datos reales.** La regla de la ruta de
   entrada solo está comprobada con fábricas básicas de un insumo (30 de 30), y la red de RoGiz7 es
   P0 → P1. Con P2 o más y con transferencia exprés, sin comprobar: lo validará el piloto que hace la
   cadena entera.
4. **El ritmo del extractor con ciclos de más de 15 min**: sin comprobar con datos reales (12.1).
   Y Koru no puede predecir el programa SIGUIENTE: la riqueza del planeta y su agotamiento no están
   en el SDE ni en ESI, llegan ya resueltos dentro de `qty_per_cycle`.
5. **Quedan con hexadecimales o emoji, fuera de este paso:** la tabla del planificador inverso y las
   fichas del explorador de cadenas (van «tal cual»), y el panel de PI del mapa (`map.tsx`, con 🪐,
   🏭 y `piHealthColor`).
6. **Al cambiar de pestaña, la pestaña se vuelve a montar**: se recarga el interruptor de avisos,
   se cierra la fila abierta y el planificador olvida su objetivo.
7. **El desplegable nativo del planificador inverso** sale claro sobre el tema oscuro: se va entero
   con la fase 3 (brief, 12.7).
8. **Las fases siguientes** («Posible» y «Planificador», pantallas C y D del boceto) tienen sus notas
   en la sección 7 del brief: contar el P1 acumulado en hangares, un modo por tandas y combinar
   personajes.

## ▶ RETOMAR AQUÍ (01-12) · v0.60.0 PUBLICADA

🏷️ **0.60.0 publicada el 01-12** (`v0.60.0` = `87a61d2`). `latest.json` comprobado por RoGiz7:
versión 0.60.0, **7 plataformas, todas firmadas**. Eso cierra la duda que quedaba abierta (punto 4
de la sección del AppImage, más abajo): **el `.deb` y el `.rpm` sí salen firmados y están en
`latest.json`**.

**Qué lleva** (las ocho viñetas de `src/changelog.ts`, cada frase comprobada contra el código antes
de escribirla; tres se corrigieron porque decían más de lo que era verdad):
- El estilo en toda la app, tandas 1 a 3: la franja de cifras, la cabecera con la línea del tema, el
  marco, el color solo cuando juzga, esquinas rectas y los controles con el color del tema.
- El Neto de Wallet corregido (estaba mal desde la 0.14.0), con `verificar_wallet.mjs`.
- El hover de los 15 botones especiales (borrar en rojo, confirmar en verde).
- El SDE 3766037: nueve planos de Sincronizador con un tercio menos en cinco materiales.
- Linux: la CLI de Tauri 2.12.6 y la guarda del AppImage en `release.yml`.
Vistas en pantalla por RoGiz7 en la build de release, en Gallente y en Amarr, antes de cortar.

**Después de publicar, en local y sin push:** la nota «AppImage en Wayland» de `README.md` y
`README.es.md`. Sus dos remedios quedan para la 0.59.1 y anteriores; dice que desde la 0.60.0 el
AppImage ya no lleva su propia `libwayland-client`, NO que arranque en Wayland, y pide que, si el
error sigue saliendo, lo cuenten en las Issues.

⏳ **PENDIENTE:**
1. **El AppImage en Wayland, confirmado por el piloto de Linux.** Lo comprobado es que ya no lleva
   `libwayland-client` (prueba #2 y la guarda); que arranque, nadie lo ha visto. Hasta que lo
   confirme, ni el changelog ni los README pueden decirlo.
2. **Estilo, tanda propia: el aviso flotante y el minimapa** (`src/overlay.css`, 10 esquinas, y
   `src/minimapa.css`). Fuera de la tanda 3 y de `verificar_estilo.mjs`; a mirar SOBRE EL JUEGO.
3. **Estilo, tandas siguientes:** sombras, degradados y bordes gruesos de color a un lado; las tablas
   y los `kpi-pos` / `kpi-neg` sueltos (escalaciones, fichaRun; hoy sin color, uno a uno); y los
   emoji. Más el punto decimal de los `toFixed` en castellano.
4. **La variación «frente al mes anterior»** (Balance mensual y la barra de arriba) compara el mes
   en curso, a medias, con el anterior entero: el día 1 dice «↓ 88 %». Falta decidir con qué se
   compara antes de tocar nada; toca Rust.
5. **Las fórmulas de industria, sin prueba.** No hay ningún test de las fórmulas de fabricación: el
   cálculo con los planos nuevos del SDE 3766037 (y con cualquier otro) no lo comprueba nada.

## 01-12 · Estilo en todo Koru, tanda 3: esquinas rectas y controles del tema — PUBLICADO en la 0.60.0

Brief: `documentacion/brief-estilo-3-esquinas-y-controles.md`. 🚨 **NO está en el changelog, y no
entra hasta que RoGiz7 lo haya visto en pantalla.** RoGiz7 la quiere DENTRO de la próxima versión.
Cambia la silueta de toda la app.

Hecho: los controles base (`button`, `select`, campos de texto, `.seg`, `.tab`) rectos y con los
colores del tema; fuera `--radius-sm/md/lg`; el barrido de `border-radius` en `App.css` en cinco
tramos, borrando (no poniendo a 0); fuera `.medal-coin` (CSS muerto); y la puerta nueva
`scripts/verificar_estilo.mjs` (en `CLAUDE.md`). En `App.css` quedan **36 declaraciones redondas**,
las de la lista blanca (regla 5 de `docs/ESTILO.md`; la lista exacta, en la puerta).

**Las ventanas flotantes** (aviso y minimapa comparten bundle y `App.css`): medidas y capturas en el
servidor de Vite con Edge sin ventana, antes (`e4a4fd4`) y después. Capturas idénticas byte a byte;
en las medidas solo cambia el radio de `.ov-asa` y `.mm-asa` (8 px → 0), que no tienen ni borde ni
fondo. Aun así, a mirar sobre el juego en el `.exe` de release.

**Lo que RoGiz7 tiene que mirar en pantalla** (build de release; un tema de acento claro y uno
apagado; Gallente es donde el «Día / Semana / Mes» activo salía azul):
- Primero las ventanas flotantes: el aviso (con y sin avisos; el aspa al pasar el ratón) y el
  minimapa (el asa de mover). Tienen que verse y medir exactamente igual que antes.
- Los selectores segmentados (`.seg`: Día / Semana / Mes y los de rango): el activo, en el acento.
- Botones, desplegables y campos de texto en cualquier sección; el hover de un botón.
- Las pestañas (`.tab`) y la barra superior.
- Lo que sigue redondo: los retratos (barra de personajes con su nave y su «!», flotas, social,
  ficha de piloto, cazador, plan, pedidos), los puntos de estado y la rueda de fitting.
- El mapa: barra de filtros, sub-filtros, panel de contexto y tarjeta derecha.
- Intel en vivo: los chips de piloto (`.intel-pilot`, ver abajo).
- Bitácora (medallas, retos, barras), Planetología, Industria y Escalaciones.
- El chat de Social: las burbujas ya no tienen «colita».

✅ **El hover de los botones especiales** (commit «Estilo: los 15 botones especiales recuperan su
hover»). El hover base pesa (0,2,1) y les ganaba: al pasar el ratón salía el borde del tema en vez del
suyo. Ahora su hover lleva la clase repetida (0,3,0) y gana; el hover base no se ha tocado (bajarlo
con `:where()` habría dejado sin borde de hover a unas 80 clases de botón más). **A mirar en
pantalla, pasando el ratón por encima** — cada uno tiene que salir con SU color, no con el del tema:
- En rojo (borrar): **«Eliminar»** de la barra de lote en Exploración → firmas; **«💀 Muerto»** al
  cerrar una run en Abisales; **«Borrar»** en la ficha de una run; **«Borrar la carpeta antigua»**
  en Ajustes.
- En verde (confirmar): los botones de la ficha de una run («Editar», «Botín») y de Exploración
  («En curso», «Ver en la wiki»); **«Interceptar»** en el mapa, al seguir a un piloto del intel.
- Con color propio: **«Invítame a un café»** en la barra de estado (su rojo de marca); el botón de
  **eve-scout** en la ruta de Navegación (cian); los chips de **Ajustes → Avisos** con su ✕ de
  «Dejar de vigilar» (ámbar).
- Con un borde neutro: **«Borrar fit»** en el gestor de fiteos; **«Abrir»** un contenedor en Assets;
  las **tarjetas de contrato** en Comercio → Contratos; las **filas del panel de Ajustes** (🧭 Empezar
  y el resto); **«Limpiar»** en Ingresos PvE, Minería y Logística; la **lista de conversaciones** de
  Social y la **lista de ops** de Tus ops (en esas dos, la abierta conserva su borde de acento).

**Apuntado, sin tocar** (en esta tanda solo cambian esquinas y colores de los controles base):
- 21 reglas tenían radio y `overflow: hidden` a la vez. Casi todas recortan una barra o un
  desplazamiento y siguen igual; solo `.intel-pilot` lo tenía, según su comentario, por el radio.
  Ya no hace falta para eso, pero quitarlo cambiaría lo que se recorta: decidir mirándolo.
- **Tanda propia, a mirar SOBRE EL JUEGO:** `src/overlay.css` (10 esquinas: la tarjeta del aviso,
  sus chips, el aspa, la cara y el punto) y `src/minimapa.css`. Fuera de esta tanda y de la puerta.
- La ventana principal no se pudo pintar fuera de Tauri con un sustituto simple de su API: lo de la
  app principal solo lo ha visto quien la mire en pantalla.

## 01-12 · el neto de Wallet, los totales de coste en neutro — SUBIDO (`e4a4fd4`)

🐞 **Arreglado (commit «Wallet: el neto sumaba los gastos…»): el Neto de la franja de Wallet sumaba
los gastos en vez de restarlos**, desde la 0.14.0. `WalletDay.expense` llega en NEGATIVO y se hacía
`ingresos - gastos`: con 20,24 B de ingresos y -21,12 B de gastos pintaba +41,36 B, y era -0,88 B.
Ahora sale de `totalesWallet()` (`src/walletTotales.ts`), con prueba: `scripts/verificar_wallet.mjs`
(8 casos; se comprueba a sí misma con la fórmula vieja), ya en las puertas de `CLAUDE.md`.
🚨 **Va al changelog COMO CORRECCIÓN, pero solo cuando RoGiz7 lo haya visto en pantalla** (Wallet,
un rango con más gasto que ingreso: el Neto en rojo y negativo, y que cuadre con la línea Neto de
la gráfica de al lado).

Y «Impuestos y comisiones» (Comercio) y «Tasas de instalación» (Industria) pasan a NEUTRO: los totales
de dinero no llevan color, ni los de coste (regla 1 de `docs/ESTILO.md`). Para el mismo vistazo.

⏳ **PENDIENTE, SIN HACER (toca Rust): la variación «frente al mes anterior»** del Balance mensual
(Resumen) y de la barra de arriba compara el mes EN CURSO, a medias, con el anterior ENTERO: el día 1
dice «↓ 88 %». Hay que decidir con qué se compara (¿los mismos días del mes anterior?, ¿no mostrarla
hasta que el mes avance?) antes de tocar nada.

## 01-12 · Estilo en todo Koru, tanda 2: el color de las cifras y las franjas que faltaban — SUBIDO

✅ **Vista en pantalla por RoGiz7 el 01-12, en la build de release, tema Gallente: buena. Ya puede
entrar en el changelog de la próxima versión.** (Después, impuestos y tasas pasaron a neutro: ver
arriba.)

Brief: `documentacion/brief-estilo-2-color-y-franjas.md`.

Hecho (un commit por pieza): el `tone` de los 59 `Kpi` que lo llevaban, con la regla nueva del color
(regla 1 de `docs/ESTILO.md`; quedan 29 con tono) · Resumen, Actividad y el panel de contexto del
mapa pasan a `Kpi` (`Kpi` gana la prop `pie`; el mapa usa `.kpis.compacta`) · fuera el CSS muerto de
las tarjetas `.rk-*` y de `.intel-prof*` · docs.

**Lo que se miró en pantalla** (Gallente; un tema de acento claro y otro apagado, pendientes):
- Ingresos PvE: la franja de arriba, ya sin verde (antes cinco de ocho).
- PvP y Actividad: kills/losses e ISK siguen en color; la Eficacia, igual en las tres (≥ 50 % verde);
  con un rango sin ninguna kill ni loss, la Eficacia en neutro, no en rojo.
- Resumen: Balance con signo; Ingresos y Gastos en neutro, sin flechas; la variación del mes en el
  pie, verde o roja.
- Actividad: el ISK de kills y losses en el pie.
- El mapa, panel de contexto: una capa con UNA cifra (que no se estire) y la capa PvP (tres: quedan
  Kills y Losses arriba y Sistemas debajo, tras el remate `19bc28c`).
- Comercio: Pisadas neutra con 0 y roja con alguna. (Impuestos, ya siempre neutro.)
- Planetología: Extractores parados, neutro con 0.
- Industria y Pedidos: «Listos para recoger» y «Se pueden empezar ya», verdes solo con alguno.
- Reconstrucción: «% desperdicio» ya no sale si no hubo desperdicio; con uno mínimo, «< 0.1%».

**Dos ceros que SIGUEN en rojo, a propósito** (decir si no): la Eficacia con ISK en juego y un 0 %
(todo se perdió), y en Industria la invención «Conseguidos: 0» cuando está FUERA de la variación
normal frente a lo esperado (dentro, ya va sin color). En los dos el cero es un dato que juzga.

**Remate pendiente:** los porcentajes con `toFixed` (Reconstrucción y otros) escriben punto decimal
también en castellano. No se tocó en esta tanda.

## 01-12 · Estilo en todo Koru, tanda 1: franja de cifras, cabecera y marco — SUBIDO

✅ **Vista en pantalla por RoGiz7 el 01-12, en la build de release, tema Gallente: buena. Ya puede
entrar en el changelog de la próxima versión.** Amarr y Caldari, pendientes de un vistazo.

Brief: `documentacion/brief-estilo-1-marco-y-cifras.md`. Cambia tres piezas COMPARTIDAS, así que
cambia casi todas las secciones a la vez.

Hecho (un commit por pieza): `Kpi` pinta `.ko-cifra` y `.kpis` comparte selector con `.ko-cifras`
(una sola definición; las celdas crecen para llenar la fila cuando la franja se parte) · la cabecera
de sección con la línea de acento debajo, y `.dt-aviso` con las variables de `.ko-franja.ojo` ·
`.panel` recto, acento arriba SOLO en el de fuera · fuera el CSS muerto (`.kpi-boton`,
`.kpis-inline`, `.dock .kpi`) · el error de corrección del mapa en `.ko-mal`.

**Lo que RoGiz7 tiene que mirar en pantalla**, en dos temas (Amarr, de acento claro, y Caldari,
apagado), en la build de release:
- Ingresos PvE (una franja de 8 y dos de 2) y Wallet (4 y 5).
- PvP (franja de 8) o Reconstrucción (franjas de 6 y 7): la última fila, con la ventana ancha y por
  debajo de 1100 px. Al partirse, la última fila se llena estirando sus celdas; si queda UNA sola
  celda, se hace ancha. Es lo elegido: decir si se ve mal.
- Una sección con 3 cifras (Flotas): que no se estiren.
- Minería (su propia sección): la franja de arriba, sin el `flex: 1` que tenía, y el botón a la derecha.
- Escalaciones: que sus dos franjas y la del plan (en el mapa) sean la misma.
- Personaje: sus dos franjas.
- Guerra de Facciones: la cifra del escudo (hecha a mano, ya sin el color de la facción en el borde)
  y los dos paneles de dentro (en neutro, sin acento).
- Resumen: los cuatro paneles anidados, en neutro.
- La cabecera en cualquier sección, y con EVE en downtime si se puede simular: el aviso, debajo de la
  línea sin pegarse a ella. El aviso del servidor de imágenes usa la misma clase y cambia igual.

**Para la tanda siguiente** (no se tocaron aquí, a propósito):
- ~~Las franjas con pieza propia que no pasan por `Kpi`~~: hechas en la tanda 2.
- `kpi-pos` / `kpi-neg` sueltos, SIN color hoy (nunca tuvieron regla propia): `escalaciones.tsx`
  (estado caducada/perdida, botín y nave perdida del historial) y `fichaRun.tsx` (`Dato` con `tone`,
  y el piloto muerto). Se deciden uno a uno en la tanda de tablas.
- El fondo de `.panel` y su `backdrop-filter`: tapan la nebulosa del `body`; la nave de cada
  sección va DENTRO del panel (ver el comentario de `.panel` en `App.css`).

## 01-12 · el AppImage en Wayland: la guarda ya va en la release — PUBLICADO en la 0.60.0

✅ **Primera prueba de empaquetado** (CLI 2.11.3): Windows verde, Linux ROJO en la guarda, con
`libwayland-client` dentro del AppImage. La guarda salta cuando debe.

✅ **CLI subida** (`ef9fcaf`): SOLO `@tauri-apps/cli` 2.11.3 → **2.12.6, fijada EXACTA** en
`package.json` (sin `^`, para que una regeneración del lock no meta la 2.13). El lock: la CLI y sus
12 binarios de plataforma, nada más. Sin tocar el crate `tauri`, `@tauri-apps/api`, los plugins,
`Cargo.toml`, `Cargo.lock` ni `tauri.conf.json`.

✅ **Segunda prueba de empaquetado** (#2, sobre `ef9fcaf`): **verde en Windows y en Linux**. Con la
CLI 2.12.6 el AppImage ya no lleva `libwayland-client` y la guarda pasa.

✅ **La guarda, dentro de `release.yml`** (commit «Release: la guarda del AppImage…», `1b1463a`,
subido): un paso después de `tauri-action`, solo en Linux, copia exacta del de
`prueba-empaquetado.yml`. 🚨 Con `releaseDraft: true` el borrador YA está subido cuando corre la
guarda: si sale roja, el borrador NO se publica; se arregla, se borran borrador y tag, y se vuelve a
cortar. `prueba-empaquetado.yml` se queda, para la próxima vez que se toque Tauri.

⏳ **PARA LA PRÓXIMA RELEASE (la primera con la CLI 2.12.6):**
1. **El arreglo del AppImage va dentro** (CLI 2.12.6 + guarda). RoGiz7 NO puede verlo en pantalla
   (no tiene Linux con Wayland): lo confirma el usuario de Linux DESPUÉS de publicar. El changelog
   tiene que decirlo **sin afirmar lo que nadie ha visto**: lo comprobado es que el AppImage ya no
   lleva `libwayland-client`, no que arranque en Wayland.
2. **La nota de Wayland de los README** (`README.md` y `README.es.md`, «AppImage en Wayland») sigue
   siendo CIERTA para la 0.59.1 y anteriores. Se corrige AL PUBLICAR la versión que lleva el arreglo,
   no antes: quien baje hoy la 0.59.1 la necesita.
3. **La CLI nueva también empaqueta el `.msi` y el `.exe` de Windows.** Antes de publicar el próximo
   borrador, RoGiz7 se baja el **`.msi` DEL BORRADOR** y lo instala encima del suyo. Es la única
   prueba real del instalador nuevo antes de que llegue a todos.
4. ⚠️ Sigue abierto: **¿salen `.deb.sig`/`.rpm.sig`?** y, si salen, qué escribe `tauri-action` en
   `latest.json` para Linux (ver el punto del AppImage más abajo). Mirarlo en los artefactos de la
   prueba #2 o, a más tardar, en el borrador, antes de publicar.
5. **SDE 3766037 integrado** (01-12, commit «Al dia con el SDE 3766037…»). Para el changelog:
   9 planos de Sincronizador (Armada Imperial, Armada Caldari y Flota de la República, en tamaño
   pequeño, mediano y grande) piden UN TERCIO MENOS de 5 de sus materiales; los de la Armada de la
   Federación no cambian. Entran en el mercado 2 SKIN y una tercera cambia de grupo. No hay tests de
   las fórmulas de fabricación en el repo: el cálculo con los planos nuevos no está probado por nada.

## 01-12 · «Camino: fallo» en ámbar sin ningún plan (reporte en la 0.59.0)

Brief: `documentacion/brief-camino-fallo-falso.md`. En local, sin push.

🏷️ **0.59.1 PUBLICADA** (`v0.59.1` = `0941062`, `latest.json` verificado): tres viñetas, este
arreglo, el piloto apagado de `d442518` y la lista de Escalaciones de `847b442`+`d0318af`.

**Diagnóstico (paso 0, aceptado):** fue `empezadasErr`, por UNA lectura fallida suelta de
`plan_paradas_empezadas`. Sin plan, `planIntelErr` no podía quitarse solo: su clave es siempre `[]`.
**La causa de fondo NO está demostrada.** Descartado con el código delante: la carrera de arranque
(Tauri 2.11 crea la ventana antes de `setup()`, pero `setup()` ocupa el hilo principal, que es el que
sirve la página y el IPC, hasta después del `manage()`), y la BD ocupada (una sola conexión detrás de
un `Mutex`, `busy_timeout` 5000 de rusqlite, instancia única). Lo único que encaja con «una vez y
se quitó» es un error de E/S del sistema sobre el fichero (antivirus, indexador, copia, OneDrive),
y es una hipótesis. Si vuelve a salir, **el texto del tooltip dice el error de Rust**: con eso se
decide.

- **El arreglo** (commit «Camino: un fallo suelto no es un fallo…»): la regla, pura, en
  `pasoReintentoCamino` (`src/plan.ts`): reintentos a 250, 500, 1000, 2000 y 4000 ms; el aviso
  solo al agotarlos, y luego se sigue probando cada 30 s. `reintentadorCamino`, también en
  `plan.ts`, la aplica a los dos comandos del mapa. `plan_intel_set` ya se repite aunque la clave
  no cambie. `verificar_plan.mjs`: sección «reintentos», 22 casos, con la vara de medir del brief
  sobre un `invoke` de mentira y un reloj manual.
- **En pantalla no se puede ver sin provocar el fallo**: lo normal es que no salga nada, igual que
  antes. Lo que sí cambia: si vuelve a salir «Camino: fallo», ya no es un fallo suelto, es que lleva
  ~8 s fallando seguido, y el tooltip dice el error.
- **Aparte** (commit «Escalaciones: caducar mira antes de escribir»): `escalaciones_caducar()`
  primero lee si hay algo vencido y solo entonces hace el `UPDATE`. Antes pedía el bloqueo de
  escritura cada 30 s para nada. Si la hipótesis de E/S fuera cierta, esto quita la escritura del
  latido, pero **no demuestra ni arregla esa causa**. Tests en `tests_caducar_escalaciones`.
- **Para VERLO en pantalla** (commit «Camino: KORU_FALLAR_CAMINO…»): `src-tauri/src/fallar_camino.rs`.
  Apagada salvo con `KORU_FALLAR_CAMINO=primera` (los dos comandos fallan en SU primera llamada:
  la pastilla NO debe pasar por ámbar) o `=siempre` (ámbar a los ~8 s, con «fallo provocado con
  KORU_FALLAR_CAMINO» en el tooltip). Otro valor: apagada, y lo dice por stderr. ⚠️ El `.exe` de
  release es de subsistema «windows»: su stderr solo se ve redirigido (`Start-Process
  -RedirectStandardError`). ⚠️ Con un Koru abierto, la instancia única lo enfoca y el nuevo se cierra:
  salir antes por la bandeja. Comprobado en la release el 01-12: los cuatro casos dicen por stderr lo
  que deben. ✅ **La pastilla, vista por RoGiz7 el 01-12 en la release**: con `primera` no pasa por
  ámbar; con `siempre`, «Camino: fallo» a los ~8 s con el texto de fallo provocado.
- 📋 **Visto de paso, sin tocar:** `commands.rs:1010` y `:1114` llaman a `escalaciones_caducar()`
  con `let _ =`, tragándose el error (contra la regla de CLAUDE.md). Si falla ahí, nadie lo ve.

## ▶ RETOMAR AQUÍ (30-11, remates tras la 0.59.0)

**Publicada la 0.59.0** (`v0.59.0` = `c5820c0`). Encima, **subidos** (el push fue
`602b3aa..4729293`), los remates del brief `documentacion/brief-remates-tras-059.md`, **aceptados**
(B, C, D y el HANDOFF), y la tanda 2 (`documentacion/brief-remates-2-appimage.md`).
✅ **Vistos en pantalla** (corregido el 01-12: aquí decía «sin ver»): RoGiz7 compiló la release el
30-11 por la noche con `d442518`, `847b442` y `d0318af` dentro, y el 01-12 confirmó «todo bien» para
el piloto apagado y la lista de Escalaciones. C (`cc48fc3`) iba en esa build, pero no se nombró:
sin confirmar. En el changelog de la 0.59.1 entran B y D (con `d0318af`); C, la prueba de
empaquetado y A no se ven, y no van.
- `d0318af` — los dos emojis que quedaban en las filas de Escalaciones: 💰 fuera (queda el texto) y
  ☠ pasa a «Perdida» / «Lost» (clave nueva con mayúscula; `perdida` en minúscula es el estado).
- **La prueba del empaquetado** (commit de este fichero y la anterior): `scripts/guarda_appimage.sh` y
  `.github/workflows/prueba-empaquetado.yml`, solo a mano. ✅ **Lanzada el 01-12 con la CLI 2.11.3**:
  Windows en verde y Linux en ROJO en «Guarda del AppImage», con `libwayland-client`. Lo esperado.
- `d442518` — **B.** Un piloto apagado o desconectado ya no es origen del intel, tampoco si es el
  elegido arriba: la regla, pura, en `origenesIntel`/`pilotosQueCuentan` (`src/saludIntel.ts`), y
  `intelOrigins` deja de sumar `hereSystemId` aparte. Cierra la «decisión de diseño» que había aquí.
  Con el elegido apagado y sin anclas, «No avisa» en rojo; desconectado, «Activo» con «nadie
  conectado».
- `cc48fc3` — **C.** Corporación y alianza no se pierden en un `refresh()` fallido: Rust manda
  `publica_confirmada`, y `fusionarRefresh` conserva lo de antes si no contestó (y el nombre, si el
  id es el mismo). Cierra el pendiente 8.
- `847b442` — **D.** La lista de Escalaciones y su franja del plan, con el estilo de Koru: lo que
  queda como dato que decide, la urgencia en ese dato, sin colores a mano ni emoji en ese alcance,
  el rating con `.plan-ded`, «✓ plan» en neutro, el marco con el acento. AA medido en los 15 temas.
- **A, solo investigado** (`release.yml` sin tocar): propuesta en
  `documentacion/propuesta-appimage-wayland.md`.

🔺 **EL APPIMAGE EN WAYLAND: Vía 1 decidida y HECHA el 01-12** (ver «RETOMAR AQUÍ» arriba: segunda
prueba verde y guarda en `release.yml`). `@tauri-apps/cli` sola a 2.12.6 (bundler 2.10.6): Tauri
compara `tauri`↔`@tauri-apps/api` y cada plugin con el suyo, no la CLI con el crate, y hoy todos
los pares van en la misma minor. ⚠️ **Antes de la release, mirar en la prueba con la CLI nueva
si salen `.deb.sig`/`.rpm.sig`**: desde bundler 2.10.0 el `.deb` y el `.rpm` cuentan como
artefactos del updater, y no sabemos qué escribe entonces `tauri-action` en `latest.json` para
Linux. Ningún cambio de 2.9.4 a 2.10.6 toca los nombres de los ficheros. **En la siguiente release
normal, sin RC** (decidido el 30-11; un solo
usuario de Linux, con salida por el `.rpm`). Si no arranca con «Could not create default EGL display:
EGL_BAD_PARAMETER», el AppImage lleva una `libwayland-client` más vieja que la del sistema; hoy solo
hay nota en los README. **Lo que salió de investigarlo:** Tauri lo arregló en `tauri-bundler` 2.10.0
(PR #16062, linuxdeploy nuevo), que entra con `tauri-cli` 2.12; nosotros vamos en 2.11.3. Propuesta:
subir Tauri a ≥ 2.12 (la firma y `latest.json` siguen saliendo de `tauri-action` como hoy) y una
guarda en el CI, solo en Linux, que desmonte el AppImage y FALLE si queda alguna `libwayland-*`, con
su prueba de que salta. Quitarlas a mano después de `tauri build` obliga a re-firmar y rehacer
`latest.json`: descartado mientras haya otra vía. Dudas abiertas en la propuesta (sobre todo, si
con 2.12 quedan `-cursor`, `-egl` y `-server`, y qué cambia en Windows al subir de menor).

✅ **Vista y aceptada la tanda previa al corte** (RoGiz7, 30-11, en pantalla; subida, `main` =
`42102e1`): `579c7a0` (SDE 3754864: salen 8 SKIN «Frost Thorn» despublicados de
`market_types.json`, 19861 → 19853, y de `type_volumes.json`, 26544 → 26536), `0996a61`
(Planetología, capacidad bruta), `95f7852` (Plan de producción), `79de07d` (el gris del panel del
plan) y `d51a46a`. **La prueba del intel en vivo en la release, pasada.**

✅ **Visto en pantalla el 30-11** (RoGiz7, en la build de release, por puertas y en Gallente): el
color de la facción en el marco; en cada parada, el sistema delante con su rating y el sitio en
gris; las muertes en gris o en ámbar. **La estética del plan por puertas queda cerrada.**
Aceptados `33fdf69` y `569511e`.

✅ **El plan AVISÓ con un reporte de verdad** (30-11): una parada en «▶ Voy» y un reporte real
cerca del tramo. Es la primera vez que se le ve avisar fuera del botón de prueba.

⏳ **Siguen sin verse:** el plan a salto con las dos barras (los dos relojes), y «Posición: fallo»
en ámbar (falta el corte de red).

✅ **Visto el 29-11** (RoGiz7): la estética del plan por puertas en Gallente y Amarr, y «Probar el
aviso» con su aviso flotante. Aceptados `7bbf903`, `1b767c6`, `f4fda6b`, `92aca04`, `7bace50` y
`6f4ec69`. Antes, en la build de release: «todos apagados» en rojo; «Solo el plan» en ámbar con el
panel cerrado, abierto y con el de OTRO plan; «Probar el aviso» suena; y la vuelta a verde.
Aceptados `91db483`, `b7dd65c`, `3998ec4`, `d8c70b9`, `1c316e5` y `c3a6575`.

**Para el changelog de la 0.59.0, SÍ puede entrar** (visto):
- La pastilla del intel dice desde dónde mide, y por qué no avisa cuando no puede.
- Abrir el panel del plan ya no apaga la vigilancia (ni la del propio plan ni la de otros planes).
- El botón «Probar el aviso» del plan.
- El panel del plan rehecho (la estética del 29-11).
- «próxima en N min».
- La fuente Rajdhani.
- El aviso del plan: el intel avisa de lo que hay en el camino del tramo en curso (visto el 30-11).

- «Pedidos» pasa a «Plan de producción», y Planetología dice «Capacidad bruta» (vistos el 30-11).

**FUERA del changelog, aunque vayan dentro** (decidido el 30-11): las dos barras del plan a salto,
«Posición: fallo», el SDE, la medición del arranque, el guardián, este fichero y la fontanería.

**NO puede entrar todavía:**
- El plan a salto con las dos barras: sin ver en la app.
- «Posición: fallo» en ámbar: falta el corte de red de dos minutos (pastilla en ámbar pasados
  ~90 s, marcas discontinuas con «sin confirmar desde hace N min», y «Activo» al volver la red sin
  reiniciar). Detalle en «las posiciones viejas ya se dicen», abajo.

## Estado

- **Publicada: v0.59.0** = tag `v0.59.0` = **`c5820c0`** (según el brief de remates del 30-11; la
  verificación desde fuera, `latest.json` y los assets, no la hizo esta sesión).
- **`main` lleva SIETE commits por encima de `v0.59.0`.** Empujado solo el primero, `602b3aa`;
  **SEIS solo en local, sin push**: `d442518` (B), `cc48fc3` (C), `847b442` (D), `061d0c8`
  (HANDOFF), `d0318af` (los emojis) y la prueba del empaquetado con este fichero. Los cuatro
  primeros, aceptados. Sin tag, y nada en el changelog.
  ⚠️ Cuenta sacada de git el 30-11 (`git rev-list --count v0.59.0..HEAD` y `origin/main..HEAD`): en
  los informes, de git, nunca de memoria.
- **Publicado: v0.58.0** (2026-11-26) = tag `v0.58.0` = **`a3b330a`**.
  Verificado desde fuera, no por un «listo»: `releases/latest/download/latest.json` dice
  `version: 0.58.0` con **7 plataformas y las 7 firmadas**, y la release esta publicada
  (`draft=false`, marcada *latest*) con **11 assets**.
- **Quince commits** entraron en ella. Las cinco viñetas del changelog: el intel vuelve a avisar ·
  y si no puede avisar, lo dice · al dia con el juego dos veces (SDE 3720952 y 3749835) · nueve
  naves cambian de nombre en chino · la correccion de la 0.57.0. **Fuera a proposito**: el guardian
  del SDE, `CLAUDE.md`, este fichero, el tope del CI y el arreglo del extractor — fontaneria que al
  piloto no le dice nada.
  ⏳ **El arreglo del intel sigue sin probarse en el `.exe` de release**; se comprobo en dev.
  ⚠️ La app en ingles cambio una palabra: la pastilla dice **«Not alerting»**, no «No alerts»
  (`src/i18n.ts:328`). «No alerts» se leia como «ahora no hay avisos», que es la lectura benigna
  que esa release venia a quitar.

- **SDE**: base en **`3754864`** (27-11; integrado el 30-11 en `579c7a0`), con el guardián en
  código 0, ya también por `dogmaAttributes`. Cambiaban 8 tipos de `types`, solo en `published`
  (8 SKIN «Frost Thorn»), y `skins.jsonl`, que no lee nadie. Prueba de oro con el 3749835 (byte a
  byte en `market_types.json`, `market_groups.json` y `type_volumes.json`) y diff clave por clave:
  salen esos 8 de `market_types.json` y `type_volumes.json`, nada más. Ningún otro fichero de
  `public/` tenía esos typeID.
  ⚠️ El zip va a la `documentacion/` **HERMANA** (`../documentacion/sde-source/`), que es la que leen
  los extractores. Una ruta relativa lanzada desde el repo cae en la de DENTRO, y la comprobación del
  glob, lanzada desde el mismo sitio, sale en verde mientras ellos usan el zip viejo.
  ⚠️ El guardián **avisa de más**: compara un hash de versión de la API, y en la 3749835 marcó cinco
  tablas idénticas byte a byte (`mapSolarSystems` entre ellas). Una tabla marcada no prueba nada:
  se mira el diff.

## 🧭 EN CURSO: el plan de escalaciones («rutas encadenando escalaciones», idea de usuario)

Varias escalaciones a la vez, ordenadas para salvar las que se puedan. Vive en el panel del plan,
dentro de Navegación del mapa (`src/planNav.tsx`); el cálculo es puro y está en `src/plan.ts`, el
almacén en `src-tauri/src/db/plan.rs` (tablas `plan` y `plan_stop`; las paradas por `kind`, hoy
solo `escalacion`, y nada se copia de la escalación a la parada).

- **Fase 1** (`a07d7f6`, `ad011c1`) — **probada en pantalla.** Orden propuesto por fuerza bruta
  hasta 8 paradas (por caducidad por encima, y lo dice), margen por parada, el orden manual
  comparado con el propuesto. Una parada que no se salva ni yendo directo sale del recorrido a
  una lista aparte; una perdida por TU orden se queda dentro. A puertas: saltos × «Minutos por
  salto», con el mismo buscador y filtros que la línea amarilla.
- **Fase 2** (`598c0bb`, `9f3035b`, `d1eb4f6`) — **vista avisar en vivo el 30-11** (RoGiz7, en
  la release: una parada en «▶ Voy» y un reporte de verdad cerca del tramo).
  - Por tramo: sistemas con muertes en la última hora y el peor; la misma ruta por la segura y
    qué escalaciones te cuesta ir seguro («No hay ruta por alta seguridad» si la segura aún cruza
    baja o nula: `findRoute` en modo seguro nunca sale vacío).
  - El intel mira el camino: los tramos que faltan son orígenes de un BFS APARTE
    (`src-tauri/src/plan_intel.rs`), nunca de `cfg.origins`. Se marcan todos; solo AVISA el
    empezado («▶ Voy» con la run abierta), y el silencio se dice.
  - La vigilancia depende de la RUN ABIERTA, no del panel: con el panel cerrado el mapa (siempre
    montado) manda las paradas empezadas de cualquier plan (`plan_paradas_empezadas`). Solo
    paradas de un plan: una escalación suelta NO enciende nada (decidido el 26-11).
  - Si el vigilante no recibe el camino, la pastilla de Intel en vivo dice «Camino: fallo»
    (`src/saludIntel.ts`).
  - Las muertes se refrescan cada 5 min con el plan abierto; si el dato pasa de 75 min la frase
    deja de decir «en la última hora».
  - ✅ La cadena en vivo avisó el 30-11 con un reporte de verdad; los recuadros, vistos con la
    estética del 29-11. ⏳ Sin ver: el fallo real de `plan_intel_set` en la pastilla.
- **Fase 3a** (`337afb5`, `56aa788`) — **sin ver en pantalla y sin un salto real.** Briefs en
  `documentacion/brief-cadena-fase3a.md` y `…-fase3a-decisiones.md` (la de DENTRO; manda el
  segundo).
  - La «forma de viajar» (tabla `forma_viaje`, `plan.forma_id`; vacía = a puertas como antes) y los
    papeles quién salta / quién pone el cyno (`plan_papeles`). Sin selector de «ojos» a propósito.
  - UN solo `evaluar`: la forma va como argumento opcional (`formaPuertas` / `formaSalto`). Con
    `formaSalto`, cada pata sale cuando acaba el sitio, el cooldown y llega el cyno, y dice cuál
    mandó. El `path` de una pata de salto es la ruta a puertas del CYNO, y de ahí comen las muertes,
    «ir seguro» y el intel (que avisa «en el camino de X a …»).
  - `llega()` en `plan.ts` es el ÚNICO predicado de «tu forma llega», con `switch` exhaustivo: un
    estado nuevo no compila hasta decidirlo.
  - En el mapa: la línea amarilla sale de donde está el cyno y los saltos van en violeta discontinuo.
  - 🚨 **Fórmulas del salto según lo PUBLICADO, no validadas.** El autor va a hacer un salto con la
    Black Ops y traer los años luz y los dos timers: entra como una fila más en
    `scripts/verificar_plan.mjs` («Salto — cooldown y fatiga»).
- **Fase 3b** (`ed3a932`, `b31fb44`, `5a77802`) — **SIN VER EN PANTALLA, SOLO EN LOCAL.** Hecha
  antes de que nadie vea la 3a, a propósito (RoGiz7 apenas hace ese contenido; la probará un piloto
  tras publicar). Brief `documentacion/brief-cadena-fase3b.md` (la de DENTRO); su sección final,
  «Decisiones del paso 0», manda sobre lo de arriba.
  - Una parada fuera de alcance puede pasar por UN salto intermedio, y **solo si el piloto lo
    acepta** (`plan_stop.via_system_id`, comando `plan_via`). No es un `kind` ni una parada.
  - `probarIntermedio` (plan.ts) es la ÚNICA función que dice si un sistema sirve: la usan la
    búsqueda, el «Otro…» y el intermedio guardado. El guardado se revalida en CADA pata desde donde
    está el que salta, también dentro de la fuerza bruta: destino a tiro → directo y se dice
    («ahora no hace falta»); no sirve → «fuera de alcance» con el motivo y su número.
  - Los dos saltos pasan por el mismo `saltar()` que el directo. La espera es POR SALTO
    (`SaltoHecho.espera`, con `en`: dónde esperas), no por pata: ver `ed3a932`.
  - **La propuesta NO se calcula sola** (paso 0, medido el 28-11 con `neweden.json`: hasta 58
    candidatos y ~1,1 s en baja densa con la ruta segura, casi todo en `findRoute`). Botón «Buscar
    intermedio»; generador por lotes de 5 (peor lote medido: 170 ms); sin tope de candidatos y sin
    los saltables sin salidas en el grafo (217 en el mapa). Se ata a una clave: si cambia el grafo,
    el modo, la ficha, el orden… desaparece y vuelve el botón.
  - Mapa: la línea del cyno pasa por el intermedio; los saltos, en el trazo violeta de la 3a.
  - ⏳ **Sin probar**: todo en pantalla (cómo se ve la fila, el «buscando…», que no congele la
    ventana, que la propuesta desaparezca al cambiar el modo), el `ALTER` sobre una BD real ya
    creada, y un intermedio de verdad en el juego.
  - El camino vigilado de una parada EMPEZADA pasa por el intermedio mientras el que salta no esté
    en él (y si no se sabe dónde está, también: vigilar de más es el lado seguro). Una regla,
    `caminoVigilado`, para el panel abierto y el cerrado. Hasta el 28-11 se lo saltaban LOS DOS:
    aquí ponía que con el panel abierto sí pasaba por él, y era falso.
    ⚠️ Con el panel cerrado el intermedio guardado se usa TAL CUAL, sin revalidar: el mapa no tiene
    ni el casco ni las skills de salto para el alcance.
  - La caché de rutas del cyno ya no caduca cada minuto (`cacheSalto`): se ata a `calcTramo`.
- **El plan y el aviso de siempre ya no comparten el «ya avisado»** (28-11, `plan_intel::Vistos`).
  El de siempre es exactamente el de antes del plan: ni lee ni escribe nada del plan. El plan LEE el
  suyo (si ya sonó por tus personajes, el plan solo marca) y apunta en un conjunto propio.
  «Ya sonó por tus pilotos» se lee de `Vistos::sonado`, que el aviso de siempre apunta SOLO dentro de
  la rama que emite. `siempre` es «visto» (también lo callado) y no sirve para eso.
  ⚠️ **El único doble aviso, a propósito:** suena el plan por un reporte lejos de tus pilotos y, más
  tarde, uno de tus pilotos entra en su radio y suena el de siempre. Son dos noticias distintas.
  Antes compartían conjunto, y el plan callaba avisos de siempre según por dónde fuera su camino.
- **El plan recibe a TODOS los personajes** (`pilotosPlan`, con sus permisos), elijas a quien elijas
  arriba. Hasta el 28-11, con uno elegido el plan no sabía dónde estaba el cyno y vigilaba el camino
  desde donde estabas tú, sin decirlo (también con el panel cerrado). `charLocations` no se tocó.
- **`get_jump_profile` dice «no se sabe»** (`null` y el motivo, por separado skills y naves). Sin
  permiso de skills el plan supone V y nombra el permiso. ⏳ El planificador de salto del mapa sigue
  traduciéndolo a 0 a propósito (`useJumpPlanner.ts`): que lo diga está sin hacer.
- **Los guiones del cálculo están en el repo** (`866f77d`): `scripts/verificar_plan.mjs` y
  `scripts/verificar_salud_intel.mjs`, puerta en `CLAUDE.md` si se tocan `plan.ts` o `saludIntel.ts`.

- **«Cómo viajas» y lo que se carga solo** (28-11, brief `documentacion/brief-plan-nombres-autocarga.md`
  con sus «Decisiones del paso 0», que mandan). **SIN VER EN PANTALLA.**
  - Nombres: «Cómo viajas», «Por puertas», «+ Salto con cyno», «Nave que salta», «Tipo de cyno», y
    «puerta» donde «salto» era puerta. «Ficha» solo queda en el código.
  - **El cyno dura lo que dice el casco de QUIEN LO ENCIENDE** (`duracionCyno`): la base del tipo
    (`jumpships.json`) × 0,5 si es Force Recon o Black Ops. Del SDE con `extract_cyno_fit.py` →
    `public/cyno_fit.json` (qué casco monta qué cyno y los 15 con bono). El salto guarda el TIPO
    (`forma_viaje.tipo_cyno`); sin tipo = «a mano» con su número, que es como se leen las de antes.
    Sin saber el casco del cyno, la base sin bono, y se dice.
  - Naves que posee y nivel de Cynosural Field Theory de TODOS los personajes con CERO peticiones a
    ESI (`plan_datos_salto`, de `asset_stack` y `skill_seen`). Sin permiso o sin sincronizar = «no se
    sabe», nunca «no tiene».
  - Nave propuesta al crear (la que lleva si es de salto), aviso «"X" dice A; está en B» con «Usar B»,
    y papeles preseleccionados SOLO con un único candidato y en un papel vacío (se guarda y se dice;
    una vez por plan y papel, para no pisar al piloto). «Puede encender» = skill Y casco de ahora.
  - ⏳ Qué cyno lleva montado: NO se lee (hora y media de retraso y sin probar con datos reales).
  - ⚠️ «Usar B» cambia la nave del salto guardado, y un salto lo pueden usar varios planes: el botón
    lo dice en su título, no pide confirmación.

## ✅ CERRADO POR AHORA: al abrir, la ventana se quedaba en «No responde» (28-11)

**De 8,6 s a 0,6 s hasta Ready**, medido en la release y visto por RoGiz7 en pantalla.
⏸ **Aparcado A PROPÓSITO** (decidido el 28-11), no olvidado:
- lo que queda hasta Ready es Tauri más `setup()`; `setup()` es la raíz pendiente de la carrera de
  arranque (ver «el intel deja de avisar») y no se toca sin poder provocarla a voluntad;
- las dos esperas de ~200 ms del hilo principal detrás de `bitacora` (`fleet_op_activa`,
  `intel_record_lines`): `bitacora` retiene el candado de principio a fin, y soltarlo o pasar
  comandos a async se decide aparte.
📝 **Para el changelog de la 0.59.0, la frase es «Koru abre más rápido». SIN cifras.**

Historia y medición (para cuando se retome):

Brief `documentacion/brief-arranque-no-responde.md`. **Hecho solo el paso 0: la medición**, detrás de
`KORU_MEDIR_ARRANQUE=1` (apagada sin la variable; un test lo vigila). `src-tauri/src/medir_arranque.rs`:
`setup()` medido DESDE FUERA (de `run()` al evento `Ready`; `setup()` no se tocó, es la raíz de la
carrera de arranque), los tramos de `Db::open`, cada comando en el manejador (hilo principal) con lo
que esperó el candado de la BD y el paso de `auto_sync` en marcha, y la cuenta de hilo principal sin
atender. Informe a los 65 s en `%TEMP%\koru-arranque.txt`: solo nombres de comando y ms.
**Medido (release, datos reales, 28-11):** Ready a los 8.640 ms; «Db::open · ALTER, migraciones y
limpiezas» = 7.840 ms; los otros tres tramos de Db::open, 16 ms. Después, `intel_channels` 609 ms
(0 esperando BD) y `fleet_op_activa` 479 ms (478 esperando BD, paso «ninguno»).
✅ **Arreglado lo de Db::open** (28-11): cronometrado sentencia a sentencia sobre una COPIA de su
base (API de backup), el 98 % era el saneo de `wallet_journal` (6.961 ms). Índice `idx_wj_saneo`
con la misma expresión de fecha: 27 ms y las mismas filas borradas (probado con gemelas
inyectadas en la copia). El tramo entero, de 7.099 a 116 ms en la copia (SQLite 3.38 de Python;
Koru lleva 3.46). ⏳ Falta repetir la medición con la release.
✅ **El relleno de `killmails`** (~75 ms): sigue corriendo en cada arranque (los killmails nuevos
entran SIN víctima y es él quien se la pone), pero con el índice parcial `idx_km_sin_victima`, creado
tras el ALTER de la columna: de 76 a 0 ms en la copia, mismas filas rellenas.
✅ **`intel_channels`** (609 ms en el hilo principal, solo lista la carpeta) pasa a `async`.
✅ **La medición dice ahora QUIÉN tenía la BD** cuando un comando espera: el comando, o «fondo ·
<paso del sync>». ⚠️ Los comandos `async` corren fuera del manejador y salen como «fondo».
✅ **Las dos esperas que quedaban (28-11):** `fleet_op_activa` e `intel_record_lines` esperaban
~870 ms cada una a `bitacora_series` y a `bitacora` (comandos `async` del arranque, y `bitacora`
también desde `auto_sync`). En las dos, el ~75 % era `fleet_serie_negra`, que leía y parseaba los
102 MB de JSON de TODOS los killmails para quedarse con los de las ventanas de las ops. Ahora pide
a SQL solo los de esas ventanas (tramos juntados, con margen; con más de 200 tramos, la consulta de
siempre). Release medida, antes → después: esperas 869 → 234 ms y 866 → 235 ms; hilo principal sin
atender en el primer minuto 3.187 → 1.346 ms; tramo seguido más largo 949 → 930 ms (ahora es el
propio arranque hasta Ready y los primeros comandos).
⏳ Sin tocar a propósito: `bitacora` sigue con el candado cogido de principio a fin (~190 ms;
escribe desbloqueos y la llaman a la vez la pantalla y `auto_sync`), y ningún comando pasa a async.
🧪 Medir sin la app: `KORU_COPIA_BD=<copia> cargo test --release medir_sobre_copia -- --ignored
--nocapture` (con `KORU_VOLCAR=<carpeta>` deja lo que devuelven, para comparar antes y después).

## ✅ HECHO, SIN VER EN PANTALLA: las posiciones viejas ya se dicen (28-11)

Brief `documentacion/brief-posiciones-viejas.md` y sus «Decisiones del paso 0», que mandan.
- `poll_positions` devuelve a todo personaje con permiso de posición, también sin confirmar, con el
  motivo (`sin_token`, `sin_respuesta_posicion`). Desconectado con certeza = confirmado.
- `src/posiciones.ts` (puro, guion `verificar_posiciones.mjs`): cada tarjeta sabe cuándo se confirmó;
  sin confirmar = con permiso y nada cierto en más de 90 s; dos clases, «vieja» y «sin posición».
- `refresh()` confirma, y si la tarjeta nueva llega sin sistema conserva la posición anterior.
- La pastilla dice «Posición: fallo» (ámbar, tras «sin logs» y antes del camino del plan); rojo y
  «No avisa» si por esto los orígenes del intel quedan vacíos. En el mapa, la marca del piloto sin
  confirmar va discontinua y apagada, con «sin confirmar desde hace N min» en el tooltip.
- Revisión del 29-11: `91db483` (una vuelta sin confirmar ya no borra un `online` cierto, regla en
  `onlineTrasVuelta`) y el commit siguiente (nombre propio de la nave al cambiar de nave en el
  sondeo; nombre del sistema y nave en un `refresh()` que confirma). Misma regla: lo que no se
  confirma se queda como estaba.
- ⏳ **Sin tocar, a propósito** (la lista de la pregunta 3 del paso 0): el texto del aviso flotante,
  el minimapa, el plan (`pilotosPlan`), el recorrido, el planificador del mapa y el resto de lectores.
- ⚠️ Antes, con CERO referencias para medir, la pastilla decía «Activo» en verde mientras el hilo se
  saltaba la proximidad (`if !cfg.origins.is_empty()`). El 28-11 se puso en rojo solo el caso de
  las posiciones (`sinReferencias`), que además nombraba una causa falsa con pilotos desconectados
  o apagados. El 29-11 lo sustituye `causaSinOrigenes` (saludIntel.ts), con sus casos en
  `verificar_salud_intel`.

### La historia (antes del arreglo)

`poll_positions` corre cada 30 s. Si falla la llamada entera, `App.tsx` se queda con las posiciones
que tenía, y hasta el 28-11 el fallo se tragaba con `.catch(() => {})`. Ahora solo deja rastro en
consola; la pantalla sigue sin decir nada. Y dentro de Rust, si falla UN personaje (su `/location/`
o su `/ship/`), llega `null` y la app conserva el dato anterior, también en silencio.
Lo que ve el piloto: sus personajes en el último sistema bueno, en el mapa, en el minimapa y en lo
que mide la proximidad del intel, **sin límite de tiempo**: nadie más vuelve a traer posiciones
(`refresh()` solo corre al arrancar, al iniciar sesión y al quitar o borrar un personaje). Hasta
reiniciar Koru o que el sondeo vuelva a funcionar. Rediseñarlo es otra sesión.

## 🐛 ABIERTO: el intel deja de avisar (diagnosticado el 26-11, niveles 1 y 2 hechos, falta la raíz)

**Síntoma**, reproducido por el autor y reportado por usuarios: el mapa grande sigue perfecto —el
feed entra— pero **el minimapa flotante no marca nada y el aviso flotante no se abre ni suena**.
Cerrar y volver a abrir Koru lo arregla a veces.

**Causa probable** (consistente con todo lo observado, no probada en campo):

- Las DOS ventanas flotantes cuelgan del mismo evento, `intel-alert`. El feed del mapa (`intel-lines`)
  se emite aparte y **no** depende de él. Por eso el mapa parece sano.
- Para que se emita `intel-alert`, el vigilante de Rust entra en `if !g.name_to_id.is_empty()`.
  **Con el grafo vacío se salta el matching entero, en silencio.**
- El grafo se manda desde `src/useIntel.ts` con `invoke("set_intel_graph", …).catch(() => {})`
  **una sola vez** (deps `[geo, ne]`, que ya no vuelven a cambiar). **Si esa única llamada falla,
  no se reintenta y nadie se entera.**
- Falla por la **carrera de arranque** ya conocida (el backend aún no ha registrado su estado
  cuando la pantalla pregunta). Es la misma que en la 0.57.0 dejaba la lista de personajes vacía
  para siempre, y muerde más fuerte **justo después de una autoactualización**.
- Y mientras tanto **el badge del vigilante sale verde diciendo «Activo»**, porque el estado que
  publica no mira si hay grafo.

**El arreglo, en tres niveles** (del barato al definitivo):

1. `set_intel_graph` con reintento y **sin catch vacío**, igual que se hizo con `refresh()`.
2. Que el estado del vigilante confiese «sin grafo» y que las ventanas flotantes puedan distinguir
   **«no hay intel» de «estoy rota»**. Hoy no pueden, y por eso costó cuatro mensajes acotarlo.
3. Raíz: que el `setup()` de Rust registre el estado de la app **antes** del trabajo pesado. Eso
   cierra la familia entera, no este caso.

**Hecho (`d7443aa`, sin release, sin probar en el `.exe` de release):** niveles 1 y 2. Además
`set_intel_graph` ya no devuelve `Ok` sin guardar el grafo si el mutex está envenenado, y un grafo
vacío (fallback de `loadJson` si `neweden.json` no carga) acaba en el mismo badge rojo «sin mapa de
sistemas».

**Nivel 3, PARADO a propósito: no es mover una línea.** Todo lo que lleva `AppState` sale del
trabajo pesado: `db` necesita la mudanza de carpeta, la restauración pendiente y `Db::open`, y
`esi` el cliente HTTP. Registrarlo antes obliga a rediseñar: o un estado que se rellena después y
que cada comando tiene que esperar, o sacar a un `manage()` propio, y temprano, lo que no dependa
de la BD (`intel`, `tokens`, `cancel`). Es decisión de diseño, no un arreglo.

**DECIDIDO el 26-11: no se hace todavía, y el motivo es concreto — no sabemos provocar la carrera a
voluntad.** Cualquier rediseño del arranque sería imposible de demostrar, y es un cambio que llega a
todos los usuarios solo, por autoactualización.
➡️ **Lo que va ANTES: un retardo artificial en `setup()` detrás de una bandera de depuración**, para
poder provocar la carrera cuando queramos. Con eso se podría demostrar el arreglo de `d7443aa` —que
hoy tampoco está probado en campo— y cualquier rediseño futuro.
📌 Y hay una tercera opción además de las dos de arriba: **un solo `AppState` con la BD perezosa**,
de modo que `manage()` ocurra al instante y solo esperen los comandos que tocan BD. Toca menos
firmas que partir el estado en dos.

**Los 12 `.catch(() => {})` vacíos del arranque** (misma familia, fuera de `d7443aa` a propósito):
**5 en `App.tsx`, 5 en `map.tsx` y 2 en `whatsnew.tsx`**; en todo `src/` hay **77**.
⚠️ Esas cuentas son de antes del plan y no sé reproducirlas: contando líneas con
`grep -c ".catch(() => {})"` sobre `src/` salen **84 en el tag y 82 en `d1eb4f6`**. Las dos que se
fueron son las de `get_system_kills` en `map.tsx` (fase 2), y una corría al montar el mapa.
⚠️ **Sin números de línea a propósito**: `3b87551` ya movió los de `map.tsx` unas 55 líneas el mismo
día en que se apuntaron. Se buscan por contenido —`.catch(() => {})` en efectos que corren al montar
la ventana principal—, nunca por número.

## 📋 Pendientes

✅ ~~CON PRIORIDAD · el sondeo de posiciones~~: hecho el 28-11, sin ver en pantalla (arriba).

0. **La ronda de `FaltaScope` por los demás paneles.** Desde `0981590` el permiso que falta es un
   error propio (`AppError::FaltaScope`, texto «Falta permiso: …», ayudante `esFaltaPermiso` en
   `src/errores.ts`), pero SOLO lo distinguen el panel de fatiga y el plan. El resto sigue
   enseñándolo crudo o tratando cualquier error igual. Comandos que lo devuelven: los 24 que pasan
   por `token_with_scope` (wallet, skills, assets, industria, mercado, PI, standings, contactos,
   factional, abyssals, minería, fittings, blueprints, perfil de salto…) y `sync_killmails`. Crudo
   se ve sobre todo en el cartel general de `App.tsx` (`tb-error`) y en importar fittings.
1. **Las 16 llamadas a `/universe` de ESI** → al catálogo local. Es la sesión grande y **la que
   abre SKINR**: coger SKINR obliga a subir la fecha de compatibilidad, y eso retira esas rutas.
   **Migrar primero, subir la fecha después. Nunca al revés.**
2. **Los huérfanos de `public/`: NINGUNO desde el 26-11.** Los siete tienen ya su
   `extract_<fichero>.py` (`jumpships`, `ores`, `skill_names`, `npc_corp_systems`, `module_slots`,
   `skill_reqs`, `agents`), cada uno con su vara en la cabecera y un `--medir` para repetirla.
   ✅ Base del guardián fijada (26-11, `sde_check.py --guardar-base`, SDE 3749835) tras revisar la
   regeneración: entran `agentsInSpace`, `npcCharacters`, `npcCorporations` y `npcStations`, y el
   guardián deja de avisar de tablas sin versión.
   ✅ **Tercer tiempo hecho, SIN VER EN PANTALLA** (brief `documentacion/brief-skillcheck-desconocido.md`):
   el skill-check distingue «no lo conozco» de «no pide nada». `skill_reqs.json` lleva `[]` para
   lo que se fitea y no pide nada (1.632 tipos); la regla está en `src/skillCheck.ts`, probada con
   `scripts/verificar_skillcheck.mjs`. Solo lo MONTADO (nave y ranuras) deja el veredicto en «no se
   sabe»; lo que no se conoce en drones y bodega va en una línea discreta, sin ⚠ (decidido con
   RoGiz7: la bodega lleva mineral, combustible, PLEX…). Fiteos y Assets pasan por el mismo
   componente, y es el único sitio que lee `skill_reqs.json`.
   ⏳ **El requisito de nivel 0, por decidir**: hoy una skill que no tienes cuenta como nivel 0, así
   que un requisito de nivel 0 nunca sale. En el SDE 3749835 hay 73 en 56 tipos, y de esos solo UNO
   publicado (Citizen Miner); el resto son los «Academy» sin publicar. Briefs en `documentacion/`
   (`brief-huerfanos-public.md` y `…-decisiones.md`, manda el segundo).
   **Para el changelog de la próxima release** (lo que el piloto nota al regenerar, contado):
   - Encargos de minería, filtro «Mineral»: 8 menas nuevas que antes no se encontraban (las
     Z-Grade), y 5 con su nombre de hoy («Flawed Raspite» y compañía, antes «X-Grade»).
   - Fiteos, assets y plan de estudios: 2 skills que salían como un número ahora tienen nombre
     (Synchronization Rigging y Hybrid Drone Specialization).
   - Mapa, capa «Mis corps NPC»: el Starkmanir Council, que faltaba, ya pinta su sistema si tienes
     LP con él.
   - Fiteos, visor de fits: 96 módulos que se pintaban en «extra» vuelven a su anillo, y el
     Countermeasure Launcher I pasa de la ranura alta a la media.
   - Fiteos y assets, «¿puedes volarlo?»: el skill-check mira ahora 259 tipos que antes no conocía
     (y que contaba como «no pide nada»), entre ellos 7 naves, 23 módulos y 66 implantes
     publicados, y 11 drones T2 piden la skill nueva que les faltaba.
   - Fiteos y assets: si el fit lleva algo montado que Koru no conoce, ya no dice «puedes
     pilotarlo»: dice cuántas cosas no conoce y cuáles. Y mientras carga el catálogo, no dice nada
     (antes decía «puedes pilotarlo» con el catálogo aún vacío).
3. **Mensaje a testers** — el de la 0.57.0 nunca se envió, así que ahora acumula dos versiones.
   Titulares: *tu sesión nunca se perdió* (0.57.0) y *el intel vuelve a avisar* (0.58.0).
4. ✅ ~~**Fuentes Rajdhani**~~: en el repo desde el 29-11 (`public/fonts/`, con su `OFL.txt`), y el
   aviso «didn't resolve at build time» ya no sale. Ninguna release publicada las lleva todavía: la próxima será la primera.
5. **Las notas de la release 0.57.0 en GitHub** siguen con la frase falsa; se editan a mano.
6. **Reintento en `apt-get update`** del workflow: el tope de 45 min es el tope, no la cura.
7. **Cuatro ideas llegadas de usuarios**:
   - clonar el perfil de interfaz de un personaje a los demás — sin tocar;
   - un planificador industrial web como referencia (es una app JS, hace falta navegador para
     verla) — sin tocar;
   - ★ **rutas de salto encadenando escalaciones** — EN CURSO, ver «el plan de escalaciones»
     arriba (fases 1, 2, 3a y 3b hechas; 3a y 3b sin ver);
   - **la lista de personajes de arriba, ilegible pasados ~10** — **HECHA, SIN VER EN PANTALLA**
     (26-11, brief `documentacion/brief-lista-personajes.md`). El nombre del elegido siempre a la
     vista; con más de `UMBRAL_RECOGER` (10) la fila lleva solo los conectados y el elegido, y el
     resto va tras un «+N» con buscador. `online: null` no cuenta como conectado; el «!» de un
     recogido lo lleva el botón. Regla pura en `src/listaPersonajes.ts`, probada con
     `scripts/verificar_lista_personajes.mjs`. Para el changelog de la próxima release.
✅ **Arreglado el 29-11 · abrir el panel del plan apagaba la vigilancia del tramo empezado.**
   Existía desde la fase 2. Con el panel abierto, sin origen desde el que calcular (en Global, o
   con un personaje sin posición, y el plan sin origen fijo), el panel no tenía `resultados`,
   mandaba `[]`, y `tramosPanel ?? tramosEmpezados(...)` no caía a las empezadas porque `[]` no
   es «panel cerrado». El tramo del «▶ Voy» dejaba de vigilarse sin decir nada: el panel solo
   enseña «El intel mira N tramos» con N > 0. **Cómo se encontró:** no por un fallo visto, sino
   preparando la pastilla «Solo el plan», al exigir leer el camino del panel abierto antes de
   afirmar que el aviso del plan suena con los orígenes vacíos. Ahora `tramosDelPanel` y
   `tramosEmpezados` comparten `tramoEmpezado` (plan.ts), con casos en `verificar_plan`.
   ✅ **Y el cabo, cerrado el mismo día:** con el panel abierto solo se vigilaba ESE plan, y las
   empezadas de otros planes dejaban de mirarse. Ahora se mandan siempre las empezadas de todos
   los planes y lo del panel encima, sin duplicar (`tramosAVigilar`); el panel cuenta las de otros.
8. ✅ ~~**Menor · corporación y alianza en `refresh()`**~~ — hecho el 30-11 en `cc48fc3`, sin ver
   en pantalla. Era: si falla `/characters/{id}/`,
   `get_character_cards` manda `corporation_id` y `alliance_id` a `null` y el `...c` de
   `fusionarRefresh` borra los buenos; si falla `resolve_names`, se pierden sus nombres con ids
   buenos. No se conserva a ciegas porque «sin alianza» es un dato legítimo: haría falta que Rust
   distinga «no se pudo saber» de «no tiene».

## Mapa del terreno

- **Intel**: `src-tauri/src/commands.rs` (el hilo vigilante, `spawn_intel_thread`) ·
  `src-tauri/src/chatlog.rs` (lectura de los logs) · `src/useIntel.ts` (orquesta) ·
  `src/intel.ts` (troceo) · `src/map.tsx`, `src/overlay.tsx`, `src/minimapaVentana.tsx` (pintan).
- **Ventanas**: tres, con etiquetas `main`, `overlay` y `minimapa`. En Tauri v2 **las capacidades
  van POR VENTANA**.
- **Planetología**: `src/piFlujo.ts` (la cuenta, pura; la prueba es `scripts/verificar_pi.mjs`) ·
  `src/piPosible.ts`, `src/piPlanificador.ts` y `src/piPersonajes.ts` (las otras cuentas, con
  `verificar_pi_posible`, `verificar_pi_planificador` y `verificar_pi_personajes`) · `src/entreno.ts`
  (el tiempo de entrenamiento, compartido con Estudios; `verificar_entreno`) ·
  `src/planetologia.tsx` (armazón, carga y pestañas) · `src/piProduccion.tsx` y
  `src/piProduccionTablas.tsx` (pintan, no cuentan) · `src/planetas.ts` (nombre del planeta).
- **Datos del SDE**: 31 scripts en `scripts/extract_*.py` → 37 JSON en `public/`, más siete
  embebidos en el binario. El SDE entra SOLO por esos scripts: nada se pide en caliente.
