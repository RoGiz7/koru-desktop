# El estilo de Koru

Salió del panel del plan el 2026-11-29: EVE aplicado a Koru, sobre las plantillas de facción.
**Léelo antes de tocar interfaz.** El panel del plan (`src/planNav.tsx`) es el ejemplo vivo.

## Las ocho reglas

1. **Dentro de los datos, el color solo significa juicio**: verde va bien, rojo se pierde, ámbar
   ojo. Lo que identifica (qué parada, quién, cuál está en camino, de quién es cada barra) va en
   **NEUTRO**: el texto y los grises del tema, distinguiéndose por claridad, nunca por tono.
   **El acento de la facción es para el MARCO**: cabeceras, pestañas, botones, bordes de caja.
   *Por qué (29-11):* la primera versión dejaba lo que identifica «en neutro o en el acento», y el
   acento acabó dentro de los datos. En Gallente el acento es verde, y el número de la parada en
   camino y «EN CAMINO» salían del mismo verde que el margen que va bien. En Amarr el dorado choca
   con el ámbar, y en Blood, Triglaviano y Ambiente nulo, el rojo con «se pierde». No se arregla
   tema a tema: con quince plantillas, alguna siempre pinta el acento del color de un juicio.
   **Y todo panel lleva el acento en su MARCO**, en líneas y fondos: si no, deja de seguir a las
   plantillas. *Por qué (29-11):* al sacar el acento de los datos, el panel del plan por puertas se
   quedó sin una sola regla con el acento o el tinte, y cambiar de plantilla no lo cambiaba de color.
   Ahora lleva la línea de arriba y la que separa la cabecera en `--accent-border`, la franja de
   cifras con borde `--accent-border` y fondo teñido con `--bg-tint`, y la etiqueta del título en
   `--accent-text`. El acento va en líneas y fondos, no en un texto pegado a un dato con juicio: así
   el dorado de Amarr no choca con el ámbar, ni el rojo de Blood con «se pierde».
   **Cuándo una cifra lleva color** (decidido el 01-12, repasando todas las franjas):
   - **Se queda** cuando dice si algo va bien o mal frente a algo: lo perdido y lo que se pierde
     (ISK perdido, naves perdidas, lo que caduca o llega tarde); un margen, beneficio o balance
     **con signo** (verde si es positivo, rojo si es negativo); una eficacia o un acierto frente a
     lo esperado; un desperdicio.
   - **Los totales de dinero no llevan color**, tampoco los de coste (gastos, impuestos, tasas): el
     juicio lo lleva el NETO o el margen, con signo. *Por qué (01-12):* impuestos y tasas fueron en
     rojo un día; en pantalla, un total de coste en rojo se leía como una alarma.
   - **Los pares enfrentados se quedan** (kills / losses, ISK destruido / ISK perdido, daño hecho /
     recibido): es la convención de cualquier killboard y ayuda a leer.
   - **Verde confirma que algo está listo**: «Listos para recoger: 3» va en verde, porque es el dato
     que se mira de un vistazo. Con 0, neutro.
   - **Pasa a neutro** lo que solo cuenta o suma: un total de ingresos (ISK total, bounties), un
     recuento (órdenes de compra, contactos), un valor estimado, un porcentaje que describe y no
     juzga («te llegó el 90 %», «% crítico»).
   - **Un cero no lleva color**, salvo en los pares enfrentados. «Pisadas: 0» o «Parados: 0» en
     verde o en rojo se leen como un juicio que no existe, y un «0.0%» en rojo, como un error. Un
     neto de exactamente 0, neutro (`tonoSigno()` en `src/charts.tsx`). Una eficacia sin nada en
     juego, neutra (`tonoEficacia()`); con ISK en juego, un 0 % sí es un dato y va en rojo.
   - **En la duda, neutro.**
2. **El dato que decide va grande y a la derecha**, en la tipografía de títulos, con su etiqueta
   pequeña debajo. En una parada del plan es el margen: «2 h 10 m · DE SOBRA», «25 m · TARDE».
3. **Lo del conjunto arriba, lo de cada uno abajo.** Una franja de cifras del conjunto, y debajo
   los elementos. No se mezclan.
4. **Etiquetas pequeñas en mayúsculas con espaciado**, en la tipografía de títulos. El texto que
   se lee, en la de cuerpo.
5. **Líneas finas de 1 px y esquinas rectas.** Sin sombras, sin degradados, sin bordes gruesos de
   color a un lado.
   **Se queda redondo solo lo que es redondo por naturaleza** (decidido el 01-12):
   - los retratos de personaje y los logos que van en círculo, y lo que ocupa su sitio cuando no
     hay retrato (una inicial);
   - lo que va montado sobre un retrato circular y forma una pieza con él (la nave en la esquina
     del retrato, un «!» de aviso);
   - los puntos de estado y de leyenda: un punto, no una etiqueta;
   - las formas dibujadas: la rueda de fitting, un anillo que gira, un donut;
   - el tirador de la barra de desplazamiento.
   Todo lo demás, recto: tarjetas, paneles, botones, `select`, campos de texto, segmentos,
   pestañas, chips y píldoras con texto, avisos, menús, barras de progreso, miniaturas de objeto.
   En la duda, recto. **Cómo se escribe:** sin `border-radius` (el del navegador ya es 0); un `0`
   solo si tiene que ganarle a otra regla. Y nada de variables de radio: ya no existen.
   **La lista exacta vive en `scripts/verificar_estilo.mjs`**, con el motivo de cada entrada, y esa
   puerta falla si aparece una esquina redonda fuera de ella. Las hojas de las ventanas que flotan
   sobre el juego (`overlay.css`, `minimapa.css`) no entran todavía: van aparte.
6. **Todo color sale de las variables del tema.** Ningún color escrito a mano en lo nuevo: tiene
   que seguir las plantillas de facción. Si falta una variable, se crea en el sistema de temas
   (`:root` de `src/App.css`), no en el panel.
7. **Iconografía de EVE, sin emoji**: el render de la nave, el icono del módulo o del material.
   Con el typeID comprobado en los catálogos locales (`public/*.json`), nunca de memoria. Para lo
   que es interfaz y no algo del juego (la campana de si suena un aviso), no hay typeID: un dibujo
   de línea en `currentColor` (clase `.ko-ico`), que toma el color de su texto y no lleva ninguno
   propio. Nunca un emoji: cada sistema lo pinta a su manera y con sus colores.
8. **Contraste AA** (4,5:1) en todos los temas, también en las etiquetas pequeñas grises.

## Las variables

En `:root` de `src/App.css`. Las plantillas (`html[data-theme=…]`) solo cambian el acento y el
tinte del fondo, así que **el juicio y los neutros son los mismos en todas**, y solo el marco cambia
con la facción.

| Para qué | Variable |
|---|---|
| Va bien | `--ok` |
| Se pierde | `--danger-text` (texto) · `--danger-bg` · `--danger-border` |
| Ojo | `--warn` (texto) · `--warn-bg` · `--warn-border` |
| Identifica, dentro de los datos (en camino, de quién es cada barra) | Neutros por claridad: `--fg` (lo más claro) · `--fg-muted-2` · `--fg-muted` · `--border-2` · `--bg-control` (lo más oscuro) |
| El marco (cabeceras, pestañas, botones, bordes de caja) | `--accent-text` · `--accent-border` · `--accent` · y para teñir sus fondos, `--bg-tint` (transparente en el tema por defecto) |
| Texto | `--fg` · y para etiquetas y lo secundario, `--fg-muted-2` |
| Celdas y cajas | `--bg-panel-accent` |
| Líneas | `--border` (entre filas) · `--border-accent` · `--border-accent-2` |
| Títulos y cifras | `--font-display` |

⚠️ **`--fg-muted` (#888) no llega a AA en letra pequeña** sobre `--bg-surface` (3,7:1 en el peor
tema). Para etiquetas, `--fg-muted-2` (4,7:1 en el peor). Sí vale para un borde o una pieza gráfica.

Los dos neutros de los relojes del plan, como ejemplo: el que salta en `--border-2` con borde
`--fg-muted` y texto `--fg` (9,3:1); el cyno en `--fg-muted-2` con texto `--bg-app` (6,1:1). Contra
la pista (`--bg-app`), el borde del primero da 4,8:1 y la barra del segundo 6,1:1.

⚠️ **Las líneas del acento no llegan a 3:1 en todos los temas**: contra `--bg-surface` dan 1,95 en
Blood, 2,19 en Triglaviano, 2,62 en Gallente y 2,63 en Minmatar (el resto, por encima de 3,3). Para
una línea de marco, que no lleva información, vale; para algo que hay que leer o pulsar, no: ahí,
`--accent-text`, que pasa de 5,8:1 en todos.

⚠️ `--accent` es un tono MEDIO que se usa de fondo y de texto: no es el color de la facción. Ver el
comentario largo sobre los temas en `App.css` antes de tocarlo.

## Las piezas

Genéricas a propósito, para no inventar otras en el siguiente panel:

| Clase | Qué es |
|---|---|
| `.ko-etiqueta` | Etiqueta pequeña en mayúsculas (regla 4). |
| `.ko-cifras` > `.ko-cifra` | Franja de cifras del conjunto (regla 3), **la de toda la app**. Dentro: `.ko-etiqueta` (arriba), `.ko-cifra-valor` (con `.ko-cifra-de` para «de 3») y `.ko-cifra-pie`. El color del valor, solo si juzga: `.ko-cifra-valor.ok` / `.mal` / `.ko-ojo`. En React se pinta con `<Kpi label value tone pie>` (`src/charts.tsx`; `tone` es `"pos"` verde, `"neg"` rojo u `"ojo"` ámbar, y sin tono neutro; `pie`, opcional, es la línea de debajo) dentro de un `.kpis`, que es la MISMA regla que `.ko-cifras` (comparten selector). En un panel estrecho, `.kpis.compacta`: misma pieza, sin ancho mínimo de celda y con la cifra más pequeña. |
| `.ko-franja` (+ `.ojo`) | Franja de una línea; neutra, y ámbar solo con `.ojo`. |
| `.ko-dato` (+ `.ok` / `.mal`) | El dato que decide, a la derecha (regla 2): `.ko-dato-valor` y `.ko-etiqueta`. |
| `.ko-insignia` | Insignia que identifica, en neutro (regla 1: no en el acento). |
| `.ko-ojo` · `.ko-mal` | Texto con juicio dentro de una línea neutra. |
| `.ko-ico` | Icono de línea de la interfaz (un `<svg>` con `stroke="currentColor"`), sin color propio. |
| `.ko-rejilla` | Rejilla de filas: una fila por elemento y una columna por etapa (nació en Planetología · Producción, una fila por colonia y una columna por tier). Las columnas cambian con los datos, así que el `grid-template-columns` lo pone el componente en cada `.ko-rejilla-fila`; lo demás, la pieza: `.cab` (cabecera, teñida), `.pulsable` / `.abierta`, `.ko-rejilla-grupo` (cabecera de un grupo, p. ej. un personaje), `.ko-rejilla-detalle` (lo que se abre debajo), `.ko-rejilla-cosa` (icono + nombre + cifra + notas), `.ko-rejilla-tesela` (48 px, `.peq` a 32; cuadrada y con el nombre al lado), `.ko-rejilla-nota` (con `.ko-ojo` / `.ko-mal`, que le ganan), `.ko-rejilla-total` y `.ko-rejilla-tabla` (una `.km-table` dentro del mismo marco, con `.num` a la derecha). Marco con la facción (línea de arriba y cabecera); dentro, neutro. |
| `.section-header` | La cabecera de sección (una sola, en `App.tsx`): `.sh-title` en la tipografía de títulos y `.sh-subtitle` en gris. Debajo, una línea de 1 px en `--accent-border` de lado a lado: su única marca de facción. |
| `.panel` | El marco: 1 px de `--border` y esquinas rectas. Solo el de fuera (`.stage > .panel`) lleva la línea de arriba en `--accent-border`; los paneles de dentro se quedan en neutro, para no poner un marco de facción dentro de otro. |

**El tono «ojo» de la franja** (02-12): ámbar para lo que hay que mirar pero todavía no se pierde
(«Caducan en menos de 24 h», «Fábricas sin ruta», «Te falta»). Va con DOS clases,
`.ko-cifra-valor.ko-ojo`, porque `.ko-ojo` sola pesa lo mismo que `.ko-cifra-valor` y ganaría o
perdería según el orden de `App.css`. Rojo sigue siendo solo «se pierde» («Extractores parados»), y a
0 todas neutras.

**La franja de cifras, por dentro.** Las divisiones son el fondo de la franja asomando por un hueco de
1 px. La franja mide `fit-content` (con dos cifras, cada una mide lo suyo y no se estira a media
pantalla) y las celdas tienen `flex-grow`: mientras caben en una fila no hay sitio que repartir y no
crecen; cuando la franja se parte (ocho cifras con la ventana estrecha), cada fila se llena y la
última no deja a la vista un rectángulo del color del hueco. ⚠️ Por eso a un `.kpis` no se le pone
`flex: 1` ni un ancho: con sitio sobrante, las celdas se estiran aunque quepan en una fila.

⚠️ **`kpi-pos` y `kpi-neg` no son el tono de la franja**: quedan sueltas en algunas tablas, hoy sin
ninguna regla que las pinte, y se decidirán una a una. No les des una regla global: encendería todas
esas tablas de rebote. Para texto con juicio dentro de una línea están `.ko-ojo` y `.ko-mal` (no hay
`.ko-ok`).

⚠️ **El color de un dato se pone con su clase, y tiene que ganar a la regla del contenedor**: si la
pieza pone su propio color, declara también `.pieza.muted`, `.pieza.ko-ojo` y `.pieza.ko-mal` (así
`.plan-datos`). *Por qué (30-11):* `.plan-datos` ponía `--fg` e iba después de `.muted` en `App.css`,
y las líneas marcadas en gris salían en blanco.

## Cómo se comprueba

- El contraste se midió para los 15 temas con un guion de una vez (no está en el repo): cada
  color de texto sobre su fondo, aplicando el tinte del tema; las piezas gráficas (barras, bordes)
  contra su fondo, a 3:1. Si cambias un color o añades un tema,
  vuelve a medirlo, y comprueba que el medidor marca MAL con un gris que no llega (`--fg-muted`).
- Lo que se afirme del aspecto se mira en la build de release, en dos o tres plantillas distintas.

## La tipografía de títulos

`--font-display` es **Rajdhani** (Indian Type Foundry, SIL Open Font License 1.1), en los tres pesos
que declara `App.css`: 500, 600 y 700. Va en el repo, en `public/fonts/`, con su `OFL.txt`, que la
licencia exige que viaje con la fuente; se bajó del repositorio oficial de Google Fonts
(`google/fonts`, `ofl/rajdhani`) el 2026-11-29. Si un día faltara un fichero, cae a Inter sin
romper nada, y `vite build` lo avisa con «didn't resolve at build time»: ese aviso es la señal.
