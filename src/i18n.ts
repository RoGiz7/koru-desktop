// i18n ligero: traducción por "string fuente" (la clave es el texto en español).
// t(s, lang) devuelve la traducción al idioma activo, o el propio texto si no hay entrada.
// Esto permite traducir la "chrome" (navegación, cabeceras, pie, botones) sin reescribir
// todas las vistas: lo no traducido se queda en español hasta que se vaya completando.

export type Lang = "es" | "en";

const EN: Record<string, string> = {
  // --- Grupos de navegación / sub-pestañas ---
  Resumen: "Summary",
  Patrimonio: "Wealth",
  PvP: "PvP",
  PvE: "PvE",
  Industria: "Industry",
  Personaje: "Character",
  Mapa: "Map",
  Wallet: "Wallet",
  Assets: "Assets",
  Comercio: "Market",
  Rentabilidad: "P&L",
  "Watchlist de mercado": "Market watchlist",
  "Tus órdenes abiertas: competencia, % vendido y vencimiento":
    "Your open orders: competition, % filled and expiry",
  "Beneficio realizado de tu trading (coste medio ponderado)":
    "Realized profit from your trading (weighted average cost)",
  "Precios, spread y libro por hub · arbitraje entre hubs · buscador de oportunidades":
    "Prices, spread and order book by hub · hub arbitrage · opportunity finder",
  Actividad: "Activity",
  Rivales: "Rivals",
  Batallas: "Battles",
  Rateo: "Ratting",
  "Ingresos PvE": "PvE Income",
  Abyssals: "Abyssals",
  Factional: "Factional",
  Minería: "Mining",
  Planetología: "Planetary",
  Skills: "Skills",

  // --- Subtítulos de cabecera de sección (TAB_HEAD) ---
  "Balance del mes, ingresos y gastos por categoría":
    "Monthly balance, income and expenses by category",
  "New Eden con overlays de actividad, assets y soberanía":
    "New Eden with activity, assets and sovereignty overlays",
  "Killmails, eficacia ISK y actividad de combate": "Killmails, ISK efficiency and combat activity",
  "Actividad diaria y horas calientes (UTC EVE)": "Daily activity and hot hours (EVE UTC)",
  "A quién matas y quién te mata (por personaje y corp)":
    "Who you kill and who kills you (by character and corp)",
  "Concentraciones de killmails por sistema y momento": "Killmail clusters by system and time",
  "Líquido + valor de assets y su evolución en el tiempo":
    "Liquid + asset value and its evolution over time",
  "Balance, ingresos, gastos y movimientos recientes":
    "Balance, income, expenses and recent transactions",
  "SP totales y cola de entrenamiento": "Total SP and training queue",
  "Inventario, tipos y valor estimado de mercado": "Inventory, types and estimated market value",
  "Trabajos activos y registro de minería": "Active jobs and mining ledger",
  "Mineral extraído, valor estimado y por sistema": "Ore mined, estimated value and by system",
  "Tus órdenes de compra/venta en el mercado": "Your buy/sell market orders",
  "Tus órdenes: competencia (¿te han pisado?), % vendido y vencimiento":
    "Your orders: competition (undercut?), % filled and expiry",
  "Ingresos por bounties (PvE)": "Bounty income (PvE)",
  "Sesiones cronometradas + estimación por filamentos": "Timed sessions + estimate from filaments",
  "Sesiones cronometradas de CONCORD Rogue Analysis Beacon (ISK/hora, tasa de muerte, P&L)":
    "Timed CONCORD Rogue Analysis Beacon sessions (ISK/hour, death rate, P&L)",
  "Selecciona un personaje para registrar runs CRAB.": "Select a character to track CRAB runs.",
  "Tu participación en la Guerra de Facciones": "Your Faction Warfare participation",
  "Tus colonias y extractores (PI)": "Your colonies and extractors (PI)",

  // --- Chrome común (barra superior, pie, botones) ---
  Global: "Global",
  "Sincronizar ahora": "Sync now",
  "Cerrar sesión": "Log out",
  "Añadir acceso": "Add access",
  "Conceder acceso": "Grant access",
  "Tema visual": "Visual theme",
  Idioma: "Language",
  "Vista global (todos los personajes)": "Global view (all characters)",
  "Falta acceso a alguna sección": "Missing access to some section",
  "Falta acceso": "Missing access",
  "Volver a iniciar sesión con el set completo para conceder los scopes que faltan":
    "Log in again with the full set to grant the missing scopes",
  "Esperando login…": "Waiting for login…",
  "Descargar e instalar la actualización y reiniciar":
    "Download and install the update and restart",
  "Actualizando…": "Updating…",
  "Actualizar a": "Update to",
  "Acceso a": "Access to",
  "Iniciar sesión con EVE": "Log in with EVE",
  "Cancelar login": "Cancel login",
  "Cancelar el inicio de sesión": "Cancel the login",
  "Sincronizando histórico…": "Syncing history…",
  "no cierres la app": "don't close the app",
  "Sincronizando datos…": "Syncing data…",
  "Esperando inicio de sesión con EVE…": "Waiting for EVE login…",
  "Cargando sección…": "Loading section…",
  "Listo · última sincronización": "Ready · last sync",
  Listo: "Ready",
  "Set completo (recomendado)": "Full set (recommended)",
  "PvP / killmails": "PvP / killmails",
  "Assets / industria": "Assets / industry",
  "Ubicación (sistema actual)": "Location (current system)",
  "Solo identidad (0 scopes)": "Identity only (0 scopes)",
  "Cancelar sincronización": "Cancel sync",
  "Hora EVE (UTC)": "EVE time (UTC)",
  "Tranquility caído o en VIP": "Tranquility down or in VIP",
  "Comprobando estado del servidor…": "Checking server status…",
  "Mapa y datos servidos desde la base de datos local (SDE), sin llamada a ESI":
    "Map and data served from the local database (SDE), no ESI call",
  "SDE local": "SDE local",
  "Estado de la sincronización automática": "Automatic sync status",
  "Sincronizando…": "Syncing…",
  Sync: "Sync",
  "Sin sincronizar": "Not synced",
  // Los dos trabajos largos del intel, vistos desde la barra de estado (ver `ReconBadge`).
  "Aprendiendo nombres": "Learning names",
  "Rehaciendo avistamientos": "Rebuilding sightings",
  "Un trabajo del intel en marcha. Puedes seguir usando Koru.":
    "An intel job is running. You can keep using Koru.",
  "Apoyar el proyecto en Ko-fi (totalmente voluntario)":
    "Support the project on Ko-fi (entirely voluntary)",
  Apoyar: "Support",
  // Idioma propio de Ko-fi en los dos idiomas: nombra una cantidad pequeña y concreta, que es lo
  // que hace que se decida en un segundo. «Support» a secas es abstracto y suena a compromiso.
  "Invítame a un café": "Buy me a coffee",
  "Período": "Period",
  "Hora EVE": "EVE time",
  "Cargando…": "Loading…",
  "Sin datos.": "No data.",
  // --- Bitácora: aviso de desbloqueo + inmersión (Bronce/Plata/Oro/Bitácora ya existen más abajo) ---
  "¡Logro desbloqueado!": "Achievement unlocked!",
  "Sin datos de evolución todavía.": "No evolution data yet.",
  "generada de tu propia historia": "generated from your own history",
  "Suma de puntos por medalla (bronce 1 · plata 3 · oro 8)":
    "Sum of points per medal (bronze 1 · silver 3 · gold 8)",
  "Puntuación": "Score",
  medallas: "medals",
  Progresando: "In progress",
  "logros en marcha, lo más reciente primero": "achievements underway, most recent first",
  Completados: "Completed",
  "medallas de oro conseguidas": "gold medals earned",
  "por dominio · generado de tu propia historia": "by domain · generated from your own history",
  Guerra: "War",
  "Travesía": "Voyage",
  Fortuna: "Fortune",
  "Balance mensual": "Monthly balance",
  // --- Diario (timeline biográfico) ---
  Diario: "Journal",
  Logro: "Achievement",
  "Se unió a": "Joined",
  "Corporación actual": "Current corporation",
  // --- Bitácora: medallas in-game (condecoraciones) ---
  Condecoraciones: "Decorations",
  "Condecoración": "Decoration",
  "Condecorado por": "Decorated by",
  "medallas in-game de corporación": "in-game corporation medals",
  "Pública": "Public",
  // --- Lealtad (LP / misiones) ---
  "Selecciona un personaje para ver sus puntos de lealtad.":
    "Pick a character to see their loyalty points.",
  "Sin LP todavía. Haz misiones para una corporación NPC (y concede el acceso de lealtad al reloguear).":
    "No LP yet. Run missions for an NPC corporation (and grant loyalty access when you re-login).",
  "LP total en": "Total LP across",
  corporaciones: "corporations",
  "ESI expone el saldo de LP, no el historial de misiones. Gasta tu LP en las tiendas de lealtad de cada corp.":
    "ESI exposes your LP balance, not mission history. Spend LP in each corp's loyalty store.",
  // --- Misiones: agentes (standings como progreso) ---
  Agentes: "Agents",
  "Selecciona un personaje para ver sus misiones (LP y agentes).":
    "Pick a character to see their missions (LP and agents).",
  "Sin LP ni agentes todavía. Haz misiones para una corporación NPC (y concede lealtad/standings al reloguear).":
    "No LP or agents yet. Run missions for an NPC corporation (and grant loyalty/standings when you re-login).",
  "agentes · el standing sube con sus misiones": "agents · standing rises with their missions",
  "Los agentes salen de tus standings: cada uno sube al progresar sus misiones. Su ubicación se verá en el mapa.":
    "Agents come from your standings: each rises as you progress their missions. Their location will show on the map.",
  // --- Mapa: agentes/corps en la tarjeta de sistema ---
  "Tus agentes aquí": "Your agents here",
  "Tus corps NPC aquí": "Your NPC corps here",
  "Ver todo en Misiones": "See all in Missions",
  // --- Trabajos por libre (Freelance Jobs) ---
  "Trabajos por libre": "Freelance jobs",
  // Tablón público y contribución personal (freelance.tsx, 2026-09-22).
  "Tablón público de trabajos por libre": "Public freelance job board",
  "abiertos a cualquiera, sin permiso": "open to anyone, no permission needed",
  "Ya participas": "You're in",
  "por unidad": "per unit",
  "Entregar objeto": "Deliver item",
  "ISK que queda por repartir del total inicial": "ISK left to pay out of the initial total",
  "Trabajo por libre": "Freelance job",
  "trabajos activos": "active jobs",
  pendientes: "pending",
  "Selecciona un personaje para ver sus trabajos y proyectos.":
    "Pick a character to see their jobs and projects.",
  "Sin trabajos por libre ni proyectos de corp todavía (o falta conceder el acceso al reloguear).":
    "No freelance jobs or corp projects yet (or you haven't granted access on re-login).",
  "Proyectos de corporación": "Corporation projects",
  Proyecto: "Project",
  "tu aporte": "your contribution",
  "Entregar en": "Deliver at",
  // --- Proyectos personales (metas propias) ---
  "Proyectos personales": "Personal projects",
  Nuevo: "New",
  "Nombre (ej. Cazador del mes)": "Name (e.g. Hunter of the month)",
  Objetivo: "Target",
  Crear: "Create",
  Borrar: "Delete",
  "Sin filtro": "No filter",
  "Buscar sistema…": "Search system…",
  "Buscar tipo…": "Search type…",
  Miles: "Thousands",
  Millones: "Millions",
  "Toda la familia": "Whole family",
  familia: "family",
  "Valor de mercado": "Market value",
  "Volumen (m³)": "Volume (m³)",
  "ISK reproceso 85%": "Reprocess ISK 85%",
  "¡Proyecto completado!": "Project completed!",
  Corp: "Corp",
  "Buscar víctima…": "Search victim…",
  Novedades: "What's new",
  Cerrar: "Close",
  "Logi (gamelogs)": "Logi (gamelogs)",
  "Carpeta de logs EVE": "EVE logs folder",
  "Elige la carpeta 'logs' de EVE (contiene Chatlogs y Gamelogs)":
    "Pick EVE's 'logs' folder (it contains Chatlogs and Gamelogs)",
  "Logs de EVE": "EVE logs",
  "Sin carpeta": "No folder",
  // --- Medallas de corp pintadas (SharedCache, v0.24.0) ---
  Error: "Error",
  entregas: "awards",
  "Medallas de corp (dibujo real)": "Corp medals (real artwork)",
  "SharedCache de EVE no detectada": "EVE SharedCache not detected",
  "Carpeta SharedCache": "SharedCache folder",
  "Preparar medallas": "Prepare medals",
  "Actualizar texturas": "Refresh textures",
  "texturas listas": "textures ready",
  "Texturas extraídas: la Bitácora pinta tus condecoraciones reales.":
    "Textures extracted: the Logbook draws your real decorations.",
  "Extrae las texturas de tu instalación de EVE para ver tus condecoraciones dibujadas.":
    "Extract the textures from your EVE install to see your decorations drawn.",
  // --- Actualización automática al abrir (ver el comentario en App.tsx) ---
  "Actualizando Koru a": "Updating Koru to",
  "Se está descargando e instalando. Koru se reiniciará solo al terminar — no cierres la ventana.":
    "It's downloading and installing. Koru will restart by itself when it's done — don't close the window.",
  "Solo se actualiza al abrir: nunca mientras estás vigilando el intel.":
    "It only updates on launch: never while you're watching intel.",
  // --- Aviso de propiedad (Developer License Agreement §7.1). Ver el comentario en App.tsx: los
  //     nombres de marca van literales fuera de `tr()`; aquí solo la prosa que los rodea.
  "Todos los derechos reservados.": "All rights reserved.",
  "y todos los logotipos e imágenes relacionados son marcas comerciales o marcas registradas de CCP hf.":
    "and all related logos and images are trademarks or registered trademarks of CCP hf.",
  "Koru Desktop es una aplicación de terceros: Fenris Creations no la respalda ni es responsable de ella.":
    "Koru Desktop is a third-party application: Fenris Creations has not endorsed it and is not responsible for it.",
  // --- PvP del gamelog (#45, v0.25.0) ---
  "Cara a cara (gamelog)": "Face to face (gamelog)",
  "Naves y drones": "Ships & drones",
  // "Estructuras", "Tipo", "Fallos" y "Daño recibido" ya existen arriba: no duplicar (TS1117).
  "Daño real contra jugadores, con y sin killmail — del log de combate, desde 2019. Daño y fallos, no muertes.":
    "Real damage against players, with and without a killmail — from the combat log, since 2019. Damage and misses, not kills.",
  "Sin datos todavía: reescanea tus gamelogs en ⚙️ Ajustes → Logs de EVE para poblar esta tabla.":
    "No data yet: rescan your gamelogs in ⚙️ Settings → EVE logs to fill this table.",
  Piloto: "Pilot",
  Estructura: "Structure",
  "Daño dado": "Damage dealt",
  Golpes: "Hits",
  "Te falló": "Missed you",
  "Última vez": "Last seen",
  "Daño que le hiciste": "Damage you dealt them",
  "Golpes · de ellos wrecking": "Hits · of them wrecking",
  "Tus disparos que no acertaron": "Your shots that missed",
  "Daño que te hizo": "Damage they dealt you",
  "Sus disparos que no te acertaron": "Their shots that missed you",
  y: "and",
  "rivales más (ordenado por daño cruzado)": "more rivals (sorted by crossed damage)",
  "Daño PvP (gamelog)": "PvP damage (gamelog)",
  "Título oficial equipado (Cradle of War)": "Equipped official title (Cradle of War)",
  // --- Planetología R1a (dashboard de colonias) ---
  parado: "stopped",
  "sin programa": "no program",
  "cada": "every",
  nivel: "level",
  pins: "pins",
  rutas: "routes",
  "Capacidad bruta/día": "Gross capacity/day",
  capacidad: "capacity",
  "Peor extractor": "Worst extractor",
  Extractores: "Extractors",
  Fábricas: "Factories",
  "Almacenes y launchpads": "Storage & launchpads",
  "Extractores parados": "Stopped extractors",
  "Caducan en <24h": "Expiring in <24h",
  "Sin detalle (aún cargando o sin acceso).": "No detail yet (loading or no access).",
  "Capacidad bruta = lo que tus esquemas pueden producir a ciclo lleno, valorado a precio medio de mercado. Suma la salida de todas las fábricas, también la de los productos intermedios que luego consumes tú, así que no es lo que ganas. Y una fábrica cuenta aunque no le lleguen los insumos.":
    "Gross capacity = what your schematics can produce at full cycle, valued at average market price. It adds up the output of every factory, including the intermediate products you then consume yourself, so it is not what you earn. And a factory counts even if its inputs don't reach it.",
  "* Algún producto sin precio de mercado aún: sincroniza y vuelve.":
    "* Some product has no market price yet: sync and come back.",
  // --- Planetología R1b (planificador inverso) ---
  "Planificador inverso": "Reverse planner",
  "Elige qué quieres fabricar: te digo qué P0 hacen falta, de qué tipos de planeta salen, y qué te falta según tus colonias.":
    "Pick what you want to make: I'll tell you which P0 it needs, which planet types produce them, and what you're missing based on your colonies.",
  "— Elige un producto PI —": "— Pick a PI product —",
  Receta: "Recipe",
  "P0 necesario": "P0 needed",
  "por ciclo": "per cycle",
  "Tipos de planeta": "Planet types",
  // "Tú" ya existe más abajo con la misma traducción ("You"): no duplicar la clave.
  "✓ ya lo extraes · ◐ tienes el planeta pero no ese extractor · ✗ te falta el tipo de planeta":
    "✓ you already extract it · ◐ you have the planet but not that extractor · ✗ you're missing the planet type",
  "Cantidades por un ciclo del objetivo (ratios teóricos del árbol, no de tu producción real).":
    "Amounts for one cycle of the target (theoretical tree ratios, not your real output).",
  "Ya extraes todos los P0 que necesita.": "You already extract every P0 it needs.",
  "Te faltan P0 por extraer:": "P0 you still need to extract:",
  "Avisos de extractor (horas, separadas por coma):":
    "Extractor alerts (hours, comma-separated):",
  "Guardar avisos": "Save alerts",
  "Avisará a": "Will alert at",
  "y al pararse.": "and when stopped.",
  "Colonias de PI aquí": "PI colonies here",
  "sin extractor": "no extractor",
  "Ver en Planetología": "View in Planetary",
  // --- Salud del vigilante de intel (que el badge no pueda mentir) ---
  leyendo: "reading",
  líneas: "lines",
  "log(s)": "log(s)",
  "error leyendo logs": "error reading logs",
  "vigilante sin responder": "watcher not responding",
  "sin logs de ese canal": "no logs for that channel",
  "sin mapa de sistemas: no puede avisar": "no system map: cannot alert",
  // La pastilla del interruptor cuando el vigilante no puede avisar: la palabra tiene que ser
  // verdad sola, sin el badge al lado. Ver `palabraPastilla` en map.tsx.
  "No avisa": "Not alerting",
  "Sin logs": "No logs",
  "El vigilante lee el canal, pero no tiene el mapa de sistemas: no reconoce ninguno y ni el aviso flotante ni el minimapa pueden saltar. Si no se arregla solo, reinicia Koru.":
    "The watcher is reading the channel, but it has no system map: it recognises no systems, so neither the floating alert nor the minimap can go off. If it does not fix itself, restart Koru.",
  "El hilo del intel no responde": "The intel thread is not responding",
  "El vigilante está leyendo de verdad": "The watcher really is reading",
  "No hay ningún log de ese canal en la carpeta. ¿Canal correcto? ¿Has entrado al canal en esta sesión?":
    "There's no log for that channel in the folder. Right channel? Have you joined it this session?",
  // --- F1b: coste del trabajo ---
  sec: "sec",
  índice: "index",
  "Impuesto centro": "Facility tax",
  "Valor estimado del objeto (VEO)": "Estimated item value (EIV)",
  "Índice de coste en sistema": "System cost index",
  "Bonificación de estructura": "Structure bonus",
  "Impuesto de centro": "Facility tax",
  "Recargo de CCS": "SCC surcharge",
  "Coste total del trabajo": "Total job cost",
  "Sin índice de coste: elige una estructura para calcular el coste del trabajo.":
    "No cost index: pick a structure to compute the job cost.",
  "material(es) sin adjusted_price: el VEO se queda corto. Sincroniza precios.":
    "material(s) without adjusted_price: the EIV falls short. Sync prices.",
  // --- F1c: registro de instalaciones + asistente ---
  // OJO: Origen/Tipo/Sistema/Cancelar YA existen más abajo — no repetirlas (TS1117 rompe el build).
  Nombre: "Name",
  Editar: "Edit",
  Rigs: "Rigs",
  Impuesto: "Tax",
  impuesto: "tax",
  Usar: "Use",
  Fabrica: "Builds",
  material: "material",
  coste: "cost",
  tiempo: "time",
  en: "in",
  falta: "missing",
  estimación: "estimate",
  "a mano": "manual",
  "no puede": "can't",
  "sin declarar": "not declared",
  "ficha completa": "complete",
  // Registro de instalaciones: cabecera y plegado.
  ficha: "facility",
  fichas: "facilities",
  "en uso": "in use",
  "ninguna en uso": "none in use",
  "Plegar la lista": "Collapse the list",
  "Desplegar la lista": "Expand the list",
  "Están plegadas y ninguna está declarada todavía: el árbol BOM no usará ninguna hasta que completes al menos una.":
    "They're collapsed and none is declared yet: the BOM tree won't use any until you complete at least one.",
  "Están plegadas. Despliega para editarlas.": "They're collapsed. Expand to edit them.",
  "Mis instalaciones": "My facilities",
  "Nueva ficha": "New facility",
  "Editar ficha": "Edit facility",
  "Nueva ficha de instalación": "New facility record",
  "Guardar ficha": "Save facility",
  "Traer de ESI": "Fetch from ESI",
  "Buscando…": "Fetching…",
  "escribe 2 letras…": "type 2 letters…",
  "— no lo sé —": "— I don't know —",
  "p. ej. el Sotiyo de tu corp (naves T2)": "e.g. your corp's Sotiyo (T2 ships)",
  "para ti: el que te ayude a reconocerla": "for you: whatever helps you recognise it",
  "bonos del SDE": "SDE bonuses",
  "tiene planta de fabricación instalada": "has a manufacturing plant installed",
  "has llenado los": "you've filled the",
  "slots de esta estructura": "slots of this structure",
  "hacen falta el nombre y el sistema": "name and system are required",
  "¿Borrar esta ficha?": "Delete this facility?",
  "sus bonos base se multiplican por": "its base bonuses are multiplied by",
  "elige el sistema para saber cuánto rinden": "pick the system to see how much they give",
  "de aquí salen el índice de coste (ESI, en vivo) y el multiplicador de los rigs":
    "this gives the cost index (live from ESI) and the rigs' multiplier",
  "obligatorio: sin sistema no hay índice de coste ni banda de seguridad":
    "required: no system means no cost index and no security band",
  "EVE no enseña los rigs ni los servicios de una estructura si no tienes roles, y ESI tampoco. Así que lo pones tú: Koru saca los números del SDE a partir de lo que declares.":
    "EVE won't show a structure's rigs or services unless you have roles, and neither does ESI. So you declare them: Koru gets the numbers from the SDE out of what you tell it.",
  "Aún no tienes fichas. Crea una a mano, o trae de ESI las que ya conocemos y complétalas.":
    "No facilities yet. Create one by hand, or fetch the ones we already know from ESI and fill them in.",
  "Solo las marcadas salen en el desplegable del árbol BOM.":
    "Only the ticked ones show up in the BOM tree's dropdown.",
  "¿Tiene la planta de fabricación instalada? Sin ella no se puede fabricar ahí.":
    "Is the manufacturing plant installed? Without it you can't build there.",
  "Trae de ESI las estructuras que ya conocemos por tus assets, con su nombre, sistema y tipo. Los rigs y los servicios los tendrás que declarar tú: eso ESI no lo da.":
    "Fetches the structures we already know from your assets, with their name, system and type. Rigs and services are up to you: ESI doesn't give those.",
  "No hay estructuras nuevas que traer: ya están todas en tu registro.":
    "No new structures to fetch: they're all in your registry already.",
  "No se pudo traer de ESI": "Couldn't fetch from ESI",
  "No se pudo guardar la ficha": "Couldn't save the facility",
  "No se pudo borrar la ficha": "Couldn't delete the facility",
  "Este tipo de estructura no admite la planta de fabricación: lo dice el propio módulo en el SDE (solo encaja en Citadel, Engineering Complex y Refinery).":
    "This structure type can't take the manufacturing plant: the module itself says so in the SDE (it only fits Citadels, Engineering Complexes and Refineries).",
  "este tipo NO admite la planta: lo dice el propio módulo en el SDE":
    "this type can NOT take the plant: the module itself says so in the SDE",
  "si no la tiene, no podrás fabricar ahí y no saldrá en el desplegable":
    "without it you can't build there, and it won't show in the dropdown",
  "Rellena lo que sepas. Lo que dejes en blanco no se inventa: se calcula como si no existiera, así que la cuenta se queda corta y Koru te lo dice. Cuanto más completa, más se acerca — con la ficha entera cuadra al ítem con el juego.":
    "Fill in what you know. What you leave blank isn't made up: it's computed as if it didn't exist, so the figure falls short and Koru says so. The more complete, the closer — with the whole record it matches the game to the item.",
  "si lo dejas en blanco calculamos SIN los bonos de estructura: te quedarás corto":
    "leave it blank and we compute WITHOUT the structure bonuses: you'll fall short",
  "este tipo no tiene bonos de industria (una Citadel normal, p. ej.): se calcula sin ellos":
    "this type has no industry bonuses (a plain Citadel, say): we compute without them",
  "¿no los sabes? Déjalo vacío: calcularemos sin ellos y te lo diremos. Mejor quedarse corto que inventar un bono.":
    "don't know them? Leave it empty: we'll compute without them and tell you. Better to fall short than invent a bonus.",
  "el que cobra el dueño de la estructura. Nadie más lo sabe: ni ESI ni el SDE.":
    "the one the structure's owner charges. Nobody else knows it: not ESI, not the SDE.",
  // Ayuda visual del impuesto: el tooltip del juego tiene cuatro porcentajes y tres son trampas.
  "¿Dónde lo veo? En el juego, al abrir el plano: «Coste total del trabajo» → pasa el ratón por encima.":
    "Where do I find it? In-game, open the blueprint: “Total job cost” → hover over it.",
  "Bonificación por función de estructura": "Structure role bonus",
  "no — lo saca Koru de ESI, en vivo": "no — Koru pulls this from ESI, live",
  "no — sale del SDE por el tipo de estructura": "no — this comes from the SDE, from the structure type",
  "👈 ESTE. Aquí escribirías 1": "👈 THIS ONE. Here you'd type 1",
  "no — es global del juego, Koru ya lo aplica": "no — it's game-wide, Koru already applies it",
  "Escribe solo el número, sin el %. Si tu estructura no cobra nada, deja 0 — es un dato válido, no un hueco.":
    "Type just the number, no % sign. If your structure charges nothing, leave 0 — that's a real answer, not a gap.",
  "Ojo: esto es una foto de lo que TÚ sabes hoy. Si la estación cambia sus rigs o su impuesto, Koru no se entera — vuelve aquí y edítala.":
    "Careful: this is a snapshot of what YOU know today. If the station changes its rigs or its tax, Koru won't find out — come back and edit it.",
  "Ficha completa: tipo, rigs e impuesto declarados. Con estos datos la cuenta cuadra al ítem con el juego — lo verificamos contra un job real. El único margen que queda es que la estación haya cambiado desde que la rellenaste: eso ESI no lo dice y Koru no puede saberlo.":
    "Complete record: type, rigs and tax declared. With this, the figure matches the game to the item — we verified it against a real job. The only margin left is the station having changed since you filled it in: ESI doesn't say, and Koru can't know.",
  "Estimación: te falta declarar": "Estimate: you still have to declare",
  "Lo que falta se calcula como si no existiera, así que la cuenta se queda CORTA, nunca larga.":
    "What's missing is computed as if it didn't exist, so the figure falls SHORT, never long.",
  "rig(s) con alcance sin mapear: no los aplicamos.":
    "rig(s) with an unmapped scope: we don't apply them.",
  "el tipo de estructura (sus 3 bonos)": "the structure type (its 3 bonuses)",
  "los rigs": "the rigs",
  "el impuesto del centro": "the facility tax",
  "— Elige tu instalación —": "— Pick your facility —",
  "elige una instalación para el coste y los bonos": "pick a facility for the cost and the bonuses",
  "aún no tienes fichas elegibles: créala arriba, en «Mis instalaciones»":
    "no eligible facilities yet: create one above, under “My facilities”",
  "Tus fichas de instalación marcadas como elegibles. De la ficha salen el sistema (→ índice de coste y banda de seguridad), el tipo (→ los 3 bonos del SDE) y los rigs. Se editan en «Mis instalaciones», arriba.":
    "Your facility records marked as eligible. The record gives the system (→ cost index and security band), the type (→ the 3 SDE bonuses) and the rigs. Edit them under “My facilities”, above.",
  Instalación: "Facility",
  rigs: "rigs",
  "— Elige tu estructura —": "— Pick your structure —",
  "+ añadir rig…": "+ add rig…",
  "ver rigs de todos los tamaños": "show rigs of every size",
  "no fabrican": "can't manufacture",
  "La Standup Manufacturing Plant I solo encaja en Citadel, Engineering Complex y Refinery: lo dice el propio módulo en el SDE. Un Ansiblex, un Metenox o un cyno no fabrican, así que no te los ofrecemos. Ojo: que una estructura salga aquí NO significa que tenga la planta instalada — eso ESI solo se lo cuenta a un Director de la corp dueña.":
    "The Standup Manufacturing Plant I only fits Citadels, Engineering Complexes and Refineries: the module itself says so in the SDE. An Ansiblex, a Metenox or a cyno can't manufacture, so we don't offer them. Careful: a structure showing up here does NOT mean the plant is installed — ESI only tells that to a Director of the owning corp.",
  "no conocemos ninguna estructura tuya: sincroniza tus assets y concede «read_structures»":
    "we don't know any structure of yours: sync your assets and grant “read_structures”",
  "elige una estructura para el coste y los bonos": "pick a structure for the cost and the bonuses",
  "Tu estructura. De ella salen su sistema (→ índice de coste y multiplicador de los rigs) y sus bonos de industria, todo del dato: no hay que ponerlos a mano.":
    "Your structure. It gives its system (→ cost index and rig multiplier) and its industry bonuses, all from the data: no need to type them in.",
  "Impuesto del centro: lo pone el dueño de la estructura, así que ni ESI ni el SDE lo saben. Es lo ÚNICO que hay que escribir.":
    "The facility tax: it's set by the structure's owner, so neither ESI nor the SDE know it. It's the ONLY thing you have to type.",
  "Rigs de esta estructura (ESI no los expone: elígelos una vez). Koru saca su bono, el multiplicador de seguridad y a qué aplica.":
    "This structure's rigs (ESI doesn't expose them: pick them once). Koru works out their bonus, the security multiplier and what they apply to.",
  "Aplica a este producto": "Applies to this product",
  "No aplica: es de otra cosa": "Doesn't apply: it's for something else",
  "Alcance aún no mapeado: NO se aplica (preferimos quedarnos cortos a inventar un bono)":
    "Scope not mapped yet: NOT applied (we'd rather fall short than invent a bonus)",
  // --- F1a: árbol BOM (qué hace falta para fabricar) ---
  Material: "Material",
  Necesitas: "You need",
  Tienes: "You have",
  "Te falta": "Missing",
  Carreras: "Runs",
  produce: "produces",
  estimado: "estimated",
  Highsec: "Highsec",
  Lowsec: "Lowsec",
  "Nullsec / WH": "Nullsec / WH",
  "Ver qué hace falta para fabricarlo": "See what it takes to build it",
  "Desplegar sus materiales": "Expand its materials",
  "Este plano no fabrica nada (o el SDE no lo tiene).":
    "This blueprint doesn't build anything (or the SDE doesn't have it).",
  "«Tienes» suma tus assets (los del personaje activo, o de todos en Global). Un material desplegado usa el ME de TU plano; si no lo tienes, se calcula con ME 0 y se marca «estimado» — nunca se disfraza de real.":
    "“You have” adds up your assets (the active character's, or everyone's in Global). An expanded material uses YOUR blueprint's ME; if you don't own it, it's computed with ME 0 and flagged “estimated” — never disguised as real.",
  // --- F1a: biblioteca de blueprints (Industria) ---
  "Tu biblioteca de blueprints": "Your blueprint library",
  "Cargando biblioteca de blueprints…": "Loading blueprint library…",
  "Sin acceso a tus blueprints: concede el grupo «Industria» en «Conceder acceso».":
    "No access to your blueprints: grant the “Industry” group in “Grant access”.",
  "No tienes blueprints.": "You have no blueprints.",
  Blueprints: "Blueprints",
  Blueprint: "Blueprint",
  "Buscar blueprint…": "Search blueprint…",
  "Mostrando los primeros": "Showing the first",
  "afina con las pestañas o el buscador.": "narrow it down with the tabs or the search box.",
  "Cadenas P0→P4": "P0→P4 chains",
  // Pestaña de Planetología («Producción» e «Histórico» ya estaban)
  "Cadenas": "Chains",
  "No se pudieron cargar los precios": "Couldn't load prices",
  // Planetología · Producción (vista Visual)
  "No se pudieron leer los esquemas de PI (pi_schematics.json).": "Couldn't read the PI schematics (pi_schematics.json).",
  "Sale de tu red": "Leaves your network",
  "Lo que tu red sostiene sola": "What your network sustains on its own",
  "algún producto sin precio": "some product has no price",
  "Ahora, con lo guardado": "Now, with what's stored",
  "Da para": "Lasts",
  "da para": "lasts",
  "Caducan en menos de": "Expire in under",
  "No se pudieron leer o guardar las horas de aviso; se cuenta con 8 h": "Couldn't read or save the alert hours; using 8 h",
  "Fábricas sin ruta": "Factories without a route",
  "producto": "product",
  "productos": "products",
  "fábrica": "factory",
  "fábricas": "factories",
  "sin ruta de entrada de": "no input route for",
  "No se cuentan.": "They aren't counted.",
  "fábricas con un esquema que Koru no conoce: no se cuentan.": "factories with a schematic Koru doesn't know: they aren't counted.",
  "ESI enseña cada colonia como estaba la última vez que la abriste en el juego.": "ESI shows each colony as it was the last time you opened it in the game.",
  "Colonia": "Colony",
  "Extrae": "Extracts",
  "Sale de la red": "Leaves the network",
  "colonia": "colony",
  "colonias": "colonies",
  "Pulsa para ver sus pines": "Click to see its pins",
  "Extractor": "Extractor",
  "extractores": "extractors",
  "Recibe de": "Receives from",
  "va a": "goes to",
  "Total que sale": "Total leaving",
  "No sale nada de tu red.": "Nothing leaves your network.",
  "Nada que traer de fuera": "Nothing to bring in",
  "Posible": "Possible",
  "Sin precio": "No price",
  "Sus insumos": "Its inputs",
  "Ya te sobra": "Already left over",
  "falta el precio de": "price missing for",
  "Insumos": "Inputs",
  "Salida": "Output",
  "Valores a precio medio.": "Values at average price.",
  "A": "For",
  "A 1 personaje le falta el permiso de assets": "1 character is missing the assets permission",
  "personajes les falta el permiso de assets": "characters are missing the assets permission",
  "A falta de un insumo": "One input short",
  "a falta de un insumo": "one input short",
  "A tiro con lo guardado": "Within reach with your stock",
  "A tiro con lo que te sobra": "Within reach with your surplus",
  "Abriría": "Would open",
  "Cada uno, con todo tu excedente: es esto o lo otro, no se suman.": "Each one with all your surplus: it's one or the other, they don't add up.",
  "Cantidad finita": "Finite amount",
  "Con": "With",
  "abrirías": "you'd open",
  "Con lo guardado": "With your stock",
  "Con lo guardado no llega a un ciclo de nada": "Your stock isn't enough for one cycle of anything",
  "Con lo que te sobra cada hora": "With what you have left over each hour",
  "Con lo que tienes guardado": "With what you have stored",
  "Leyendo tus hangares…": "Reading your hangars…",
  "Lo de cada planeta es de la última vez que abriste la colonia en el juego; lo de los hangares, de la última lectura de tus assets.": "Each planet's stock is from the last time you opened the colony in the game; the hangars', from the last read of your assets.",
  "Lo gastas todo": "You use it all",
  "Lo gastas todo en": "You use it all in",
  "Manda": "Limited by",
  "manda": "limited by",
  "No lo produces": "You don't produce it",
  "No se pudieron leer los hangares de": "Couldn't read the hangars of",
  "lo guardado puede ser más": "your stock may be more",
  "No te sobra nada del P1 en adelante": "Nothing left over from P1 up",
  "Podrías fabricar": "You could make",
  "Sale de": "Comes from",
  "Se fabrica con": "Made from",
  "Te da para": "Enough for",
  "Te sobra cada hora": "Left over each hour",
  "Te sobran": "Left over",
  "Usaría guardado que hoy alimenta a tus fábricas": "Would use stock that feeds your factories today",
  "Valdría": "Worth",
  "Ya tienes colonia en": "You already have a colony on",
  "ciclo": "cycle",
  "ciclos": "cycles",
  "de una fábrica": "of one factory",
  "en hangares": "in hangars",
  "en planetas": "on planets",
  "más a los que les faltan dos insumos": "more that are two or more inputs short",
  "personaje": "character",
  "personajes": "characters",
  "pide": "needs",
  "planetas y hangares": "planets and hangars",
  "precio medio": "average price",
  "que se acaba antes": "which runs out first",
  "sus insumos": "its inputs",
  "todo en hangares": "all in hangars",
  "todo en planetas": "all on planets",
  "ya te sobra": "already left over:",
  "El extractor da para el": "The extractor covers",
  "de las fábricas": "of the factories",
  "No extraes": "You don't extract",
  "aquí": "here",
  "Su extractor está parado": "Its extractor is stopped",
  "No lo extraes donde se gasta": "Not extracted where it's used",
  "Las fábricas piden": "The factories ask for",
  "el extractor da para el": "the extractor covers",
  "En": "In",
  "Guardado": "Stored",
  "Unos": "About",
  "si lo compras": "if you buy it",
  "Sin ruta de": "No route for",
  "sin ruta de": "without a route for",
  "De lo guardado": "From storage",
  "Lo guardado ya se habrá acabado": "What was stored will have run out by now",
  "Extractor parado": "Extractor stopped",
  "no lo produce tu red": "your network doesn't produce it",
  "Le llega el": "Gets",
  "menos del": "less than",
  "Solo fábricas": "Factories only",
  "Sin extractores": "No extractors",
  "Caduca en": "Expires in",
  // Planetología · Producción (vista Tablas)
  "Visual": "Visual",
  "Tablas": "Tables",
  "Por producto · toda la red": "By product · whole network",
  "Por colonia": "By colony",
  "Produces": "You produce",
  "Gastas": "You use",
  "Qué pasa con él": "What happens to it",
  "Falta porque quien lo fabrica va frenado": "Missing because whoever makes it is held back",
  "Te falta: lo traes de fuera o una fábrica va a medias": "Missing: bring it in from outside or a factory runs at part rate",
  "sin ruta de entrada": "without an input route",
  "Se gasta en": "Used in",
  "Con ruta": "With route",
  "Parados": "Stopped",
  "Vista por última vez": "Last seen",
  "no se pudo leer": "couldn't be read",
  "No se pudo leer el catálogo de planetas: las colonias salen sin su número": "Couldn't read the planet catalog: colonies are shown without their number",
  "Lo que produces (verde), lo que podrías hacer con tus insumos (ámbar) y lo que te falta (gris).":
    "What you produce (green), what you could make from your inputs (amber), and what you're missing (gray).",
  // Tipos de planeta: ya no van aquí. Salen del SDE (pi_p0_planets.json, `nombreTipoPlaneta` en
  // piComun.ts); estas entradas eran la clave misma y en castellano salían en inglés.
  // --- Cazador: fichar por nombre (Fase 3.5, 0.26.0) ---
  "Nadie con ese nombre entre tus aprendidos.": "Nobody by that name among your learned hostiles.",
  "Fichar por nombre (ESI)": "File by name (ESI)",
  "ESI no conoce ese nombre. Tiene que ser exacto (las mayúsculas dan igual).":
    "ESI doesn't know that name. It must be exact (case doesn't matter).",
  "No se pudo consultar ESI. Inténtalo en un momento.": "Couldn't reach ESI. Try again in a moment.",
  "Fichado. Aún sin avistamientos: en cuanto aparezca en tu intel, su rastro, sus horas y sus naves nacen aquí.":
    "Filed. No sightings yet: as soon as they show up in your intel, their trail, hours and ships are born here.",
  // --- Retos de corporación (Bitácora, 0.26.0) ---
  "Retos de corporación": "Corporation challenges",
  "El objetivo lo pone tu corp; la aportación es tuya": "Your corp sets the goal; the contribution is yours",
  "tu aportación": "your contribution",
  // "Daño" ya existe más abajo (con comillas — el grep anti-duplicados debe ignorarlas).
  Escaneado: "Scanned",
  ficheros: "files",
  fichero: "file",
  // --- Fase 3 de la mudanza de carpeta: borrar la antigua (Ajustes → Datos) ---
  "Carpeta antigua": "Old folder",
  "con una copia de tu base de datos": "with a copy of your database",
  "Borrar la carpeta antigua": "Delete the old folder",
  "Carpeta antigua borrada": "Old folder deleted",
  liberados: "freed",
  "Es tu copia de seguridad de antes de mover los datos. Si la borras y algún día instalas a mano una versión anterior a la 0.49, esa versión no encontrará tus datos.":
    "It's your backup from before the data was moved. If you delete it and one day manually install a version earlier than 0.49, that version won't find your data.",
  "Pendiente de escanear": "Not scanned yet",
  Logi: "Logi",
  "del histórico de combate": "from your combat history",
  "Curación dada": "Healing given",
  "Reps recibidas": "Reps received",
  Logis: "Logi",
  "Reparación remota, del histórico de combate": "Remote repairs, from your combat history",
  "Aún no hay datos de logi. Abre ⚙️ Ajustes → Logs de EVE y pulsa Escanear para leer tus gamelogs.":
    "No logi data yet. Open ⚙️ Settings → EVE logs and press Scan to read your gamelogs.",
  "Escudo dado": "Shield given",
  "Blindaje dado": "Armor given",
  "Casco dado": "Hull given",
  "Escudo recibido": "Shield received",
  "Blindaje recibido": "Armor received",
  "Casco recibido": "Hull received",
  "A quién curaste": "Who you healed",
  "De quién recibiste": "Who healed you",
  "Módulo": "Module",
  Escudo: "Shield",
  Blindaje: "Armor",
  Casco: "Hull",
  Desglose: "Breakdown",
  Dado: "Given",
  Recibido: "Received",
  "top 8": "top 8",
  "Sin datos para este desglose.": "No data for this breakdown.",
  "Actualización de datos: reescanea para reprocesar tu histórico de logi.":
    "Data update: re-scan to reprocess your logi history.",
  "Título equipado": "Equipped title",
  "logros EVE": "EVE achievements",
  "Reconstrucción": "Reconstruction",
  "Minería, rateo y viaje del histórico local — años que ESI no guarda":
    "Mining, ratting and travel from your local history — years ESI doesn't keep",
  "Minería, rateo y viaje reconstruidos de tu histórico de gamelog local (años que ESI no guarda)":
    "Mining, ratting and travel reconstructed from your local gamelog history (years ESI doesn't keep)",
  Ciclos: "Cycles",
  "Menas distintas": "Distinct ores",
  "Unidades / mes": "Units / month",
  "Top menas (por unidades)": "Top ores (by units)",
  "Rateo (bounties)": "Ratting (bounties)",
  "ISK en recompensas": "ISK in bounties",
  Pagos: "Payouts",
  "ISK / mes": "ISK / month",
  Viaje: "Travel",
  Saltos: "Jumps",
  "Sistemas más visitados": "Most visited systems",
  Dónde: "Where",
  "Del extraído del gamelog, se pudo situar en un sistema el": "Of the gamelog's extracted ore, we could place in a system",
  "Bruto (gamelog)": "Gross (gamelog)",
  "Precio bounty de ratas (gamelog)": "Rat bounty value (gamelog)",
  Fallos: "Misses",
  Especiales: "Special",
  "Daño por arma": "Damage per weapon",
  "Fallos por arma": "Misses per weapon",
  Oficiales: "Officers",
  Capitales: "Capitals",
  "Del gamelog, por arma o dron, y de todo tu histórico. Es daño y fallos, NO muertes: el log no dice qué arma remató a cada rata, y en un mismo segundo golpeas a varios objetivos.":
    "From the gamelog, per weapon or drone, across your whole history. It is damage and misses, NOT kills: the log never says which weapon finished a rat, and in a single second you hit several targets.",
  "Fuera de": "Outside",
  "La ventana crece con cada sincronización.": "The window grows with every sync.",
  "Prueba «Día» o «Semana»: en «Mes» hay muy pocos puntos.":
    "Try “Day” or “Week”: “Month” has too few points here.",
  "no hay desglose (las filas importadas del CSV no lo traen), así que el eje se recorta ahí: no es que mataras cero ratas, es que no se sabe.":
    "there is no breakdown (rows imported from the CSV don't carry it), so the axis is clipped there: it's not that you killed zero rats, it's that we don't know.",
  "Se pudo situar en un sistema el": "We could place in a system",
  "del bruto.": "of the gross.",
  "El bruto sale del gamelog y llega a 2019: es lo que valían las ratas, no lo que cobraste. No dividas una columna por la otra.":
    "The gross comes from the gamelog and reaches back to 2019: it is what the rats were worth, not what you were paid. Don't divide one column by the other.",
  "Del ISK cobrado, solo lleva sistema el": "Of the ISK you were paid, a system is known for only",
  "el wallet solo sabe dónde ocurrió cada pago cuando ESI lo etiquetó, y las filas importadas del CSV no lo traen.":
    "the wallet only knows where a payment happened when ESI tagged it, and rows imported from the CSV don't carry that tag.",
  "el resto cuenta en el Total, pero no en ninguna línea de sistema.":
    "the rest counts toward the Total, but not toward any system line.",
  "Dónde rateaste": "Where you ratted",
  "Dónde minaste": "Where you mined",
  "Dónde peleaste": "Where you fought",
  atribuido: "attributed",
  "Sacado del canal Local, que anuncia cada cambio de sistema. Solo se atribuyen las sesiones cuyo chatlog se conserva; el resto cuenta en los totales de arriba, pero no aquí.":
    "Taken from the Local channel, which announces every system change. Only sessions whose chatlog still exists are attributed; the rest count in the totals above, but not here.",
  "Aún no hay datos reconstruidos. Abre ⚙️ Ajustes → Logs de EVE y pulsa Escanear.":
    "No reconstructed data yet. Open ⚙️ Settings → EVE logs and press Scan.",
  gamelog: "gamelog",
  "Rateo (gamelog)": "Ratting (gamelog)",
  "Minería (gamelog)": "Mining (gamelog)",
  "Extraído (gamelog)": "Extracted (gamelog)",
  "Desperdiciado (gamelog)": "Wasted (gamelog)",
  Desperdiciado: "Wasted",
  "% desperdicio": "Waste %",
  "Extraído / mes": "Extracted / month",
  "Desperdiciado / mes": "Wasted / month",
  "Crítico (gamelog)": "Critical (gamelog)",
  "Crítico": "Critical",
  "% crítico": "Critical %",
  "Extraído (base+crít)": "Extracted (base+crit)",
  "Crítico / mes": "Critical / month",
  "Superpone Extraído (cuadra con ESI) + Crítico + Desperdiciado del gamelog (líneas discontinuas)":
    "Overlays Extracted (matches ESI) + Critical + Wasted from the gamelog (dashed lines)",
  "El desperdiciado solo se muestra en modo «Unidades» (el log no indica la mena del residuo).":
    "Wasted only shows in “Units” mode (the log doesn't state the residue's ore).",
  // ---- v18 en las vistas: calidad del golpe, salvage, residuo por mena y bonificaciones de mando.
  // La escala de calidad es la del juego; el par ES↔EN se fijó por daño medio, no por traducción.
  Roza: "Grazes",
  Alcanza: "Glances Off",
  Impacta: "Hits",
  Perfora: "Penetrates",
  Destroza: "Smashes",
  Destruye: "Wrecks",
  Calidad: "Quality",
  "Calidad del golpe": "Hit quality",
  Dados: "Given",
  Recibidos: "Taken",
  "Del gamelog, todo tu histórico. Seis escalones de calidad, de Roza (el peor) a Destruye (wrecking): la misma escala en español y en inglés, emparejada por el daño medio de cada verbo, no por traducción.":
    "From the gamelog, your whole history. Six quality steps, from Grazes (worst) to Wrecks: the same scale in Spanish and English, paired by each verb's average damage, not by translation.",
  "Restos recuperados": "Wrecks salvaged",
  "Intentos fallidos": "Failed attempts",
  "Del gamelog, todo tu histórico: restos de naves recuperados con éxito e intentos que fallaron. El log no dice qué salió de cada resto; eso solo lo sabe tu bodega.":
    "From the gamelog, your whole history: ship wrecks successfully salvaged and attempts that failed. The log doesn't say what came out of each wreck; only your cargo hold knows that.",
  "Residuo por mena": "Residue by ore",
  "Mena destruida por el módulo, atribuida a su mena. El log solo lo detalla desde":
    "Ore destroyed by the module, attributed to its ore. The log only details it since",
  "el % se calcula contra lo extraído desde esa fecha, no contra todo el histórico.":
    "the % is computed against what was extracted since that date, not the whole history.",
  "% perdido": "% lost",
  "Bonificaciones de mando": "Command bursts",
  "Pulsos de tus módulos de mando y a cuántos miembros de flota llegó cada uno (suma de todos los pulsos, no gente distinta: el log no dice a quién).":
    "Pulses of your command burst modules and how many fleet members each one reached (sum across pulses, not distinct people: the log doesn't say who).",
  Pulsos: "Pulses",
  "Miembros bonificados": "Members boosted",
  Combate: "Combat",
  "Daño hecho": "Damage done",
  "Daño recibido": "Damage taken",
  "% wrecking hecho": "Wrecking % done",
  "% wrecking recibido": "Wrecking % taken",
  "Daño hecho / mes": "Damage done / month",
  "Daño recibido / mes": "Damage taken / month",
  "Ratas más batidas (por daño)": "Most-hit rats (by damage)",
  "Superpone el bounty reconstruido del gamelog (fuente separada, línea discontinua)":
    "Overlays the bounty reconstructed from the gamelog (separate source, dashed line)",
  "Superpone la minería reconstruida del gamelog (solo en modo Unidades, línea discontinua)":
    "Overlays the mining reconstructed from the gamelog (Units mode only, dashed line)",
  "La línea del gamelog solo se muestra en modo «Unidades» (no tiene m³ ni ISK).":
    "The gamelog line only shows in “Units” mode (it has no m³ or ISK).",
  "Puntuación de logros oficial de EVE (Cradle of War)":
    "Official EVE achievement score (Cradle of War)",
  "Total dado": "Total given",
  "Total recibido": "Total received",
  "HP curados por": "HP healed per",
  Apoyo: "Support",
  Escudero: "Shield Warden",
  Chapista: "Field Mender",
  Soldador: "Welder",
  Capataz: "Foreman",
  "Voz de mando": "Voice of Command",
  "Pulsos de Mining Foreman lanzados a la flota": "Mining Foreman bursts pulsed to your fleet",
  "Miembros de flota bonificados por tus módulos de mando (suma de pulsos)":
    "Fleet members boosted by your command bursts (sum across pulses)",
  "Filón": "Motherlode",
  "Unidades extraídas en ciclos críticos": "Ore units mined in critical cycles",
  Chatarrero: "Scrapper",
  "Restos de naves recuperados": "Ship wrecks salvaged",
  Trotamundos: "Globetrotter",
  "Saltos entre sistemas": "Jumps between systems",
  Demoledor: "Wrecker",
  "Golpes wrecking asestados (Destruye)": "Wrecking hits landed (Wrecks)",
  Artillero: "Gunner",
  "Daño total infligido (del gamelog, con o sin muerte detrás)":
    "Total damage dealt (from the gamelog, kill or no kill behind it)",
  "Sistemas distintos donde has minado (del gamelog + chatlog)":
    "Distinct systems you've mined in (from the gamelog + chatlog)",
  "Escudo remoto reparado (dado)": "Remote shield repaired (given)",
  "Blindaje remoto reparado (dado)": "Remote armor repaired (given)",
  "Casco remoto reparado (dado)": "Remote hull repaired (given)",
  Carpeta: "Folder",
  nuevos: "new",
  "Error al escanear": "Scan error",
  "Aún no tienes proyectos personales. Crea uno: ponle nombre, elige una métrica y un objetivo.":
    "No personal projects yet. Create one: give it a name, pick a metric and a target.",
  "Los trabajos por libre y proyectos de corp son por personaje: elige uno para verlos.":
    "Freelance jobs and corp projects are per character: pick one to see them.",
  "Tus metas propias + los objetivos del juego (Freelance + Proyectos de corp), en un mismo sitio.":
    "Your own goals + the game's objectives (Freelance + Corp Projects), all in one place.",
  "Objetivos del EVE actual (Freelance Jobs + Proyectos de corp), en vivo desde ESI — el sucesor de las Opportunities.":
    "Current EVE objectives (Freelance Jobs + Corp Projects), live from ESI — the successor to Opportunities.",
  "Selecciona un personaje para ver sus trabajos por libre.":
    "Pick a character to see their freelance jobs.",
  "Sin trabajos por libre. Únete a alguno en la ventana de Oportunidades del juego (y concede el acceso al reloguear).":
    "No freelance jobs. Join one from the game's Opportunities window (and grant access when you re-login).",
  "Trabajos por libre en los que participas (Freelance Jobs de EVE), en vivo desde ESI — el sucesor de las Opportunities.":
    "Freelance jobs you take part in (EVE Freelance Jobs), live from ESI — the successor to Opportunities.",
  "Aún no hay hitos que contar. Juega, sincroniza y tu historia se irá escribiendo sola aquí.":
    "No milestones to tell yet. Play, sync, and your story will write itself here.",
  "Vista global: hitos de todos tus personajes. Elige un personaje para ver también su trayectoria de corporaciones.":
    "Global view: milestones from all your characters. Pick a character to also see their corporation history.",
  "Tu biografía en New Eden, tejida por Koru desde tu histórico local y tu corporationhistory pública.":
    "Your New Eden biography, woven by Koru from your local history and your public corporation history.",

  // --- Ajustes / copia de seguridad ---
  Ajustes: "Settings",
  "Datos y copia de seguridad": "Data & backup",
  "Crear copia de seguridad": "Create backup",
  "Restaurar copia de seguridad": "Restore backup",
  "Guarda TODO tu histórico local en un archivo: flotas y sus películas, Social, intel, PvP, wallet, minería, patrimonio, notas…":
    "Saves ALL your local history to one file: fleets and their movies, Social, intel, PvP, wallet, mining, wealth, notes…",
  "Reemplaza tus datos actuales por los de una copia y reinicia la app.":
    "Replace your current data with a backup and restart the app.",
  "Copia de seguridad creada": "Backup created",
  "Se reiniciará la app para aplicar la restauración. ¿Continuar?":
    "The app will restart to apply the restore. Continue?",
  "Esto reemplazará TODOS tus datos actuales. ¿Seguro?":
    "This will replace ALL your current data. Are you sure?",
  "Abrir carpeta de datos": "Open data folder",
  "Última copia": "Last backup",
  nunca: "never",
  "Copias automáticas": "Automatic backups",
  "Elegir carpeta de copias automáticas": "Choose automatic backup folder",
  "Sin carpeta seleccionada": "No folder selected",
  "Elegir carpeta…": "Choose folder…",
  Frecuencia: "Frequency",
  Conservar: "Keep",
  Diaria: "Daily",
  Semanal: "Weekly",
  "Al abrir": "On launch",
  Todas: "All",

  // --- Navegación (mapa) ---
  "Navegación": "Navigation",
  Ruta: "Route",
  Salto: "Jump",

  // --- Capas del mapa (OVERLAYS label/short) + categorías + sub-filtros ---
  "Ubicación": "Location",
  "Tu PvP": "Your PvP",
  "Tus assets": "Your assets",
  "Tu minería": "Your mining",
  "Standings NPC": "NPC standings",
  Standings: "Standings",
  "Lugares notables": "Notable places",
  Lugares: "Places",
  Seguridad: "Security",
  "Soberanía": "Sovereignty",
  "Guerra de facciones": "Faction Warfare",
  Facciones: "Factions",
  "Kills última hora": "Kills last hour",
  "Jumps última hora": "Jumps last hour",
  "Intel en vivo (chat)": "Live Intel (chat)",
  Intel: "Intel",
  "Incursiones (Sansha)": "Incursions (Sansha)",
  Incursiones: "Incursions",
  "Tú": "You",
  Universo: "Universe",
  "En vivo": "Live",
  Todos: "All",
  Alianzas: "Alliances",
  "Históricos": "Historic",

  // leyendas del context card (por capa)
  "Cargando mapa…": "Loading map…",
  Expandir: "Expand",
  Plegar: "Collapse",
  "Dónde están tus personajes ahora mismo.": "Where your characters are right now.",
  "Ningún personaje con ubicación. Inicia sesión con la feature “Ubicación (sistema actual)” para verlos en el mapa.":
    "No character with location. Log in with the “Location (current system)” feature to see them on the map.",
  "Cargando tus personajes… Las tarjetas tardan un momento al arrancar.":
    "Loading your characters… The cards take a moment at startup.",
  "Ninguno de tus personajes tiene el permiso «Ubicación (sistema actual)». Pulsa «Conceder acceso» y marca esa casilla.":
    "None of your characters has the “Location (current system)” permission. Hit “Grant access” and tick that box.",
  "Tus personajes no están conectados a EVE ahora mismo. Koru solo sitúa a quien está dentro del juego.":
    "Your characters aren’t logged into EVE right now. Koru only places pilots who are in game.",
  "Tienen el permiso y no constan desconectados, pero EVE aún no ha dado su posición. Se reintenta cada 30 segundos.":
    "They have the permission and aren’t marked offline, but EVE hasn’t given their position yet. It retries every 30 seconds.",
  "Ninguno de tus personajes tiene posición ahora mismo.":
    "None of your characters has a position right now.",
  "Lugares notables de New Eden: hubs comerciales, sistemas históricos y puntos calientes de PvP.":
    "Notable places of New Eden: trade hubs, historic systems and PvP hotspots.",
  "Tu actividad PvP: tamaño = volumen, color = seguridad.":
    "Your PvP activity: size = volume, color = security.",
  "Cluster coloreado por seguridad (verde high · naranja low · rojo null).":
    "Cluster colored by security (green high · orange low · red null).",
  "Soberanía: cada color es una alianza/facción que controla el sistema.":
    "Sovereignty: each color is an alliance/faction that controls the system.",
  "Guerra de facciones: color = imperio que controla; tamaño/intensidad = cuán disputado está el sistema.":
    "Faction Warfare: color = controlling empire; size/intensity = how contested the system is.",
  "Incursiones de Sansha: sistemas infestados (el más grande = staging). Color = estado (rojo establecida · naranja movilizando · amarillo retirándose).":
    "Sansha incursions: infested systems (the largest = staging). Color = state (red established · orange mobilizing · yellow withdrawing).",
  "Conexiones de wormhole a Thera/Turnur (datos de eve-scout): sistemas k-space con salida (cian = Thera, naranja = Turnur). El tooltip muestra tipo, tamaño máx y horas restantes.":
    "Wormhole connections to Thera/Turnur (eve-scout data): k-space systems with an exit (cyan = Thera, orange = Turnur). The tooltip shows type, max size and hours left.",
  "Kills de jugadores en la última hora (datos en vivo de ESI).":
    "Player kills in the last hour (live ESI data).",
  "Saltos por sistema en la última hora (datos en vivo de ESI).":
    "Jumps per system in the last hour (live ESI data).",
  "Dónde has minado (mining ledger, últimos 90 días).":
    "Where you've mined (mining ledger, last 90 days).",
  "Dónde tienes assets (estaciones, estructuras y en el espacio).":
    "Where you have assets (stations, structures and in space).",
  "Por dónde han pasado tus personajes, deducido de su posición: una línea por piloto. Arranca en las últimas 6 horas y el desplegable amplía la ventana.":
    "Where your characters have been, inferred from their position: one line per pilot. Starts at the last 6 hours and the dropdown widens the window.",
  "Tus standings con las facciones NPC llevados al mapa: cada sistema se pinta según cómo te trata la facción que lo controla. Necesita tus contactos sincronizados; sin ellos no hay nada que pintar.":
    "Your NPC faction standings on the map: each system is painted by how the faction controlling it treats you. Needs your contacts synced; without them there is nothing to paint.",
  "Sistemas donde tienes agentes, por el nivel del mejor de cada uno (gris L1 · teal L2 · azul L3 · ámbar L4 · rojo L5).":
    "Systems where you have agents, by the level of the best one in each (grey L1 · teal L2 · blue L3 · amber L4 · red L5).",
  "Corporaciones NPC donde tienes puntos de lealtad: cuanto más intenso el ámbar, más corps tuyas hay en ese sistema.":
    "NPC corporations where you hold loyalty points: the deeper the amber, the more of your corps are in that system.",
  "Lo que están cantando tus canales de intel, sistema a sistema: en rojo los avisos, con los saltos que te separan de cada uno.":
    "What your intel channels are calling, system by system: alerts in red, with how many jumps separate you from each.",

  // KPIs contextuales del mapa
  "Dueños distintos": "Distinct owners",
  "Sistemas disputados": "Contested systems",
  "Sistemas con standing +": "Systems with + standing",
  "Incursiones activas": "Active incursions",
  "Conexiones Thera/Turnur": "Thera/Turnur connections",
  "Personajes situados": "Characters located",
  "Lugares en el mapa": "Places on the map",
  "Sistemas con datos": "Systems with data",
  "Sistemas (tu PvP)": "Systems (your PvP)",
  Kills: "Kills",
  Losses: "Losses",

  // panel de sistema seleccionado
  "salto con aviso": "jump with a report",
  "saltos con avisos": "jumps with reports",
  "Viajes": "Trips",
  "Ningún viaje en esta ventana. Un viaje son 3 saltos o más sin pararte 20 minutos.": "No trips in this window. A trip is 3 or more jumps without stopping for 20 minutes.",
  "Parte del recorrido no la vimos: Koru cerrado o el piloto desconectado.": "Part of the route was not seen: Koru closed, or the pilot logged off.",
  "Sin incidentes: ni un aviso ni un disparo.": "No incidents: not one report, not one shot.",
  "cantado MIENTRAS estabas dentro": "reported WHILE you were inside",
  "cantado": "reported",
  "antes de entrar": "before you entered",
  "Perdiste una nave": "You lost a ship",
  "Kill": "Kill",
  "Avisos de intel por el camino": "Intel reports along the way",
  "Naves que perdiste en el viaje": "Ships you lost on this trip",
  "Kills durante el viaje": "Kills during the trip",
  "Crucero": "Cruiser",
  "Fragata": "Frigate",
  "Un crucero entra solo; hasta 2 destructores o 3 fragatas, y cada nave gasta su filamento.": "A cruiser enters alone; up to 2 destroyers or 3 frigates, and each ship burns its own filament.",
  "Filamentos que se gastan. Lo pone la clase, pero puedes entrar con menos naves.": "Filaments consumed. The class sets it, but you can enter with fewer ships.",
  "Filamentos gastados": "Filaments consumed",
  "El ISK/hora ignora": "ISK/hour ignores",
  "run de menos de un minuto": "run under a minute",
  "runs de menos de un minuto": "runs under a minute",
  " (y las abortadas). El P&L sí las cuenta: el filamento se gastó igual.": " (and aborted ones). The P&L does count them: the filament was spent all the same.",
  "Koru ha arrancado en modo gráfico compatible porque el intento anterior no llegó a mostrar la ventana. Todo funciona, pero el dibujado va por un camino más lento.": "Koru started in compatible graphics mode because the previous attempt never showed a window. Everything works, but drawing takes a slower path.",
  "Entendido": "Got it",
  "Los blueprints no se venden en el mercado: no cuentan al total. Añade su valor a mano si lo vendes por contrato.": "Blueprints are not sold on the market: they do not count towards the total. Add their value by hand if you sell them by contract.",
  "blueprint no contado": "blueprint not counted",
  "blueprints no contados": "blueprints not counted",
  "el juego les ponía": "the game valued them at",
  "No se venden en el mercado, solo por contrato: pon su valor a mano si lo sabes.": "They are not sold on the market, only by contract: enter their value by hand if you know it.",
  "Los blueprints no cuentan para el patrimonio. Un BPC no se puede vender en el mercado —solo por contrato—, así que ningún precio de mercado le corresponde. Un BPO sí se vende, pero el average_price de ESI es su valor base, no lo que sacarías por él, y la investigación (ME/TE) no aparece en ningún precio automático.":
    "Blueprints do not count towards net worth. A BPC cannot be sold on the market — only by contract — so no market price applies to it. A BPO can be sold, but ESI's average_price is its base value, not what you would get for it, and research (ME/TE) shows up in no automatic price.",
  "Leí la carpeta": "I read the folder",
  "ejemplo": "example",
  "ficheros dentro": "items inside",
  "Buscar": "Find",
  "Se encontraron varias. Elige la tuya:": "Several were found. Pick yours:",
  "No se encontró ninguna carpeta con chats. Se ha mirado en las bibliotecas de Steam declaradas (incluidas las de otros discos), en Wine, en Lutris y en Documentos. Si tu EVE está en otro sitio, elígela a mano.": "No folder with chat logs was found. I looked in the Steam libraries Steam itself declares (including ones on other drives), in Wine, in Lutris and in Documents. If your EVE lives somewhere else, pick it by hand.",
  "Diagnóstico para soporte": "Diagnostics for support",
  "Reúne los datos técnicos de tu equipo para pegarlos al pedir ayuda. Lo verás antes de copiarlo, y no se envía a ningún sitio.": "Gathers your machine's technical details so you can paste them when asking for help. You see it before copying, and nothing is sent anywhere.",
  "Esto es TODO lo que se comparte. No incluye nombres de personaje, corporación, sistemas ni rutas con tu nombre de usuario. No se envía a ningún sitio: lo copias tú y lo pegas donde quieras.": "This is EVERYTHING that gets shared. No character names, corporations, systems, or paths containing your username. Nothing is sent anywhere: you copy it and paste it wherever you want.",
  "No se pudo copiar solo. Selecciona el texto y cópialo a mano.": "Couldn't copy automatically. Select the text and copy it by hand.",
  // --- F3 · Producción (histórico de industria) ---
  "Producción": "Production",
  "(lo que ya salió del horno)": "(what already came out of the oven)",
  "Todavía no hay ningún trabajo guardado. Koru empieza a grabar en cuanto lances el primero; ESI solo mira 90 días atrás, así que lo de antes ya no está.": "No jobs saved yet. Koru starts recording as soon as you install your first one; ESI only looks 90 days back, so anything older is already gone.",
  "Koru guarda esto desde el": "Koru has been recording this since",
  "Lo anterior no es un cero: es que no se miraba.": "What came before isn't a zero: it's that nobody was looking.",
  "Trabajos guardados": "Jobs recorded",
  "Unidades producidas": "Units produced",
  "Valor a precio medio": "Value at average price",
  "Tasas de instalación": "Install fees",
  "Esto NO es tu beneficio: faltan los materiales. ESI no dice qué material entró en cada trabajo ni a qué precio lo compraste, así que Koru no se lo inventa. El valor está a precio MEDIO de New Eden, que no es lo que tú venderías en tu hub.": "This is NOT your profit: the materials are missing. ESI doesn't say which materials went into each job or what you paid for them, so Koru doesn't make it up. The value uses the New Eden AVERAGE price, which is not what you'd sell for at your hub.",
  "todavía en marcha": "still running",
  "sin precio conocido": "with no known price",
  "Todavía no ha salido del horno.": "It hasn't come out of the oven yet.",
  "sin plano en los datos": "with no blueprint in the data",
  "no entran en el total": "are not in the total",
  "30 días": "30 days",
  "7 días": "7 days",
  "Invención: lo que decía la ficha y lo que salió": "Invention: what the sheet said and what came out",
  "Intentos": "Attempts",
  "Esperados": "Expected",
  "Conseguidos": "Achieved",
  "Tasa real": "Actual rate",
  "Dentro de lo normal: la diferencia cabe en la variación esperada de ±SIGMA éxitos. Con estos números no se puede hablar de buena ni de mala suerte.": "Within normal: the gap fits inside the expected variation of ±SIGMA successes. With these numbers you can't call it good or bad luck.",
  "La diferencia se sale de la variación esperada (±SIGMA éxitos), pero hacen falta cientos de intentos para que eso signifique algo más que una racha.": "The gap falls outside the expected variation (±SIGMA successes), but it takes hundreds of attempts before that means anything more than a streak.",
  "Qué has producido, por valor": "What you've produced, by value",
  "Quién produce": "Who produces",
  "Ocultar el detalle": "Hide the detail",
  "Ver los": "See the",
  "trabajos": "jobs",
  "Tasa": "Fee",
  "Sin precio o sin plano para valorarlo.": "No price or no blueprint to value it with.",
  "Lo que sale de aquí es un BPC, y un BPC no tiene valor en Koru.": "What comes out of this is a BPC, and a BPC has no value in Koru.",
  "Se enseñan los 300 más recientes de": "Showing the 300 most recent of",
  // --- R1d · Histórico de la PI ---
  "Histórico de la PI": "Planetary history",
  "Histórico de PI": "Planetary history",
  "Un día sin datos no es un almacén vacío: es que Koru no estaba abierto.": "A day with no data is not an empty warehouse: it's that Koru wasn't open.",
  "Programas registrados": "Programs recorded",
  "Días observados": "Days observed",
  "Colonias que aparecen": "Colonies seen",
  "Lo que había en los almacenes": "What was sitting in the warehouses",
  "Es el saldo de cada día: sube al extraer y baja al fabricar o lanzar. No es lo que extraes.": "This is each day's balance: it goes up as you extract and down as you manufacture or launch. It is not what you extract.",
  "El eje son los días con datos, no un calendario.": "The axis is days with data, not a calendar.",
  "Ocultar los programas": "Hide the programs",
  "programas de extracción": "extraction programs",
  "Programado": "Installed",
  "Producto": "Product",
  "Ritmo": "Rate",
  "Caducó": "Expired",
  "Media por hora del programa entero, como «Promedio por hora» en el juego.": "Hourly average over the whole program, as in the game's «Average per hour».",
  // --- Con quién vuelas (espejo de Rivales, desde los killmails) ---
  "Con quién vuelas": "Who you fly with",
  "Quién aparece contigo en tus kills, y en bandas de cuántos": "Who shows up with you on your kills, and in gangs of what size",
  "Quien aparece contigo en un killmail estaba contigo. Sale de tus kills guardados, no de la API de flotas: esa solo la puede leer quien manda la flota.": "Whoever shows up with you on a killmail was there with you. This comes from your saved kills, not the fleet API: only the fleet commander can read that one.",
  "No hay kills con el JSON completo. Pulsa «Reprocesar daño» en PvP: sin el detalle no se sabe quién más estaba.": "No kills with the full JSON. Hit “Reprocess damage” in PvP: without the detail there's no way to know who else was there.",
  "Kills mirados": "Kills examined",
  "2 años": "2 years",
  "1 año": "1 year",
  "En esta ventana no hay ningún kill tuyo. Fuera de ella hay FUERA.": "There isn't a single kill of yours in this window. Outside it there are FUERA.",
  "Ventana activa: quedan FUERA kills tuyos anteriores.": "Window active: FUERA earlier kills of yours are left out.",
  "El kill más antiguo de esta ventana es del": "The oldest kill in this window is from",
  "Días juntos": "Days together",
  "Todo en un solo día: coincidisteis en una operación, no es que voléis juntos.": "All on a single day: you were in the same operation, not flying together.",
  "Compañeros distintos": "Distinct wingmates",
  "Se enseñan los TOP de LARGO compañeros.": "Showing the top TOP of LARGO wingmates.",
  "El killmail más antiguo guardado es del": "The oldest killmail on record is from",
  "Antes de eso no es que volaras solo: es que no hay datos.": "Before that it isn't that you flew alone: there's simply no data.",
  "«En banda» = kills con SIGNO atacantes o menos.": "“In gang” = kills with SIGNO attackers or fewer.",
  "Tus propios personajes no salen en la lista: con multibox coparían el podio.": "Your own characters aren't listed: with multiboxing they'd take over the podium.",
  "Todos tus kills fueron en solitario (o sin nadie más identificable).": "All your kills were solo (or with nobody else identifiable).",
  "En banda": "In gang",
  "Kills juntos": "Kills together",
  "Su nave habitual": "Their usual ship",
  "Flotas": "Fleets",
  "Grabar una op": "Record an op",
  "Graba la composición y el movimiento de la flota que mandas": "Records the composition and movement of the fleet you command",
  "Graba la composición y el movimiento de una flota MIENTRAS LA MANDAS. Con los killmails no basta: un piloto que solo repara nunca aparece en ellos, así que los logi y los ojos solo se ven grabando el roster.": "Records a fleet's composition and movement WHILE YOU COMMAND IT. Killmails aren't enough: a pilot who only repairs never shows up on them, so logi and eyes are only visible by recording the roster.",
  "Solo se puede grabar la flota que mandas tú: a quien no es el comandante, EVE no le deja leer los miembros.": "You can only record the fleet you command: EVE won't let anyone but the commander read the members.",
  "Ningún personaje tiene el permiso de flotas todavía. Se concede con «＋ Conceder acceso» → Set completo.": "No character has the fleet permission yet. Grant it with “＋ Grant access” → Full set.",
  "Grabando": "Recording",
  "un sondeo cada SEG segundos": "one poll every SEG seconds",
  "En la flota": "In the fleet",
  "Sistemas ocupados": "Systems held",
  "Sondeos": "Polls",
  "CAMBIOS cambios en el último sondeo.": "CAMBIOS changes on the last poll.",
  "Sin cambios en el último sondeo — es lo normal: solo se guarda lo que cambia.": "No changes on the last poll — that's normal: only changes get saved.",
  "Terminar la grabación": "Finish the recording",
  "Quién la manda": "Who commands it",
  "Nombre de la op": "Op name",
  "opcional — para reconocerla luego": "optional — so you can recognise it later",
  "Esto es una op, grábala": "This is an op, record it",
  "Lo grabado incluye a tus compañeros: su nave y su sistema a lo largo del tiempo. Se queda en tu ordenador y no se envía a ningún sitio, pero es lo más sensible que guarda Koru — cuidado con las capturas.": "What's recorded includes your fleetmates: their ship and system over time. It stays on your computer and is never sent anywhere, but it's the most sensitive thing Koru holds — be careful with screenshots.",
  "Sonda de flotas": "Fleet probe",
  "Todavía no se ha preguntado nada a ESI: falta un paso previo.": "Nothing has been asked of ESI yet: there's a step missing first.",
  "no tiene el scope esi-fleets.read_fleet.v1.": "does not have the esi-fleets.read_fleet.v1 scope.",
  "«Set completo» NO lo incluye: está fuera del set mientras sea un experimento. Hay que concederlo suelto.": "“Full set” does NOT include it: it stays out of the set while it's an experiment. It has to be granted on its own.",
  "Márcalo en tu aplicación del portal de desarrollo de EVE y espera unos minutos a que el SSO lo propague.": "Tick it in your EVE developer portal application and wait a few minutes for the SSO to propagate it.",
  "⚠️ Ese login deja al personaje SOLO con ese scope. Hazlo en un ALT y devuélvele después el «Set completo».": "⚠️ That login leaves the character with ONLY that scope. Do it on an ALT and give it back the “Full set” afterwards.",
  "Scopes que tiene ahora": "Scopes it has right now",
  "Flotas (con quién vuelas)": "Fleets (who you fly with)",
  "Sonda de flotas (diagnóstico)": "Fleet probe (diagnostic)",
  // El consejo de este diagnóstico decía lo CONTRARIO de lo que hace el código hasta el
  // 2026-09-16: ver el comentario largo en App.tsx.
  "«Set completo» SÍ lo incluye desde agosto de 2026. Si este personaje no lo tiene, es que inició sesión antes de esa fecha o con un acceso suelto.":
    "“Full set” HAS included it since August 2026. If this character doesn't have it, they signed in before that date or with a single-purpose access.",
  "Barra superior → «＋ Conceder acceso» → Acceso a: «Set completo (recomendado)» → Iniciar sesión.":
    "Top bar → “＋ Grant access” → Access to: “Full set (recommended)” → Sign in.",
  "⚠️ No uses un acceso suelto para esto: un login granular REEMPLAZA los scopes del personaje y le quitaría los demás.":
    "⚠️ Don't use a single-purpose access for this: a granular login REPLACES the character's scopes and would strip the rest.",
  "Estando en flota, pregunta a ESI qué te deja leer a ti. Solo el comandante puede leer la lista de miembros: si Flotas sale vacía, esto dice si es por eso o si algo falla. No enseña nombres.":
    "While you're in a fleet, asks ESI what it will let YOU read. Only the fleet commander can read the member list: if Fleets comes up empty, this tells you whether that's why or whether something is broken. It shows no names.",
  "No lleva la lista de miembros: solo cuántos son y qué campos trae cada uno, que es lo único que hace falta para decidir. Tampoco se envía a ningún sitio.": "It does not include the member list: only how many there are and what fields each one carries, which is all we need to decide. It isn't sent anywhere either.",
  "Elige primero un personaje (o concédele el scope de flotas desde «Añadir personaje»).": "Pick a character first (or grant it the fleet scope from “Add character”).",
  "Copiado": "Copied",
  "Arrastra para mover el aviso donde quieras": "Drag to move the alert wherever you want",
  "El aviso está colocado a mano": "The alert is placed by hand",
  "Lo arrastraste a un sitio concreto, así que el monitor y la esquina de abajo no se aplican.": "You dragged it somewhere specific, so the monitor and corner below don't apply.",
  "Volver a la esquina": "Back to the corner",
  "Viaje elegido": "Selected trip",
  "Aviso de intel": "Intel report",
  "Pincha uno para verlo en el mapa.": "Click one to see it on the map.",
  "Ida y vuelta: se enseña hasta dónde llegaste, no que volviste a casa.": "Round trip: it shows how far you got, not that you came home.",
  "Tus kills": "Your kills",
  "Tus losses": "Your losses",
  "Tu ISK": "Your ISK",
  "Tu historial de PvP en este sistema. Lo que importa es el balance: si has muerto aquí más de lo que has matado, el sistema ya te ha avisado una vez.":
    "Your PvP history in this system. What matters is the balance: if you have died here more than you have killed, the system has already warned you once.",
  "Kills 1h": "Kills 1h",
  "Jumps 1h": "Jumps 1h",
  "Assets (stacks)": "Assets (stacks)",
  "Ruta desde": "Route from",
  "Saltar desde": "Jump from",

  // paneles de Ruta y Salto
  "New Eden completo (líneas = stargates).": "Full New Eden (lines = stargates).",
  "cargando datos en vivo…": "loading live data…",
  "Posa el ratón un instante para activar el zoom con rueda":
    "Hover for a moment to enable wheel zoom",
  "Más corta": "Shortest",
  "Más segura": "Safer",
  "Menos segura": "Less safe",
  "Sin ruta por stargates": "No stargate route",
  "Elige origen y destino": "Choose origin and destination",
  Limpiar: "Clear",
  Destino: "Destination",
  "Escribe un sistema…": "Type a system…",
  "Añadir destino": "Add destination",
  "También puedes hacer click en sistemas del mapa para añadirlos · doble-click en el mapa = zoom.":
    "You can also click systems on the map to add them · double-click the map = zoom.",
  "Sistemas de la ruta": "Route systems",
  "Abrir en Dotlan": "Open in Dotlan",
  "Cargar de": "Load from",
  "— manual —": "— manual —",
  "★ = la tienes": "★ = you own it",
  Nave: "Ship",
  "Calculado por nave y Jump Drive Calibration":
    "Computed from ship and Jump Drive Calibration",
  Rango: "Range",
  "Rango (LY)": "Range (LY)",
  "Jump Drive Calibration: +20% de rango por nivel (a V se dobla)":
    "Jump Drive Calibration: +20% range per level (doubles at V)",
  "Jump Fuel Conservation: −10% de consumo por nivel":
    "Jump Fuel Conservation: −10% consumption per level",
  "sistemas al alcance": "systems in range",
  "elige el origen": "choose the origin",
  "Sistema de salto…": "Jump system…",
  "Aquí": "Here",
  "Destino (para el fuel)…": "Destination (for fuel)…",
  "fuera de rango": "out of range",
  "Fatiga: falta el acceso. Pulsa «Conceder acceso» y vuelve a iniciar sesión con este personaje para verla.":
    "Fatigue: access missing. Click “Grant access” and log in again with this character to see it.",
  "Fatiga actual": "Current fatigue",
  ninguna: "none",
  "tras saltar → cooldown": "after jump → cooldown",
  fatiga: "fatigue",
  distancia: "distance",
  "por el casco": "from the hull",
  "Fatiga: no se pudo leer": "Fatigue: could not be read",
  "El cálculo supone cero.": "The estimate assumes zero.",
  "Elige tu nave (rango y fuel salen del SDE) y tus skills; el rango se calcula solo. Click en el mapa: 1º fija el origen, 2º el destino. Resalta en morado los low/null alcanzables.":
    "Choose your ship (range and fuel come from the SDE) and your skills; range is computed automatically. Click on the map: 1st sets the origin, 2nd the destination. Reachable low/null highlighted in purple.",

  // --- Intel en vivo ---
  "Intel en vivo": "Live Intel",
  // ⚠️ El botón es TAMBIÉN el interruptor de los avisos (`alertsEnabled: intel.live`) y el texto
  //    solo hablaba de mantenerlo activo: quien lo apagaba para «ahorrar» se quedaba sin alarmas.
  "Mantener el intel activo aunque mires otras secciones. Es también el interruptor de los avisos: apagado, no suena ni notifica nada, tampoco el plan.":
    "Keep intel running even while viewing other sections. It's also the alerts switch: when off, nothing sounds or notifies, not even the plan.",
  Activo: "Active",
  Apagado: "Off",
  "Ir al intel": "Go to intel",
  "Ir a Planetología": "Go to Planetary",
  actual: "current",
  "vs su media": "vs its average",
  "sistema(s)": "system(s)",
  "Configuración": "Settings",
  "Carpeta de logs": "Logs folder",
  "(sin definir)": "(not set)",
  Canales: "Channels",
  "Seleccionar canales…": "Select channels…",
  "canal(es)": "channel(s)",
  "No se encontraron canales en la carpeta.": "No channels found in the folder.",
  "Recencia (min)": "Recency (min)",
  "Alerta ≤ saltos": "Alert ≤ jumps",
  "Rastro (min)": "Trail (min)",
  "Antigüedad máxima de un avistamiento en el rastro. 0 = sin límite.":
    "Maximum age of a sighting kept in the trail. 0 = no limit.",
  Interceptando: "Intercepting",
  Seguido: "Followed",
  Leyenda: "Legend",
  Sonido: "Sound",
  Probar: "Test",
  "Mostrar solo intel en rango": "Show only intel in range",
  saltos: "jumps",
  "Puntos de ancla (proximidad)": "Anchor points (proximity)",
  "Sistema… (nombre o parte)": "System… (name or part)",
  "Sin anclas. También puedes pinchar un sistema → “⚓ Anclar aquí”.":
    "No anchors. You can also click a system → “⚓ Anchor here”.",
  "La alerta usa el sistema más cercano entre tu personaje y tus anclas.":
    "The alert uses the nearest system between your character and your anchors.",
  "Abre la ⚙ y elige carpeta y al menos un canal para empezar.":
    "Open ⚙ and choose a folder and at least one channel to start.",
  "Sin actividad reciente.": "No recent activity.",
  "Posible flota": "Possible fleet",
  "Cazador individual": "Lone hunter",
  "hostiles (posible flota)": "hostiles (possible fleet)",
  "• 1 hostil (cazador individual)": "• 1 hostile (lone hunter)",
  "Hostiles habituales": "Frequent hostiles",
  "Los más reportados en intel; se aprenden aunque no estén en Rivales.":
    "Most reported in intel; learned even if not in Rivals.",
  "Aún no hay datos. Deja correr el intel un rato.":
    "No data yet. Let intel run for a while.",
  "visto en": "seen in",
  Rastro: "Trail",
  "Rastro ✓": "Trail ✓",
  Seguir: "Track",
  "Seguir ✓": "Tracking ✓",
  Ficha: "Profile",
  "Abrir ficha del hostil": "Open hostile profile",
  "Abrir ficha completa en Cazador (PvP)": "Open full profile in Hunter (PvP)",
  "último visto": "last seen",
  "primer visto": "first seen",
  // --- Cazador: menciones vs avistamientos (los dos números que se leían igual) ---
  // ⚠️ «Menciones» y «Avistamientos» NO son sinónimos aquí. Si al traducir se igualan, vuelve el
  // problema que esto arregla: dos cifras distintas en la misma pantalla diciendo lo mismo.
  // (la clave `Menciones` ya existía más abajo, para el botón de ordenar de la lista: es la
  //  misma palabra y el mismo significado, así que se reutiliza.)
  "menciones en el intel": "mentions in intel",
  // El `title` del ×N de las dos listas de habituales (Cazador y mapa). Dice de qué son las veces,
  // porque el número suelto es justo lo que se leía como «menciones».
  "avistamientos con sitio y hora": "sightings with a place and a time",
  "Se le ha nombrado": "Named",
  "veces, y de ahí salen": "times, and that yields",
  "avistamientos distintos: los que traían sistema y hora, sin contar dos veces una línea repetida. Son los que alimentan su rastro, sus horas y sus sistemas.":
    "distinct sightings: the ones that came with a system and a time, not counting a repeated line twice. Those are what feed his trail, his hours and his systems.",
  // --- Historial de avistamientos (la ventana que abre el KPI) ---
  "Avistamientos de": "Sightings of",
  "Cada vez que se le ha reportado con sistema y hora.":
    "Every time he was reported with a system and a time.",
  "Sin avistamientos con sistema y hora.": "No sightings with a system and a time.",
  // (`avistamientos` y `Todos los sistemas` ya existían más abajo: se reutilizan.)
  "Ver el historial con sus filtros": "See the history with its filters",
  "Centrar este sistema en el mapa": "Centre this system on the map",
  "Dónde, en este periodo": "Where, in this period",
  "solo se guardan los 1.000 más recientes: antes de esa fecha no es que no apareciera, es que no se está mirando.":
    "only the 1,000 most recent are kept: before that date it is not that he did not appear, it is that we are not looking.",
  // --- Sello de versión de la base de datos (restaurar una copia más nueva) ---
  "Copia de una versión más nueva": "Backup from a newer version",
  "Esta copia la hizo Koru": "This backup was made by Koru",
  "y trae un formato que esta versión no conoce del todo. Si la restauras, puede que no se lea entera — y reemplazará tus datos actuales. Lo recomendable es actualizar Koru primero.":
    "and it carries a format this version doesn't fully know. Restoring it may not read all of it — and it will replace your current data. The safe move is to update Koru first.",
  // --- Escalaciones (el cliente ES las llama «intensificaciones»; los jugadores, escalaciones) ---
  Escalaciones: "Escalations",
  "Caducan a las 24 h. Apúntalas y Koru te avisa antes de que se pierdan":
    "They expire in 24 h. Note them down and Koru warns you before they are lost",
  Vivas: "Live",
  "Urgen (menos de 3 h)": "Urgent (under 3 h)",
  "Ranuras ocupadas": "Slots in use",
  "Título, tal como lo pone el juego": "Title, exactly as the game writes it",
  "p. ej. Astillero naval del Cártel de los Ángeles": "e.g. Angel Cartel Naval Shipyard",
  Reconocida: "Recognised",
  "¿Cuánto le queda?": "How long is left?",
  "no lo entiendo": "can't read that",
  "Qué vas a hacer con ella": "What will you do with it",
  "La hago yo": "I'll run it",
  "La vendo": "I'll sell it",
  Apuntar: "Add",
  "Copia el «CADUCA EN» del juego tal cual —«17 h 20 m»— o escribe las horas a secas. Si la apuntas nada más sacarla, son 24 h y no tienes que tocar nada.":
    "Copy the game's «EXPIRES IN» verbatim —«17 h 20 m»— or just type the hours. If you note it the moment it drops, it's 24 h and you touch nothing.",
  "Ninguna apuntada. Cuando te salte una, apúntala aquí y Koru te avisa antes de que caduque.":
    "None noted. When one drops, add it here and Koru will warn you before it expires.",
  "Falta el sistema.": "The system is missing.",
  "sin título": "no title",
  parte: "part",
  "en venta": "for sale",
  "vendida a": "sold to",
  // (`caducada`, `Histórico`, `Hecha` y `caduca en` ya existían con el MISMO sentido: se
  //  reutilizan. `para` también existía… pero traducido «to reach» — otro sentido. Por eso
  //  aquí la clave es «vendida a»: misma palabra en castellano NO es la misma clave.)
  Paso: "Skip",
  Perdida: "Lost",
  Cobrada: "Paid",
  "Acceso dado": "Access given",
  "Acceso retirado": "Access revoked",
  "Listas de acceso ocupadas": "Access lists in use",
  hecha: "done",
  abandonada: "skipped",
  cerrada: "closed",
  // ⚠️ CLAVE SIN COMILLAS, como sus hermanas: el histórico pinta `tr(e.estado)` con el valor tal
  //    cual sale de la base. Sin esto se leería «perdida» en inglés también, y en silencio.
  perdida: "lost",
  // --- La costura con las runs (#23/#24) ---
  Voy: "Going",
  "Arranca el cronómetro y registra la run": "Starts the clock and records the run",
  "Run en curso": "Run in progress",
  "Te mataron dentro: la ventana se gastó igual":
    "You were killed inside: the window was used up all the same",
  // ⚠️ El campo de «botín (ISK)» se quitó: el botín se PEGA y lo valora Koru (corrección suya,
  //    2026-09-09). Se reutiliza el mismo modal que exploración y abismo, así que los ISK/hora de
  //    las tres secciones son comparables — con dos formas de contar no lo serían.
  "El pegado no traía precio: este es lo que te darían ahora en Jita (mejor orden de compra). Sí cuenta en el total.":
    "The paste had no price: this is what you would get for it in Jita right now (best buy order). It does count towards the total.",
  "Trazar la ruta hasta ahí: saltos, seguridad y el intel que haya por el camino":
    "Plot the route there: jumps, security and any intel along the way",
  "De quién es": "Whose it is",
  "¿Quién va, y con qué?": "Who's going, and in what?",
  "es quien la tiene": "is the one who has it",
  "conectado ahora": "online right now",
  "viene puesto con quién está dentro y qué nave lleva; corrígelo si no es eso":
    "filled in from who's logged in and what they're flying; fix it if that's not it",
  "puesto con quién está dentro y qué nave lleva ahora; corrígelo si no es eso":
    "filled in from who's logged in and what they're flying right now; fix it if that's not it",
  // ⚠️ La palabra que se usa al HABLAR, no el estado interno («cerrada»): quien mira el histórico
  //    quiere saber si esa escalación la corrió o la vendió. El dato no se toca, solo cómo se lee.
  vendida: "sold",
  "nave (opcional)": "ship (optional)",
  "— sin asignar —": "— unassigned —",
  "Botín de la escalación": "Escalation loot",
  "Guardar (muerto)": "Save (killed)",
  "Horas activas (UTC)": "Active hours (UTC)",
  "Sistemas favoritos": "Favorite systems",
  "Naves que vuela": "Ships flown",
  // --- Ficha del hostil: el cara a cara (sale de TUS killmails) ---
  // ⚠️ Las etiquetas llevan el alcance DENTRO ("que le has visto", "compartidas"): si al traducir
  // se pierde, el número pasa a decir algo que no es. No acortarlas por que quepan.
  "Naves reportadas en el intel": "Ships reported in intel",
  "Naves que le has visto usar": "Ships you've seen him fly",
  "Con quién le has visto": "Who you've seen him with",
  "Sin cara a cara: Koru todavía no conoce su ID, así que no ha podido mirar en tus killmails.":
    "No head-to-head: Koru doesn't know his ID yet, so it couldn't check your killmails.",
  "Nunca te has cruzado con él en un killmail.": "You've never crossed paths with him in a killmail.",
  "Eso no dice que sea inofensivo: dice que no os habéis visto. Lo que haga fuera de tus peleas no está aquí.":
    "That doesn't mean he's harmless: it means you haven't met. What he does outside your fights isn't here.",
  "Todo esto sale de killmails en los que estabas tú. Lo que haya hecho sin ti delante no aparece.":
    "All of this comes from killmails you were in. Anything he did without you there isn't shown.",
  "Te ha matado": "He's killed you",
  "tú a él": "you've killed him",
  "suele ir solo": "usually flies alone",
  "suele ir en banda pequeña": "usually flies in a small gang",
  "suele ir en banda": "usually flies in a gang",
  "suele ir en flota": "usually flies with a fleet",
  // MEDIANA, no media: ver el comentario en cazador.tsx. Si al traducir esto acaba diciendo
  // "average", el número pasa a significar otra cosa.
  "de mediana": "median",
  "su mayor": "his biggest",
  "Peleas compartidas": "Shared fights",
  "Daño que te ha hecho": "Damage he's done to you",
  "Último encuentro": "Last encounter",
  "Ninguna registrada en esos killmails.": "None recorded in those killmails.",
  "En esas peleas no había nadie más con nombre.": "No other named pilots in those fights.",
  "Ver su killboard": "View his killboard",
  "Buscar hostil…": "Search hostile…",
  Menciones: "Mentions",
  Reciente: "Recent",
  "Sin hostiles conocidos aún. Deja correr el intel un rato.":
    "No known hostiles yet. Let intel run for a while.",
  "Selecciona un hostil de la lista para ver su ficha.":
    "Select a hostile from the list to see their profile.",
  "Ver rastro en el mapa": "Show trail on the map",
  Avistamientos: "Sightings",
  "Último visto": "Last seen",
  "Primer visto": "First seen",
  "Sistemas distintos": "Distinct systems",
  "Aún sin datos (solo se atribuye en reportes de un único piloto).":
    "No data yet (only attributed in single-pilot reports).",
  "Ver su rastro histórico en el mapa": "Show their historical trail on the map",
  "Quitar rastro": "Clear trail",
  "Primer avistamiento": "First sighting",
  "Último avistamiento": "Last sighting",
  avistamientos: "sightings",
  "Sin avistamientos guardados todavía (se acumulan según aparezca en intel).":
    "No sightings saved yet (they accumulate as it appears in intel).",
  menciones: "mentions",
  Reporte: "Report",
  "reportó": "reported by",
  Pilotos: "Pilots",
  "Resolviendo…": "Resolving…",
  "Ningún piloto reconocido en el reporte.": "No pilot recognized in the report.",
  "Ocultar ruta": "Hide route",
  "Trazar ruta según reportes": "Trace route from reports",
  "zKillboard del tipo": "zKillboard for the type",
  Quitar: "Remove",
  "Naves citadas": "Ships mentioned",
  "Anclar aquí": "Anchor here",
  "Quitar ancla": "Remove anchor",
  Transporte: "Hauling",
  "Solo las de carga": "Cargo ships only",
  Fiteo: "Fitting",
  // OJO: «Bodega» con mayúscula es la PESTAÑA del compartimento; «bodega» minúscula, más abajo, es
  // la etiqueta de la bodega general en la lista de m³. Dos sitios, dos claves, a propósito.
  Bodega: "Hold",
  Drones: "Drones",
  "Hangar de flota": "Fleet hangar",
  "Hangar de naves": "Ship hangar",
  Cazas: "Fighters",
  Combustible: "Fuel",
  "Sin ubicación": "No location",
  "Ocultar empaquetadas": "Hide packaged",
  "Todos los sistemas": "All systems",
  "Buscar nave…": "Search ship…",
  "Ninguna nave pasa los filtros.": "No ship matches the filters.",
  "Tus naves": "Your ships",
  "Qué tienes y dónde": "What you have, and where",
  "Tus cosas repartidas por New Eden, con los m³ que costaría moverlas":
    "Your stuff scattered across New Eden, with the m³ it would take to move it",
  "Solo lo suelto en el hangar": "Only loose in the hangar",
  "Buscar objeto…": "Search item…",
  "sin volumen conocido": "with no known volume",
  "de carga": "of cargo",
  "en flota montada": "in assembled ships",
  flota: "fleet",
  "Naves y contenedores MONTADOS. No son carga: se vuelan o hay que reempaquetarlos antes de moverlos.":
    "ASSEMBLED ships and containers. Not cargo: you fly them, or you repackage them before moving.",
  "Nada que enseñar aquí.": "Nothing to show here.",
  "Ver lo que hay aquí": "See what's here",
  "ubicación desconocida": "unknown location",
  pilas: "stacks",
  montado: "assembled",
  "Montado: ocupa más que empaquetado": "Assembled: takes more room than packaged",
  "m³ desconocido": "unknown m³",
  "pilas más": "more stacks",
  "Qué naves tienes, dónde está cada una y cuánto mueve de verdad con tus skills":
    "Which ships you own, where each one is, and how much it really hauls with your skills",
  "No se ha encontrado ninguna nave en tus assets.": "No ships found in your assets.",
  naves: "ships",
  montadas: "assembled",
  empaquetadas: "packaged",
  empaquetada: "packaged",
  "la capacidad es la base del juego más tus skills; expansores y rigs todavía no cuentan":
    "capacity is the game's base plus your skills; expanders and rigs don't count yet",
  "Empaquetada: no puede llevar nada hasta que la montes":
    "Packaged: it can't carry anything until you assemble it",
  "Ver la ficha de la nave": "Open the ship sheet",
  "La mayor mueve": "The biggest hauls",
  // --- Etiquetas del menú y de los permisos que se quedaron sin traducir ---
  // Las destapó el tester de Linux: con la app en inglés, el menú mezclaba los dos idiomas.
  // (`CRAB` no está aquí a propósito: es un acrónimo y se escribe igual en los dos.)
  "Trabajos y proyectos": "Jobs and projects",
  Cazador: "Hunter",
  Misiones: "Missions",
  Fiteos: "Fittings",
  "Industria (blueprints y contratos)": "Industry (blueprints and contracts)",
  "Campañas militares (tu contribución)": "Military campaigns (your contribution)",
  "Blueprints (ME/TE reales)": "Blueprints (real ME/TE)",
  "Estructuras (assets en citadels)": "Structures (assets in citadels)",
  "Fatiga de salto": "Jump fatigue",
  "Fittings (fiteos del juego)": "Fittings (from the game)",
  "Medallas (Bitácora)": "Medals (Logbook)",
  "Lealtad / LP (misiones)": "Loyalty / LP (missions)",
  "Proyectos de corp": "Corp projects",
  "Tu PI (colonias)": "Your PI (colonies)",
  "Tus agentes": "Your agents",
  "Mis corps NPC (LP)": "My NPC corps (LP)",
  "Wormholes Thera/Turnur": "Thera/Turnur wormholes",

  "No se pudo abrir el navegador. El enlace está copiado.":
    "Couldn't open your browser. The link is copied.",
  "¿No se abre? Copiar enlace": "Not opening? Copy link",
  "Si el navegador no se ha abierto, copia el enlace y ábrelo tú":
    "If your browser didn't open, copy the link and open it yourself",
  "Abre este enlace para iniciar sesión": "Open this link to sign in",
  "Koru no ha podido abrir tu navegador. El enlace ya está copiado: pégalo en el navegador y termina ahí la sesión — Koru sigue esperando y continuará solo.":
    "Koru couldn't open your browser. The link is already copied: paste it into your browser and finish signing in there — Koru is still waiting and will carry on by itself.",
  "Copiar otra vez": "Copy again",
  libres: "free",
  faltan: "missing",
  "El SDE no publica el volumen de estos tipos": "The SDE doesn't publish a volume for these types",
  "cosas dentro": "things inside",
  "Sin nada montado ni en la bodega.": "Nothing fitted and nothing in the hold.",
  "Base del juego sin tus skills": "Game base without your skills",
  "de base": "base",
  bodega: "hold",
  "sistema desconocido": "unknown system",
  "Silenciar aquí": "Mute here",
  "Volver a avisar": "Alert again",
  "Calla la alarma de este sistema. El aviso SIGUE saliendo en el feed y en el mapa.":
    "Mutes the alarm for this system. The report STILL shows in the feed and on the map.",
  "zKill sistema": "zKill system",
  "Mis assets": "My assets",
  "Mis assets aquí": "My assets here",
  Origen: "Origin",
  "Último reporte": "Last report",
  "(clic para ver detalle)": "(click for details)",
  "ver detalle": "view details",
  "Intel a": "Intel at",
  "salto(s)": "jump(s)",
  "Elegir…": "Choose…",
  "(ningún archivo)": "(no file)",

  // --- Vistas de datos: Resumen + meses + tabla de categorías ---
  "Sin movimientos en el journal. Sincroniza la wallet de tus personajes (sección Wallet) para ver tu resumen.":
    "No journal entries. Sync your characters' wallet (Wallet section) to see your summary.",
  Mostrando: "Showing",
  "actualizando…": "updating…",
  "Balance del mes": "Month balance",
  Ingresos: "Income",
  Gastos: "Expenses",
  "Distribución de ingresos": "Income breakdown",
  "Ingresos por categoría": "Income by category",
  "Distribución de gastos": "Expense breakdown",
  "Gastos por categoría": "Expenses by category",
  nuevo: "new",
  "Sin movimientos.": "No movements.",
  "Categoría": "Category",
  Valor: "Value",
  excluido: "excluded",
  "Blueprints (excluidos)": "Blueprints (excluded)",
  "Top assets por valor estimado": "Top assets by estimated value",
  "Los blueprints NO cuentan para el patrimonio: el average_price de ESI para un BPO/BPC es su valor base, no lo que sacarías vendiéndolo.":
    "Blueprints don't count toward net worth: ESI's average_price for a BPO/BPC is its base value, not what you'd get selling it.",
  "Valor de assets estimado con el precio medio de mercado (average price de ESI), no con órdenes reales de Jita, y EXCLUYENDO blueprints (su precio base infla el total). Útil como tendencia, no como liquidación exacta. Los snapshots anteriores a esta versión aún incluyen blueprints (verás un escalón).":
    "Asset value estimated with the market average price (ESI average price), not real Jita orders, and EXCLUDING blueprints (their base price inflates the total). Useful as a trend, not an exact liquidation. Snapshots from before this version still include blueprints (you'll see a step).",
  "vs anterior": "vs previous",
  Enero: "January",
  Febrero: "February",
  Marzo: "March",
  Abril: "April",
  Mayo: "May",
  Junio: "June",
  Julio: "July",
  Agosto: "August",
  Septiembre: "September",
  Octubre: "October",
  Noviembre: "November",
  Diciembre: "December",

  // --- Patrimonio ---
  "Patrimonio total": "Total wealth",
  "Líquido (wallet)": "Liquid (wallet)",
  "Valor de assets": "Asset value",
  "Composición del patrimonio": "Wealth composition",
  "Aún no hay precios de mercado en la BD, así que los assets no están valorados. Se descargan solos en la próxima sincronización (endpoint público de ESI).":
    "No market prices in the DB yet, so assets aren't valued. They download automatically on the next sync (public ESI endpoint).",
  "Todavía no hay histórico. Cada sincronización guarda un snapshot diario de tu patrimonio; la curva de evolución aparecerá a partir del segundo día.":
    "No history yet. Each sync saves a daily snapshot of your wealth; the evolution curve appears from the second day.",
  "Primer snapshot guardado": "First snapshot saved",
  "La gráfica de evolución necesita al menos dos días de datos.":
    "The evolution chart needs at least two days of data.",
  "Valor de assets estimado con el precio medio de mercado (average price de ESI), no con órdenes reales de Jita. Útil como tendencia, no como liquidación exacta.":
    "Asset value estimated with the average market price (ESI average price), not real Jita orders. Useful as a trend, not an exact sell-off.",
  Total: "Total",
  "Líquido": "Liquid",
  "máx": "max",

  // --- Wallet ---
  "Trabajando…": "Working…",
  "Sincronizar wallet": "Sync wallet",
  "Importar CSV de wallet (corptools)": "Import wallet CSV (corptools)",
  "Importar el histórico de wallet exportado por corptools/Alliance Auth (backfill de años más allá de la ventana de ESI)":
    "Import the wallet history exported by corptools/Alliance Auth (backfill years beyond the ESI window)",
  "Importar histórico (CSV corptools)": "Import history (corptools CSV)",
  "Importación completada": "Import complete",
  "Backfillea años de wallet desde un export de corptools/Alliance Auth. No duplica al reimportar.":
    "Backfill years of wallet from a corptools/Alliance Auth export. No duplicates on re-import.",
  "movimientos nuevos": "new entries",
  "ya existían": "already existed",
  "de personajes no reconocidos": "from unrecognized characters",
  "Los no reconocidos son personajes del export que no tienes añadidos en Koru.":
    "Unrecognized ones are characters in the export that you haven't added to Koru.",
  Balance: "Balance",
  Neto: "Net",
  Movimientos: "Transactions",
  "Tendencia (ingresos/gastos por mes) · arrastra para enfocar una ventana":
    "Trend (income/expense per month) · drag to focus a window",
  "Top ingresos": "Top income",
  "Top gastos": "Top expenses",
  "Movimientos recientes": "Recent transactions",
  Fecha: "Date",
  Tipo: "Type",
  Cantidad: "Amount",

  // --- ViewToggle ---
  Tabla: "Table",
  "Gráfica": "Chart",

  // --- Rateo ---
  "Sin ingresos de rateo en el journal. Sincroniza la wallet del personaje (sección Wallet) para empezar a acumular el histórico en tu PC.":
    "No ratting income in the journal. Sync the character's wallet (Wallet section) to start building history on your PC.",
  "día": "day",
  semana: "week",
  mes: "month",
  "año": "year",
  "ISK total (bounty + ESS)": "Total ISK (bounty + ESS)",
  "Ratas eliminadas": "Rats killed",
  "ISK / hora (estim.)": "ISK / hour (est.)",
  "Día": "Day",
  Semana: "Week",
  Mes: "Month",
  "Año": "Year",
  Acumulado: "Cumulative",
  "90 días": "90 days",
  "Este año": "This year",
  Todo: "All",
  "Año…": "Year…",
  Desde: "From",
  Hasta: "To",
  "ISK acumulado": "Cumulative ISK",
  acumulado: "cumulative",
  por: "per",
  Ratas: "Rats",
  "Ratas especiales": "Special rats",
  oficiales: "officers",
  capitales: "capitals",
  faction: "faction",
  Oficial: "Officer",
  Capital: "Capital",
  Faction: "Faction",
  "Calculando ratas especiales… (puede tardar la 1ª vez)":
    "Calculating special rats… (may take a while the first time)",
  "Distribución por sistema": "Distribution by system",
  "ISK por sistema (histórico)": "ISK by system (historic)",
  "Detalle por sistema": "Detail by system",
  Sistema: "System",

  // --- Minería ---
  "Sin registro de minería. Sincroniza la minería de tus personajes (sección Industria) para ver tu histórico.":
    "No mining ledger. Sync your characters' mining (Industry section) to see your history.",
  "ISK estimado": "Estimated ISK",
  "Unidades minadas": "Units mined",
  "Tipos de mineral": "Ore types",
  "Sin identificar": "Unidentified",
  "Total cobrado (wallet)": "Total received (wallet)",
  "No ingresado (impuestos, ESS y robos)": "Never received (taxes, ESS and theft)",
  "Precio bounty de ratas": "Rat bounty value",
  "Precio bounty de ratas (ESI)": "Rat bounty value (ESI)",
  "Ratas muertas": "Rats killed",
  "ISK por rata (bruto)": "ISK per rat (gross)",
  "ISK por rata (cobrado)": "ISK per rat (received)",
  "ISK por rata": "ISK per rat",
  "ISK/rata": "ISK/rat",
  "Precio de las ratas": "Rat bounty value",
  "Te llegó": "You received",
  "Qué magnitud dibuja la gráfica": "Which magnitude the chart plots",
  "Las ratas salen del desglose de cada pago de ESI. El gamelog no las cuenta: registra daño, no muertes.":
    "Rat counts come from the breakdown of each ESI payout. The gamelog does not count them: it records damage, not kills.",
  "Bounty en wallet": "Bounty in wallet",
  "Pagos del ESS": "ESS payouts",
  "Desglosa lo cobrado en bounty y pagos del ESS, y superpone el bounty que registró tu gamelog. Tres fuentes separadas: no se fusionan ni se restan.":
    "Breaks down what you received into bounty and ESS payouts, and overlays the bounty your gamelog recorded. Three separate sources: they are neither merged nor subtracted.",
  "Copias a conservar": "Backups to keep",
  "copias": "backups",
  "calculando…": "calculating…",
  "restantes": "remaining",
  "ver menos": "show less",
  "más": "more",
  "DPS medio": "Average DPS",
  "DPS pico": "Peak DPS",
  "Tiempo en combate": "Time in combat",
  "DPS medio / mes": "Average DPS / month",
  "DPS medio (en combate)": "Average DPS (in combat)",
  "Pico (mejor segundo)": "Peak (best second)",
  "Del gamelog. El DPS medio divide el daño entre los segundos EN COMBATE (segundos con al menos un golpe tuyo), no entre el tiempo de sesión — es tu ritmo real mientras disparas. El pico es el mejor segundo del período.":
    "From the gamelog. Average DPS divides damage by seconds IN COMBAT (seconds with at least one hit of yours), not session time — your real pace while shooting. The peak is the best second of the period.",
  "Solo contra NPC: tu daño a jugadores vive en la sección PvP, en Cara a cara.":
    "NPC only: your damage against players lives in the PvP section, under Face to face.",
  "Suma PvE y PvP: separarlos exige reprocesar el histórico (pendiente del próximo lote).":
    "Adds PvE and PvP together: splitting them requires reprocessing the history (pending for the next batch).",
  "El DPS se mide sobre los segundos en los que hubo daño, no sobre el tiempo de sesión. El pico es el mayor daño concentrado en un solo segundo.":
    "DPS is measured over the seconds in which damage occurred, not over session time. The peak is the highest damage concentrated in a single second.",
  "Por mineral": "By ore",
  Bruto: "Raw",
  "Comp.": "Comp.",
  "Valor bruto": "Raw value",
  "Valor comprimido": "Compressed value",
  "Valor reprocesado 85%": "Reprocessed value 85%",
  "Cómo valorar lo minado": "How to value what you mined",
  "Sin minería en el rango.": "No mining in range.",
  "Distribución de mineral (por ISK)": "Ore breakdown (by ISK)",
  "Mineral extraído": "Ore mined",
  "Sin minería este mes.": "No mining this month.",
  Mineral: "Ore",
  Unidades: "Units",
  "Por sistema": "By system",
  "Por personaje": "By character",
  Flujo: "Flow",
  "Tendencia mensual (ISK estimado)": "Monthly trend (estimated ISK)",

  // --- PvP ---
  "Sincronizar recientes": "Sync recent",
  "Sincronizar histórico (zKill)": "Sync history (zKill)",
  "Recalcula daño, final blow y nave víctima desde la caché":
    "Recompute damage, final blow and victim ship from cache",
  "Reprocesar daño": "Reprocess damage",
  "Exportar CSV": "Export CSV",
  "página": "page",
  "No cierres la app.": "Don't close the app.",
  Cancelar: "Cancel",
  "Solo kills": "Solo kills",
  "Final blows": "Final blows",
  "Top damage": "Top damage",
  "Eficacia ISK": "ISK efficiency",
  "ISK destruido": "ISK destroyed",
  "ISK perdido": "ISK lost",
  "Tendencia (kills/losses por semana) · arrastra para enfocar una ventana":
    "Trend (kills/losses per week) · drag to focus a window",
  "Top naves": "Top ships",
  "Top sistemas": "Top systems",
  "Kills vs Losses": "Kills vs Losses",
  "ISK destruido vs perdido": "ISK destroyed vs lost",
  Destruido: "Destroyed",
  Perdido: "Lost",
  Ver: "View",
  "en Dotlan": "in Dotlan",
  "Kills más caros": "Most expensive kills",
  "Nave destruida": "Destroyed ship",
  "Abrir en zKillboard": "Open in zKillboard",
  "Daño": "Damage",
  Anterior: "Previous",
  "Sin killmails": "No killmails",
  de: "of",
  Siguiente: "Next",
  Ordenar: "Sort",

  // --- Actividad PvP ---
  "Sin killmails registrados. Sincroniza el PvP de tus personajes para ver tu actividad.":
    "No killmails recorded. Sync your characters' PvP to see your activity.",
  "Actividad diaria": "Daily activity",
  "Horas calientes (UTC EVE)": "Hot hours (EVE UTC)",

  // --- Batallas ---
  "Sin batallas detectadas. Sincroniza el histórico (y pulsa \"Reprocesar daño\") para tener los datos.":
    "No battles detected. Sync the history (and press \"Reprocess damage\") to get the data.",
  "Peleas detectadas (≥8 killmails en un sistema en menos de 1h). Click en una fila → battle report en zKillboard.":
    "Fights detected (≥8 killmails in a system within 1h). Click a row → battle report on zKillboard.",
  "Abrir battle report en zKillboard": "Open battle report on zKillboard",

  // --- Rivales ---
  "Sin datos. Sincroniza killmails y pulsa \"Reprocesar daño\".":
    "No data. Sync killmails and press \"Reprocess damage\".",
  "Basado en tus killmails (necesita el JSON completo: si está vacío, pulsa \"Reprocesar daño\" en PvP).":
    "Based on your killmails (needs the full JSON: if empty, press \"Reprocess damage\" in PvP).",
  "A quién más matas (top)": "Who you kill most (top)",
  "Quién más te mata (top)": "Who kills you most (top)",
  "A quién más matas": "Who you kill most",
  "Corps que más matas": "Corps you kill most",
  "Quién más te mata": "Who kills you most",
  "Corps que más te matan": "Corps that kill you most",

  // --- PvE: Factional + Abyssals ---
  "Este personaje no está enlistado en la Guerra de Facciones.":
    "This character is not enlisted in Faction Warfare.",
  Ayer: "Yesterday",
  "Última semana": "Last week",
  "Facción": "Faction",
  "Rango actual": "Current rank",
  "Rango máximo": "Highest rank",
  Enlistado: "Enlisted",
  "ESI no expone las runs abisales. Esto es una estimación a partir de tus compras de filamentos, ahora acumuladas en tu PC (cada sync guarda las nuevas; 1 filamento ≈ 1 run). Sincroniza la wallet con frecuencia para no perder transacciones fuera de la ventana de ESI.":
    "ESI doesn't expose abyssal runs. This is an estimate from your filament purchases, now accumulated on your PC (each sync saves new ones; 1 filament ≈ 1 run). Sync your wallet often so you don't miss transactions outside the ESI window.",
  "No se han detectado compras de filamentos en la ventana de transacciones.":
    "No filament purchases detected in the transaction window.",
  "Runs estimadas": "Estimated runs",
  "ISK en filamentos": "ISK on filaments",
  "Tipos de filamento": "Filament types",
  "Por filamento": "By filament",
  Filamento: "Filament",

  // --- Contactos / Standings ---
  Contactos: "Contacts",
  Positivos: "Positive",
  Negativos: "Negative",
  "Tus contactos": "Your contacts",
  "No tienes contactos.": "You have no contacts.",
  Contacto: "Contact",
  "En seguimiento": "Watched",
  Bloqueado: "Blocked",
  "Standings con NPC": "NPC standings list",
  "Sin standings (o falta el scope de standings; reloguea con acceso).":
    "No standings (or the standings scope is missing; log in again with access).",
  Entidad: "Entity",
  "Corporación": "Corporation",
  Alianza: "Alliance",
  Agente: "Agent",
  "Corp NPC": "NPC Corp",

  // --- Personaje (header) ---
  "Inteligencia": "Intelligence",
  Memoria: "Memory",
  "Percepción": "Perception",
  Carisma: "Charisma",
  Voluntad: "Willpower",
  Sec: "Sec",
  Nacimiento: "Born",
  "Jump clones": "Jump clones",
  "Remaps libres": "Free remaps",
  Implantes: "Implants",
  "Biografía": "Biography",

  // --- Skills ---
  "SP total": "Total SP",
  "SP sin asignar": "Unallocated SP",
  "En cola": "In queue",
  "Cola de entrenamiento": "Training queue",
  "Cola vacía.": "Empty queue.",
  Nivel: "Level",
  Termina: "Ends",
  Personajes: "Characters",
  "Entrenando ahora": "Training now",
  "— sin entrenar —": "— not training —",

  // --- Comercio ---
  "Cargando órdenes…": "Loading orders…",
  "No tienes órdenes de mercado abiertas.": "You have no open market orders.",
  "Órdenes": "Orders",
  "De compra": "Buy",
  "De venta": "Sell",
  "Valor compra": "Buy value",
  "Valor venta": "Sell value",
  Item: "Item",
  Precio: "Price",
  Emitida: "Issued",
  Compra: "Buy",
  Venta: "Sell",

  // --- Planetología ---
  "Cargando colonias…": "Loading colonies…",
  "No tienes colonias de Planetary Interaction.": "You have no Planetary Interaction colonies.",
  Colonias: "Colonies",
  "Estructuras (pins)": "Structures (pins)",
  "Tipo de planeta": "Planet type",
  Estructuras: "Structures",
  "Última actualización": "Last update",

  // --- Industria ---
  "Jobs de industria activos": "Active industry jobs",
  "Jobs de industria": "Industry jobs",
  "Jobs activos": "Active jobs",
  "Listos para recoger": "Ready to collect",
  "Próximo en terminar": "Next to finish",
  Restante: "Remaining",
  listo: "ready",
  "Sin jobs activos.": "No active jobs.",
  "Producto / Blueprint": "Product / Blueprint",
  Runs: "Runs",
  Estado: "Status",
  "Pisadas (a repricear)": "Undercut (to reprice)",
  Vendido: "Filled",
  Caduca: "Expires",
  Mejor: "Best",
  "Mejor rival": "Best rival",
  Pisada: "Undercut",
  "riv.": "comp.",
  caducada: "expired",
  d: "d",
  "Órdenes abiertas": "Open orders",
  "Rentabilidad (P&L)": "Profitability (P&L)",
  "Sin transacciones de mercado para calcular el P&L. Se van acumulando al sincronizar la wallet.":
    "No market transactions to compute P&L. They accumulate as you sync the wallet.",
  "Beneficio realizado": "Realized profit",
  "Facturación (ventas)": "Revenue (sales)",
  "Coste de lo vendido": "Cost of goods sold",
  "Impuestos y comisiones": "Taxes & fees",
  "Neto tras impuestos": "Net after taxes",
  "Beneficio realizado por item (coste medio ponderado): ingreso de ventas − coste de lo vendido. Los impuestos/comisiones son del wallet (globales, no por item).":
    "Realized profit per item (weighted-average cost): sales revenue − cost of goods sold. Taxes/fees are wallet-wide (global, not per item).",
  Comprado: "Bought",
  "Compra media": "Avg buy",
  "Venta media": "Avg sell",
  Beneficio: "Profit",
  Margen: "Margin",
  "Beneficio realizado por": "Realized profit by",
  // --- Watchlist de mercado (Comercio Nivel 3) ---
  Watchlist: "Watchlist",
  Región: "Region",
  "Buscar ítem para añadir…": "Search item to add…",
  "Cargando catálogo…": "Loading catalog…",
  "Sin coincidencias": "No matches",
  "ya vigilado": "already watched",
  "Cargando mercado…": "Loading market…",
  "Tu watchlist está vacía. Busca ítems arriba para vigilar su precio, spread y volumen.":
    "Your watchlist is empty. Search items above to watch their price, spread and volume.",
  "Vol/día": "Vol/day",
  "Vol medio": "Avg vol",
  "Quitar de la watchlist": "Remove from watchlist",
  "Precio medio": "Avg price",
  últimos: "last",
  días: "days",
  "Libro (hub)": "Order book (hub)",
  "Sin órdenes en el hub para este ítem.": "No orders at the hub for this item.",
  Compradores: "Buyers",
  Vendedores: "Sellers",
  órdenes: "orders",
  "acum.": "cum.",
  "Sin histórico para este ítem en esta región.": "No history for this item in this region.",
  "Compra/venta = mejor precio en el hub de la región. Spread = venta − compra. Margen = spread ÷ venta (antes de impuestos). Volumen del histórico de mercado de la región.":
    "Buy/sell = best price at the region hub. Spread = sell − buy. Margin = spread ÷ sell (before taxes). Volume from the region's market history.",
  "Arbitraje entre hubs": "Hub arbitrage",
  "Añadir a la watchlist": "Add to watchlist",
  "Añadido a la watchlist": "Added to watchlist",
  "Mejor ruta de compra→venta entre Jita, Amarr, Dodixie, Rens y Hek para cada ítem vigilado.":
    "Best buy→sell route across Jita, Amarr, Dodixie, Rens and Hek for each watched item.",
  "Calculando…": "Computing…",
  Recalcular: "Recompute",
  "Analizando los 5 hubs… (puede tardar)": "Scanning the 5 hubs… (may take a while)",
  "Tu watchlist está vacía. Añade ítems en la pestaña Mercado.":
    "Your watchlist is empty. Add items in the Market tab.",
  "No hay rutas rentables entre hubs para tus ítems vigilados ahora mismo.":
    "No profitable hub routes for your watched items right now.",
  "Comprar en": "Buy at",
  "Precio compra": "Buy price",
  "Vender en": "Sell at",
  "Precio venta": "Sell price",
  "Beneficio/ud": "Profit/unit",
  "Vol/día dest.": "Dest. vol/day",
  "Comprar al mejor precio de venta en el hub origen, llevar y vender al mejor precio de compra en el destino. Beneficio antes de impuestos, comisiones y transporte. El volumen del destino indica si podrás colocarlo.":
    "Buy at the best sell price in the origin hub, haul it, and sell at the best buy price in the destination. Profit before taxes, fees and transport. Destination volume tells you if you can offload it.",

  // --- Buscador de oportunidades (Comercio Nivel 4) ---
  Oportunidades: "Opportunities",
  "Buscar grupo de mercado… (p. ej. Frigates)": "Search a market group… (e.g. Frigates)",
  "ítems": "items",
  "Vol/día mín.": "Min vol/day",
  "ítems en el grupo": "items in the group",
  "Elige un grupo de mercado y escanea las mejores oportunidades del hub.":
    "Pick a market group and scan the hub's best opportunities.",
  "Escaneando…": "Scanning…",
  Escanear: "Scan",
  "Analizando liquidez y libros del hub… (puede tardar)":
    "Analyzing liquidity and hub order books… (may take a while)",
  "Sin datos. Elige un grupo y pulsa Escanear.": "No data. Pick a group and hit Scan.",
  "Ninguna oportunidad con esa liquidez mínima. Baja el volumen mínimo o prueba otro grupo.":
    "No opportunities at that minimum liquidity. Lower the minimum volume or try another group.",
  "Potencial/día": "Potential/day",
  "Escaneo en dos fases: liquidez del histórico (vol/día) y luego spread real del libro del hub para los más líquidos. Potencial/día = spread × volumen diario (bruto, antes de impuestos y comisiones). Añade con ➕ a la watchlist para ver su libro completo.":
    "Two-phase scan: history liquidity (vol/day), then the real hub order-book spread for the most liquid ones. Potential/day = spread × daily volume (gross, before taxes and fees). Add with ➕ to the watchlist to see its full order book.",

  "Minería (histórico acumulado)": "Mining (accumulated history)",
  "Sincronizar minería": "Sync mining",
  Entradas: "Entries",
  "Top minerales": "Top ores",
  "Sin datos de minería (¿falta el scope?).": "No mining data (missing scope?).",

  // --- Assets ---
  "Cargando… (puede tardar con muchos assets)": "Loading… (may take a while with many assets)",
  Stacks: "Stacks",
  "Tipos distintos": "Distinct types",
  "Unidades totales": "Total units",
  "Valor estimado": "Estimated value",
  Inventario: "Inventory",
  "Papeles (Triglavian Survey Database)": "Papers (Triglavian Survey Database)",
  "Papeles (loot redimible — estimado)": "Papers (redeemable loot — estimated)",
  "Valor ESTIMADO a precio de mercado del loot redimible (Abyssals + CRAB). La gráfica ACUMULA los papeles que vas ganando (detecta las subidas de cantidad en tus assets en cada sync y las suma, como el ISK del wallet); vender no resta. No es ISK realizado: es una estimación a mercado.":
    "ESTIMATED market value of the redeemable loot (Abyssals + CRAB). The chart ACCUMULATES the papers you earn (it detects increases in your asset quantities on each sync and adds them up, like wallet ISK); selling doesn't subtract. It's not realized ISK: it's a market estimate.",
  "Papeles acumulados (ganados) · valor estimado a mercado":
    "Accumulated papers (earned) · estimated market value",
  "La gráfica acumulada se construye con el tiempo: cada sync (y cada vez que abres esta vista) guarda una foto del inventario y suma lo nuevo. Necesita al menos dos lecturas en días distintos.":
    "The accumulated chart builds up over time: each sync (and each time you open this view) saves a snapshot of your inventory and adds what's new. It needs at least two readings on different days.",
  "Papeles en inventario": "Papers in inventory",
  "Valor estimado (mercado)": "Estimated value (market)",
  "No tienes papeles en assets (o falta el scope de assets). Es el loot redimible que vendes en el mercado.":
    "No papers in assets (or the assets scope is missing). It's the redeemable loot you sell on the market.",
  "Por ubicación": "By location",
  "Bounties y ESS": "Bounties & ESS",
  Recompensas: "Rewards",
  "Movimientos de Wallet": "Wallet movements",
  Mercado: "Market",
  Seguros: "Insurance",
  Contratos: "Contracts",
  Otros: "Other",
  Donaciones: "Donations",
  Servicios: "Services",
  Impuestos: "Taxes",
  "Dentro de": "Inside",
  cerrar: "close",
  "Buscar por item, sistema, ubicación o contenedor…":
    "Search by item, system, location or container…",
  entradas: "entries",
  "Cargando inventario…": "Loading inventory…",
  "Sin assets.": "No assets.",
  Contenedor: "Container",
  "Ver fit de": "View fit of",
  "la nave": "the ship",
  Abrir: "Open",
  contenedor: "container",
  "Afina la búsqueda para ver más.": "Refine the search to see more.",

  // --- Fiteos ---
  Importados: "Imported",
  "fits de": "fits from",
  "tu personaje": "your character",
  "No hay fits nuevos que importar.": "No new fits to import.",
  "Pega aquí un fit en formato EFT:": "Paste a fit in EFT format here:",
  "Importar fit (EFT)": "Import fit (EFT)",
  "Aún no hay personajes.": "No characters yet.",
  "Selecciona un personaje para ver sus contactos y standings.":
    "Select a character to see their contacts and standings.",
  "Selecciona un personaje para ver sus stats de Guerra de Facciones.":
    "Select a character to see their Faction Warfare stats.",
  "Selecciona un personaje para ver la estimación de Abyssals.":
    "Select a character to see the Abyssals estimate.",
  "Sin actividad.": "No activity.",
  "Ver detalle": "View detail",
  "Selecciona un personaje arriba para importar sus fits del juego":
    "Select a character above to import their in-game fits",
  "Trae tus fits guardados en EVE": "Bring your fits saved in EVE",
  "Importar fits del juego": "Import fits from game",
  "Borrar fit": "Delete fit",
  "Aún no hay fiteos. Pega un EFT (en EVE: clic derecho en el fitting → Copiar al portapapeles) y pulsa Importar.":
    "No fits yet. Paste an EFT (in EVE: right-click the fitting → Copy to clipboard) and press Import.",
  "Pasa el ratón por un módulo para ver su info.": "Hover over a module to see its info.",
  "Puedes pilotar este fit con tus skills.": "You can fly this fit with your skills.",
  "Te faltan": "You're missing",
  "Drones / Carga": "Drones / Cargo",
  "Slot alto": "High slot",
  "Slot medio": "Mid slot",
  "Slot bajo": "Low slot",
  Subsistema: "Subsystem",

  // sonidos de alerta
  "Ping cristalino": "Crystal ping",
  "Chime (dos notas)": "Chime (two notes)",
  "Alarma (urgente)": "Alarm (urgent)",
  Campana: "Bell",
  Sonar: "Sonar",
  Sirena: "Siren",
  "Personalizado (archivo)": "Custom (file)",

  "Tu nave": "Your ship",
  Ventana: "Window",
  semanas: "weeks",
  Eficacia: "Efficiency",
  "Tendencia (kills/losses por semana)": "Trend (kills/losses per week)",
  "Hace falta historial de varias semanas para ver la tendencia.":
    "You need several weeks of history to see the trend.",
  "Sin datos en el rango elegido.": "No data in the selected range.",
  "evolución semanal": "weekly evolution",
  "Con las que vuelas": "Ships you fly",
  Destruidas: "Destroyed",
  "Actividad PvP": "PvP activity",
  "semanal · combina series en la leyenda": "weekly · combine series in the legend",
  "Naves: con las que vuelas": "Ships: the ones you fly",
  "Naves: destruidas": "Ships: destroyed",
  Tendencia: "Trend",
  Naves: "Ships",
  Sistemas: "Systems",
  "Elige al menos una serie en la leyenda.": "Pick at least one series in the legend.",
  "Esta semana": "This week",
  pilotos: "pilots",
  "Datos de tu histórico local · pasa el ratón para pausar":
    "Data from your local history · hover to pause",

  // Bitácora (logros propios + retos adaptativos)
  Bitácora: "Logbook",
  Logros: "Achievements",
  "Tus logros y retos personales, generados de tu propia historia":
    "Your personal achievements and challenges, generated from your own history",
  "Logros nuevos desbloqueados": "New achievements unlocked",
  "Retos del mes": "Challenges of the month",
  "Tu mes anterior marca el listón · quedan": "Your previous month sets the bar · time left:",
  "Sin actividad el mes pasado con la que fijar retos. Juega un mes y vuelve: el listón se pone solo.":
    "No activity last month to set challenges from. Play a month and come back: the bar sets itself.",
  "¡Conseguido!": "Done!",
  objetivo: "target",
  "mes pasado": "last month",
  "Tu mes anterior": "Your previous month",
  Medallero: "Medal case",
  "medallas · generadas de tu propia historia": "medals · generated from your own history",
  Bronce: "Bronze",
  Plata: "Silver",
  Oro: "Gold",
  "Logros y retos generados por Koru desde tu histórico local — FC no expone esto por ESI: es tuyo y de nadie más.":
    "Achievements and challenges generated by Koru from your local history — FC doesn't expose this via ESI: it's yours and no one else's.",
  "Rateo del mes": "Ratting this month",
  // Retos del mes nuevos (2026-09-16). ⚠️ Estas etiquetas viajan por `tr(ui.label)`, que es una
  // clave DINÁMICA: el auditor de i18n no las ve y da verde igual. Se comprueban a mano.
  "Sitios explorados del mes": "Sites explored this month",
  "Ver esta actividad en su sección": "See this activity in its own section",
  // --- Medallas de escalaciones (dominio propio, 2026-09-19) ---
  "Rastreador": "Tracker",
  "Escalaciones completadas a tiempo": "Escalations completed in time",
  "Hasta el fondo": "All the way in",
  "La valoración DED más alta que has completado": "The highest DED rating you've completed",
  "Nunca se me pasa": "Never misses one",
  "Escalaciones propias seguidas sin dejar caducar ninguna":
    "Your own escalations in a row without letting one expire",
  "Hasta la cuarta": "To the fourth",
  "Expediciones completas: todas sus partes hechas": "Full expeditions: every part completed",
  "Corredor": "Broker",
  "Escalaciones vendidas y cobradas": "Escalations sold and paid for",
  "Rentista": "Rentier",
  "ISK cobrado vendiendo escalaciones": "ISK taken selling escalations",
  // --- La historia de un reto del mes (`retoDetalle.tsx`, 2026-09-16) ---
  "Ver tu historia mes a mes en este reto": "See your month-by-month history for this challenge",
  "Tu historia mes a mes, con la cota que tenías cada vez":
    "Your month-by-month history, with the bar you had each time",
  "Todavía no hay historia que enseñar para este reto.":
    "There's no history to show for this challenge yet.",
  "Hace falta un mes con actividad para que el siguiente tenga cota: el listón lo pone tu mes anterior.":
    "One month of activity is needed before the next one has a bar: your previous month sets it.",
  "meses cumplidos": "months met",
  "Racha": "Streak",
  "mes seguido": "month in a row",
  "meses seguidos": "months in a row",
  "Tu mejor mes": "Your best month",
  "cota": "bar",
  "ese mes no hubo reto": "no challenge that month",
  "La línea de cada mes es la cota que tenías entonces: la pone tu mes anterior, así que un buen mes te sube el listón del siguiente.":
    "Each month's line is the bar you had then: your previous month sets it, so a good month raises the bar for the next one.",
  // ★★ LAS QUE VIVEN EN CATALOGOS (anadidas 2026-09-16). Se pintan con `tr(ui.label)` o
  // `tr(TAB_HEAD[t].subtitle)`, asi que el auditor no las veia y llevaban meses saliendo EN
  // ESPANOL para quien tiene Koru en ingles. Las destapo el bloque nuevo de `audit_i18n.py`.
  "Carpeta de Chatlogs": "Chat logs folder",
  "Sonido de alerta": "Alert sound",
  "Ala y escuadra": "Wings and squads",
  "Alas y escuadras que llegó a tener una de tus flotas":
    "The most wings and squads one of your fleets ever had",
  "Cambios de nave de los DEMÁS en tus ops (el tuyo no cuenta)":
    "Ship changes by OTHERS in your ops (your own don't count)",
  "Doctrina viva": "Living doctrine",
  "El que vuelve": "The one who comes back",
  "La caravana": "The caravan",
  "La op más larga que has mandado, en horas": "The longest op you've led, in hours",
  "Maratón": "Marathon",
  "Nadie atrás": "Nobody left behind",
  "Ops donde los que seguían en flota al cerrar acabaron en tu mismo sistema":
    "Ops where everyone still in fleet at the end wound up in your system",
  "Pilotos de fuera que han repetido op contigo. Tus propios personajes no cuentan":
    "Pilots from outside who have flown more than one op with you. Your own characters don't count",
  "Semana tras semana": "Week after week",
  "Semanas seguidas con al menos una op grabada":
    "Consecutive weeks with at least one op recorded",
  "Sistemas distintos recorridos por la flota en una sola op":
    "Different systems the fleet crossed in a single op",
  "Corps NPC": "NPC corps",
  "Fichas de hostiles del intel: horas activas, sistemas, naves y rastro":
    "Hostile profiles from your intel: active hours, systems, ships and trail",
  "Freelance Jobs + Proyectos de corporación en los que participas — el sucesor de las Opportunities":
    "Freelance Jobs + corporation projects you take part in — the successor to Opportunities",
  "La historia jugada: tus hitos y tu trayectoria de corporaciones en el tiempo":
    "The story you played: your milestones and your corporation history over time",
  "Reparación remota (dada y recibida) reconstruida de tu histórico de combate local":
    "Remote repair (given and received) rebuilt from your local combat history",
  "Tu LP por corporación NPC y los agentes con los que progresas (standing)":
    "Your LP by NPC corporation and the agents you're building standing with",
  "Tus contactos y standings con NPC": "Your contacts and NPC standings",
  "Tus contratos de los últimos 30 días · courier, intercambio, subasta y préstamo":
    "Your contracts from the last 30 days · courier, exchange, auction and loan",
  "Tus fits guardados (importados por EFT)": "Your saved fits (imported from EFT)",
  "Blindaje remoto recibido": "Remote armor received",
  "Casco remoto recibido": "Remote hull received",
  "Curación de escudo (logi)": "Shield repaired (logi)",
  "Daño infligido": "Damage dealt",
  "Escudo remoto recibido": "Remote shield received",
  "Patrimonio (pico)": "Wealth (peak)",
  "Rateo (bounties+ESS)": "Ratting (bounties+ESS)",
  "Reparación de blindaje (logi)": "Armor repaired (logi)",
  "Reparación de casco (logi)": "Hull repaired (logi)",
  "Sistemas con kill": "Systems with a kill",
  "6 meses": "6 months",
  "12 meses": "12 months",
  "Botín explorando este mes": "Exploration loot this month",
  "Minería del mes": "Mining this month",
  "Kills del mes": "Kills this month",
  "ISK destruido del mes": "ISK destroyed this month",
  // --- Medallero: dominios y medallas de Exploración y Abismo ---
  Abismo: "Abyss",
  Arqueólogo: "Archaeologist",
  "Yacimientos de reliquias completados": "Relic sites completed",
  Descifrador: "Codebreaker",
  "Sitios de datos completados": "Data sites completed",
  "Nube y beneficio": "Cloud and profit",
  "Nubes de gas trabajadas": "Gas clouds worked",
  "Umbral tras umbral": "Threshold after threshold",
  "Agujeros de gusano anotados en tu histórico": "Wormholes logged in your history",
  "Sondas fuera": "Probes out",
  "Sitios de exploración completados": "Exploration sites completed",
  Cartógrafo: "Cartographer",
  "Sistemas distintos donde has explorado": "Distinct systems you've explored",
  "Fiebre del tesoro": "Treasure fever",
  "Botín total sacado explorando": "Total loot pulled from exploration",
  "El premio gordo": "The jackpot",
  "El sitio más rentable de tu histórico": "The most profitable site in your history",
  "Maratón de sondeo": "Scanning marathon",
  "Más sitios completados en un solo día": "Most sites completed in a single day",
  Buceador: "Diver",
  "Runs abisales y CRAB completadas": "Abyssal and CRAB runs completed",
  "Racha dorada": "Golden streak",
  "Tu mejor ISK/hora en una run": "Your best ISK/hour on a run",
  "Piel dura": "Thick skin",
  "Runs seguidas sin perder una nave": "Runs in a row without losing a ship",
  "Sin retorno": "No way back",
  "Dificultad más alta superada con vida (Furioso / Caótico / Cataclísmico)":
    "Highest difficulty survived (Raging / Chaotic / Cataclysmic)",
  // Bitácora: resumen fino sobre las pestañas
  "de oro": "gold",
  "medallas empezadas": "medals started",
  "la última": "the latest",
  // Franja dinámica (ticker)
  "Exploración del mes": "Exploration this month",
  "Runs del mes": "Runs this month",
  récord: "record",
  "Señor de la guerra": "Warlord",
  "Kills totales acumuladas": "Total accumulated kills",
  Destructor: "Destroyer",
  "ISK total destruido": "Total ISK destroyed",
  "Caza mayor": "Big game hunter",
  "Tu killmail más caro": "Your most expensive killmail",
  "Lobo solitario": "Lone wolf",
  "Kills en solitario": "Solo kills",
  "Golpe de gracia": "Coup de grâce",
  "Final blows asestados": "Final blows landed",
  "Nómada de guerra": "War nomad",
  "Sistemas distintos con kills": "Distinct systems with kills",
  "Sin descanso": "Relentless",
  "Semanas seguidas con actividad PvP": "Consecutive weeks with PvP activity",
  "Azote de piratas": "Scourge of pirates",
  "ISK total rateado (bounties + ESS)": "Total ISK ratted (bounties + ESS)",
  "Corazón de roca": "Heart of stone",
  "Valor total minado (estimado)": "Total mined value (estimated)",
  Magnate: "Tycoon",
  "Mejor marca de patrimonio": "Best net-worth mark",
  "Buen gestor": "Good steward",
  "Meses cerrados en positivo": "Months closed in the green",
  Impecable: "Flawless",
  "Meses con eficacia ≥90% (mín. 10 kills)": "Months with ≥90% efficiency (min. 10 kills)",
  // inmersión (tema ambiental, nave actual, downtime)
  "Ambiente (donde estás)": "Ambient (where you are)",
  "Nave actual": "Current ship",
  "Downtime en curso": "Downtime in progress",
  "Downtime diario de Tranquility (11:00 UTC)": "Tranquility daily downtime (11:00 UTC)",
  "Cuenta atrás para el downtime diario (11:00 UTC)":
    "Countdown to daily downtime (11:00 UTC)",
  // --- Red de Ansiblex (pegar → revisar → confirmar) ---
  "Red de Ansiblex de la alianza": "Alliance Ansiblex network",
  puentes: "bridges",
  sistemas: "systems",
  "Sin red importada.": "No network imported.",
  "ESI no publica los Ansiblex: no hay endpoint ni scope, y el de estructuras de corp exige rol Director, solo ve los de tu corp y ni siquiera trae el destino. Por eso la red se pega desde la tabla que publica tu alianza.":
    "ESI does not publish Ansiblexes: there is no endpoint or scope, and the corp structures one needs a Director role, only sees your own corp's, and doesn't even include the destination. That's why the network is pasted from the table your alliance publishes.",
  "Pegar red": "Paste network",
  "Actualizar red": "Update network",
  "Vaciar red": "Clear network",
  // Mejoras de soberanía de la alianza (sovUpgradesControl.tsx, capa «mejoras» del mapa, 2026-09-22).
  "Mejoras de soberanía de la alianza": "Alliance sovereignty upgrades",
  "Mejoras de soberanía": "Sovereignty upgrades",
  "Mejoras de soberanía (alianza)": "Sovereignty upgrades (alliance)",
  Mejoras: "Upgrades",
  mejoras: "upgrades",
  "mejoras guardadas": "upgrades saved",
  "sistemas sin mejora": "systems with no upgrade",
  "Sin mejoras importadas.": "No upgrades imported.",
  "Sistemas con mejoras": "Systems with upgrades",
  "Pegar mejoras": "Paste upgrades",
  "Actualizar mejoras": "Update upgrades",
  "Lista vaciada.": "List cleared.",
  Efectos: "Effects",
  "ESI no dice qué mejora tiene instalada cada sistema (detectores de amenazas, prospección de mineral, generadores de efecto…): las alianzas lo reparten en una hoja de cálculo. Pide la tuya y pégala aquí; Koru la pinta en el mapa y en la ficha de cada sistema.":
    "ESI doesn't say which upgrade each system has installed (threat detection arrays, ore prospecting, effect generators…): alliances share it in a spreadsheet. Ask for yours and paste it here; Koru draws it on the map and in each system's card.",
  "Pega aquí la lista de tu alianza: una línea por sistema con sus mejoras tal cual las escribe el juego, separadas por coma. Vale el volcado en texto («J-XXXX <- Major Threat Detection Array 2, Zydrine Prospecting Array 3») y también las filas copiadas de una hoja de cálculo, con o sin cabecera, región o constelación.":
    "Paste your alliance's list here: one line per system with its upgrades exactly as the game names them, comma-separated. The plain-text dump works («J-XXXX <- Major Threat Detection Array 2, Zydrine Prospecting Array 3») and so do rows copied from a spreadsheet, with or without header, region or constellation.",
  "Mejoras que no están en el catálogo del juego (¿errata, o un SDE más viejo que la mejora?)":
    "Upgrades not in the game's catalogue (a typo, or an SDE older than the upgrade?)",
  "Al confirmar se sustituye la lista anterior por completo: la hoja es la foto entera y las mejoras se cambian y se retiran.":
    "Confirming replaces the previous list entirely: the sheet is the whole picture, and upgrades get swapped and removed.",
  "Mejoras de soberanía que declaró tu alianza (se pegan en Ajustes → Mapa): rojo = detector de amenazas mayores (ratting fuerte; halo = nivel 3) · naranja = amenazas menores · ámbar = prospección de mineral · violeta = generador de efecto · gris = otras. El tooltip lista todas.":
    "Sovereignty upgrades your alliance declared (pasted in Settings → Map): red = major threat detection (serious ratting; halo = level 3) · orange = minor threats · amber = ore prospecting · violet = effect generator · grey = other. The tooltip lists them all.",
  "Red vaciada.": "Network cleared.",
  "Selecciona la tabla de jump bridges en el wiki de tu alianza, cópiala y pégala aquí tal cual. Da igual que traiga el título, la cabecera o columnas de más.":
    "Select the jump bridge table on your alliance wiki, copy it and paste it here as-is. It doesn't matter if it brings the title, the header row or extra columns.",
  Analizar: "Analyse",
  "filas leídas": "rows read",
  "líneas ignoradas": "ignored lines",
  "Ver líneas ignoradas": "Show ignored lines",
  "Sistemas que no existen en el SDE (¿errata al copiar?)":
    "Systems not found in the SDE (copy typo?)",
  "puentes declarados en un solo sentido (¿pegado a medias?)":
    "bridges declared in one direction only (half-pasted?)",
  "puentes cuya distancia declarada no cuadra con la del SDE. Revísalos antes de guardar.":
    "bridges whose declared distance doesn't match the SDE. Check them before saving.",
  "Sistema A": "System A",
  "Sistema B": "System B",
  Dueños: "Owners",
  "distancia declarada por la fuente": "distance declared by the source",
  "Confirmar e importar": "Confirm and import",
  "puentes guardados": "bridges saved",
  "Al confirmar se sustituye la red anterior por completo: el wiki es la foto entera y los puentes se caen y se mueven.":
    "Confirming replaces the previous network entirely: the wiki is the full picture and bridges go down and move.",
  "Rutar por Ansiblex": "Route through Ansiblex",
  "Rutar por wormholes": "Route through wormholes",
  Ansiblex: "Ansiblex",
  Wormholes: "Wormholes",
  "Usar los Ansiblex de tu alianza al calcular la ruta":
    "Use your alliance's Ansiblexes when plotting the route",
  "Usar los wormholes de Thera/Turnur (eve-scout) al calcular la ruta":
    "Use Thera/Turnur wormholes (eve-scout) when plotting the route",
  Paradas: "Stops",
  "Cómo rutar": "Routing options",
  "La ruta": "The route",
  Evitar: "Avoid",
  "Vetado ✓": "Avoided ✓",
  "Los sistemas vetados se saltan al calcular cualquier ruta.":
    "Blocked systems are skipped when plotting any route.",
  Subir: "Move up",
  Bajar: "Move down",
  "Vaciar lista": "Clear list",
  "Detalle de navegación": "Navigation detail",
  Desplegar: "Expand",
  Aviso: "Report",
  Regiones: "Regions",
  "Ver los sistemas de New Eden": "Show New Eden's systems",
  "Colapsar el mapa en regiones y agregar la capa activa por región":
    "Collapse the map into regions and aggregate the active layer per region",
  // --- Enlaces capa → sección desde el panel de contexto del mapa ---
  "Abrir tu minería": "Open your mining",
  "Abrir tus assets": "Open your assets",
  "Abrir tu PvP": "Open your PvP",
  "Abrir Cazador": "Open Hunter",
  "Abrir Planetología": "Open Planetary",
  "Abrir Misiones": "Open Missions",
  "Abrir Lealtad": "Open Loyalty",
  "Abrir Contactos": "Open Contacts",
  // --- Leyendas de escala del mapa ---
  "Kills (1 h)": "Kills (1 h)",
  "Saltos (1 h)": "Jumps (1 h)",
  "Minado (90 días)": "Mined (90 days)",
  "Salud de tus colonias": "Your colonies' health",
  "Sano (>24 h)": "Healthy (>24 h)",
  "Menos de 24 h": "Under 24 h",
  "Menos de 6 h": "Under 6 h",
  Parado: "Stopped",
  "Sin extractor": "No extractor",
  "Conexiones de wormhole": "Wormhole connections",
  Establecida: "Established",
  Movilizando: "Mobilizing",
  "Retirándose": "Withdrawing",
  Siguiendo: "Following",
  "Dejar de seguir": "Stop following",
  // Minimapa del intel (salió en la 0.56.0 sin traducir: la puerta de i18n no se pasó en esa
  // release y 17 cadenas llegaron en español a los clientes en inglés).
  "Mostrar el minimapa sobre el juego": "Show the minimap over the game",
  "Minimapa sobre el juego": "Minimap over the game",
  "Una ventanita cuadrada que dibuja por dónde viene lo que canta el intel: tu sistema, los que están calientes y el camino entre ellos. Se arrastra a donde quieras.":
    "A small square window that draws where the intel calls are coming from: your system, the hot ones, and the route between them. Drag it wherever you like.",
  "Tamaño del minimapa": "Minimap size",
  "Cuanto más grande, más se separan los sistemas y mejor se leen los nombres.":
    "The bigger it is, the further apart the systems sit and the easier their names are to read.",
  "Pequeño": "Small",
  "Mediano": "Medium",
  "Grande": "Large",
  "Enorme": "Huge",
  "Región del minimapa": "Minimap region",
  "El minimapa dibuja una región entera con un margen alrededor, y ese marco no se mueve nunca. Lo que caiga fuera se marca con una flecha en el borde. En las regiones más densas conviene un tamaño Grande.":
    "The minimap draws a whole region with a margin around it, and that frame never moves. Anything that falls outside is marked with an arrow on the edge. In the densest regions a Large size works better.",
  "Automática (la de tu ancla)": "Automatic (your anchor’s)",
  "Dibujar el mapa de fondo": "Draw the background map",
  "Los sistemas de alrededor y sus puertas, muy tenues, para reconocer tu zona. Usa la rueda del ratón sobre el minimapa para acercar: cuanto más cerca, menos sistemas y mejor se lee. No se puede alejar más allá de donde caben todos los avisos, y lo que se sale al acercar se marca en el borde.":
    "The surrounding systems and their gates, very faint, so you can recognise your area. Use the mouse wheel over the minimap to zoom in: the closer you get, the fewer systems and the better it reads. You cannot zoom out past the point where every alert fits, and whatever leaves the view as you zoom in is marked on the edge.",
  "El minimapa está colocado a mano": "The minimap has been placed by hand",
  "Si lo has perdido de vista —por ejemplo al desconectar una pantalla—, esto lo devuelve al centro.":
    "If you have lost sight of it — after unplugging a monitor, for instance — this brings it back to the centre.",
  "Volver al centro": "Back to centre",

  "Dejar de seguir al piloto": "Stop following the pilot",
  "Seguir al piloto: la cámara irá detrás cuando cambie de sistema":
    "Follow the pilot: the camera will track them when they change system",
  "Dejar de seguir a todos": "Stop following everyone",
  "Poner este sistema como destino de la ruta": "Set this system as the route destination",
  Habituales: "Regulars",
  "Ver muertes registradas en zKillboard": "See kills recorded on zKillboard",
  "sistemas evitados": "systems avoided",
  "Añadir sistema a evitar…": "Add a system to avoid…",
  "Evitar este sistema y recalcular": "Avoid this system and re-plot",
  "Haz click en sistemas del mapa para poner origen y destino.":
    "Click systems on the map to set origin and destination.",
  "Los sistemas vetados se saltan al calcular. Se recuerdan entre sesiones. Un destino nunca se evita a sí mismo.":
    "Blocked systems are skipped when plotting. They persist across sessions. A destination never avoids itself.",
  "No hay ruta posible con los filtros actuales (¿demasiados sistemas evitados?).":
    "No route possible with the current filters (too many avoided systems?).",
  "Se llega por wormhole": "Reached via wormhole",
  "La ruta usa wormholes: EVE no los rutea, «Enviar a EVE» pondrá solo el destino final.":
    "The route uses wormholes: EVE can't route them, 'Send to EVE' will set only the final destination.",
  "cargando…": "loading…",
  "Abrir eve-scout (mapa de conexiones Thera/Turnur en vivo)":
    "Open eve-scout (live Thera/Turnur connections map)",
  "Se llega por Ansiblex": "Reached via Ansiblex",
  Interceptar: "Intercept",
  "Interceptando ✓": "Intercepting ✓",
  "apuntado a mano": "manually aimed",
  "Enviar destino a EVE": "Send destination to EVE",
  "Enviar ruta a EVE": "Send route to EVE",
  "Destino en EVE": "Destination set in EVE",
  "Ruta en EVE": "Route set in EVE",
  paradas: "stops",
  "Pone el destino en el piloto automático de EVE (el juego calcula la ruta con tus preferencias).":
    "Sets the destination in EVE's autopilot (the game plots the route with your own preferences).",
  "Pone la ruta en el piloto automático de EVE (el juego la calcula con tus preferencias, Ansiblex incluidos si los tienes activados).":
    "Sets the route in EVE's autopilot (the game plots it with your own preferences, Ansiblex included if you have them enabled).",
  "Falta el permiso: vuelve a iniciar sesión con «Ubicación» para conceder «poner destino en EVE».":
    "Missing permission: log in again with 'Location' to grant 'set destination in EVE'.",
  "Traza y mantiene la ruta desde tu cazador hasta el último sistema donde lo vieron. Se re-traza si se mueve.":
    "Plots and keeps the route from your hunter to the last system it was seen in. Re-plots if it moves.",
  "Selecciona el personaje cazador: su sistema es el punto de partida de la ruta.":
    "Select the hunter character: their system is the route's starting point.",
  "Selecciona el personaje cazador para trazar desde su ubicación.":
    "Select the hunter character to plot from their location.",
  "llegas en": "you arrive in",
  "Saltos que tardas TÚ en llegar usando tus Ansiblex. La alarma sigue contando solo puertas: el hostil no puede cruzar tus puentes.":
    "Jumps it takes YOU to get there using your Ansiblexes. The alarm still counts gates only: the hostile cannot cross your bridges.",
  // --- Rastreador de firmas del escáner de sondas (v0.31, en curso) ---
  "Firmas del escáner de sondas": "Probe scanner signatures",
  "El escáner es una ventana del cliente, no un dato de ESI. Selecciona las firmas en el escáner (Ctrl+A), copia (Ctrl+C) y pega aquí. El sistema lo pones tú: el pegado no lo trae.":
    "The scanner is a client window, not ESI data. Select the signatures in the scanner (Ctrl+A), copy (Ctrl+C) and paste here. You set the system: the paste doesn't carry it.",
  "(ninguno)": "(none)",
  "buscar sistema…": "find system…",
  Elegir: "Pick",
  "No encuentro el sistema": "Can't find the system",
  firmas: "signatures",
  "Sin firmas guardadas en este sistema.": "No signatures saved in this system.",
  "Pegar escaneo": "Paste scan",
  "Borrar firmas": "Delete signatures",
  "Pega aquí el escaneo. Da igual que traiga la cabecera o el «0 filtrado(s)».":
    "Paste the scan here. It's fine if it brings the header or the '0 filtered'.",
  wormholes: "wormholes",
  ID: "ID",
  "Señal": "Signal",
  Distancia: "Distance",
  Confirmar: "Confirm",
  "Se vuelca el escaneo de este sistema conservando tus notas. Pegar solo anomalías no borra las firmas sondeadas (ni al revés).":
    "This system's scan is written keeping your notes. Pasting only anomalies won't delete the probed signatures (or vice versa).",
  Nota: "Note",
  "destino…": "destination…",
  "nota…": "note…",
  "firmas guardadas": "signatures saved",
  "Firmas del sistema borradas.": "System signatures deleted.",
  // --- Exploración: enlace a wiki (nombre de sitio traducido ES→EN) ---
  "Buscar en la wiki de EVE University": "Search the EVE University wiki",
  "Selecciona en el escáner (Ctrl+A, Ctrl+C) y pega aquí; el sistema lo pones tú.":
    "Select in the scanner (Ctrl+A, Ctrl+C) and paste here; you set the system.",
  // --- Exploración: cierre en lote + modal de botín ---
  Eliminar: "Delete",
  firma: "signature",
  "¿Descartar": "Discard",
  "Descartar firmas": "Discard signatures",
  "firma descartada": "signature discarded",
  "firmas descartadas": "signatures discarded",
  "No van al histórico (no las hiciste tú).": "They don't go to history (you didn't run them).",
  sitio: "site",
  sitios: "sites",
  Hechas: "Done",
  reparto: "split",
  items: "items",
  "Cant.": "Qty",
  seleccionada: "selected",
  seleccionadas: "selected",
  "Quitar selección": "Clear selection",
  "Repartir botín": "Split loot",
  "Botín repartido entre": "Loot split among",
  "Seleccionar para repartir botín": "Select to split loot",
  "Reparte el total a partes iguales entre las seleccionadas (sustituye su botín)":
    "Splits the total equally among the selected entries (replaces their loot)",
  "Seleccionar para marcar hecha": "Select to mark done",
  "Lote de": "Batch of",
  "Botín de": "Loot of",
  "Marcar hechas": "Mark done",
  "ISK a mano": "ISK by hand",
  "con precio de EVE": "with EVE price",
  "sin reconocer": "unrecognized",
  "No reconocido; no cuenta al total": "Not recognized; not counted in the total",
  "p.ej. 45m": "e.g. 45m",
  "p.ej. 250m": "e.g. 250m",
  "nota del botín (opcional)": "loot note (optional)",
  "Pega aquí el loot…": "Paste the loot here…",
  "Pega el loot del carguero o de la estación (Ctrl+A, Ctrl+C en el inventario). Si tienes la columna «Precio estimado» activa, se suma sola. También puedes teclear el ISK a mano abajo.":
    "Paste the loot from your cargo or station (Ctrl+A, Ctrl+C in the inventory). If you have the “Estimated Price” column on, it adds up on its own. You can also type the ISK by hand below.",
  // --- Exploración: pestañas Pendientes / Histórico y "marcar hecha" ---
  Entrar: "Enter",
  "En curso": "In progress",
  "Marcar que has entrado en el sitio": "Mark that you've entered the site",
  "En curso desde": "In progress since",
  "clic para cancelar la entrada": "click to cancel the entry",
  "tiempo dentro": "time inside",
  "tiempo dentro del sitio": "time inside the site",
  "ISK/hora (cronometrado)": "ISK/hour (timed)",
  "Ver este sistema": "View this system",
  "Cerrar este sistema (borra sus firmas vivas)": "Close this system (deletes its live signatures)",
  "Cerrar sistema": "Close system",
  "¿Cerrar": "Close",
  "Se borran sus firmas vivas (el histórico no se toca).":
    "Its live signatures will be deleted (history is untouched).",
  Pendientes: "Pending",
  Histórico: "History",
  Hecha: "Done",
  Botín: "Loot",
  Guardar: "Save",
  Deshacer: "Undo",
  "Con un solo periodo todavía no hay tendencia que dibujar: la gráfica aparece en cuanto haya dos. Prueba «Día» si ya tienes escalaciones de varias fechas.":
    "With a single period there's no trend to draw yet: the chart appears as soon as there are two. Try «Day» if you already have escalations on different dates.",
  // Cuatro cadenas que se quedaron sin inglés y nadie vio, porque `tr()` cae al español sin dar
  // error. Las encontró `scripts/audit_i18n.py` la primera vez que se ejecutó (2026-09-16).
  // «Prob.» es abreviatura de PROBABILIDAD (la de éxito de una invención), no de «probe».
  "Abrir el sistema en Dotlan": "Open the system in Dotlan",
  "Abrir el sistema en zKillboard": "Open the system in zKillboard",
  "Prob.": "Chance",
  "BPC (runs · ME/TE)": "BPC (runs · ME/TE)",
  // --- Escalaciones, modalidad VENTA: la entrada que faltaba (`escalacion_venta` estaba escrito y
  //     registrado, y no lo llamaba ninguna pantalla — auditoría de comandos huérfanos, 2026-09-16)
  "¿A quién?": "To whom?",
  "Anotar a quién se la vendes, por cuánto y en qué ranura de acceso":
    "Record who you're selling it to, for how much, and in which access slot",
  "la ranura es lo que luego te avisa de a quién sacar del safe cuando caduque":
    "the slot is what later tells you who to remove from the safe when it expires",
  "comprador (nombre ingame)": "buyer (in-game name)",
  "precio (p.ej. 250m)": "price (e.g. 250m)",
  "ranura de acceso (p.ej. Seller & buyer 1)": "access slot (e.g. Seller & buyer 1)",
  "Borrar esta escalación": "Delete this escalation",
  "Se borra la escalación y su run, con el botín que tuviera anotado.":
    "This deletes the escalation and its run, along with any loot recorded.",
  "Se borra la escalación.": "This deletes the escalation.",
  // --- La ficha de run compartida con abismos y CRAB (`fichaRun.tsx`, 2026-09-16) ---
  "Ver la ficha de esta run": "See this run's card",
  "Borrar esta run": "Delete this run",
  "Se borra la run con el botín que tuviera anotado.":
    "This deletes the run, along with any loot recorded.",
  "Se guardará también el botín pegado": "The pasted loot will be saved too",
  // --- La ficha de un sitio del histórico de exploración (`explorationLog.tsx`, 2026-09-16) ---
  "Ver qué cayó en este sitio": "See what dropped at this site",
  // --- «Cargando…» durante un downtime es un cartel que miente (2026-09-16) ---
  "Tus naves salen de EVE en vivo, y ahora mismo Tranquility está caído. Volverá solo cuando el servidor vuelva.":
    "Your ships come from EVE live, and Tranquility is down right now. This will come back on its own when the server does.",
  "El inventario sale de EVE en vivo, y ahora mismo Tranquility está caído. Volverá solo cuando el servidor vuelva.":
    "Your inventory comes from EVE live, and Tranquility is down right now. This will come back on its own when the server does.",
  "El botín": "The loot",
  "Firma": "Signature",
  "Ver en la wiki": "See on the wiki",
  "De este sitio solo se guardó el total: el botín objeto a objeto empezó a guardarse después. Y el botín repartido en lote tampoco lo tiene, a propósito.":
    "Only the total was saved for this site: item-by-item loot started being saved later. And loot split across a batch doesn't have it either, on purpose.",
  // --- El botín objeto a objeto de una run (ver `run_loot` en schema.sql y `runLoot.ts`) ---
  "copia de plano": "blueprint copy",
  "La run se cerró, pero no se pudo guardar el detalle del botín":
    "The run was closed, but the loot breakdown could not be saved",
  "Se guardó el total, pero no el detalle del botín":
    "The total was saved, but not the loot breakdown",
  "De esta run solo se guardó el total: el botín objeto a objeto empezó a guardarse después.":
    "Only the total was saved for this run: item-by-item loot started being saved later.",
  "La escalación se cerró, pero no se pudo guardar el detalle del botín":
    "The escalation was closed, but the loot breakdown could not be saved",
  // --- Escalaciones: ventana de detalle de una archivada (ver `escalacionDetalle.tsx`) ---
  "Ver cómo fue": "See how it went",
  "Cómo fue": "How it went",
  "Quién fue": "Who went",
  "La venta": "The sale",
  Cronología: "Timeline",
  Escalación: "Escalation",
  "Valoración DED": "DED rating",
  Cadena: "Chain",
  Modalidad: "Mode",
  propia: "your own",
  suya: "theirs",
  "Coste de entrada": "Entry cost",
  "Nota del botín": "Loot note",
  Comprador: "Buyer",
  "Lista de acceso": "Access list",
  Apuntada: "Noted",
  Caducaba: "Expired at",
  Cerrada: "Closed",
  "No se registró ninguna run: de esta escalación solo queda lo apuntado arriba.":
    "No run was recorded: all that's left of this escalation is what's noted above.",
  // --- Escalaciones: la gráfica de ISK generado por días (ver `escalacionesIsk.ts`) ---
  "ISK generado": "ISK generated",
  "Botín (las que corriste)": "Loot (the ones you ran)",
  "Ventas (las que vendiste)": "Sales (the ones you sold)",
  "Naves perdidas": "Ships lost",
  Ventas: "Sales",
  "Cada día cuenta cuando entró el ISK: el botín el día que cerraste la run, la venta el día que cobraste. Las naves perdidas van aparte y no se restan del botín, para que se vea de qué fue la diferencia.":
    "Each day counts when the ISK came in: loot on the day you closed the run, a sale on the day you got paid. Ships lost are kept separate and not subtracted from loot, so you can see what made the difference.",
  // Runs abisales cronometradas (PvE → Abyssals).
  "Runs cronometradas": "Timed runs",
  "Versión de Koru": "Koru version",
  "Nave (opcional)": "Ship (optional)",
  "Nave de la run": "Run ship",
  "Por nave": "By ship",
  // Runs multicuenta (multibox) en abisales y CRAB
  // («Pilotos» ya existe más arriba: se reutiliza, no se duplica — TS1117.)
  "Por piloto": "By pilot",
  "Las que más usas": "The ones you fly most",
  "la tienes": "you own it",
  runs: "runs",
  bajas: "losses",
  "Runs con bajas": "Runs with losses",
  "¿Quién corre esta run?": "Who's running this?",
  "pilotos: el botín se repartirá a partes iguales":
    "pilots: loot will be split equally",
  "pulsa para añadir; con uno solo se guarda como siempre":
    "click to add; with just one it saves as always",
  Entrada: "Entry",
  "Estimado a precio de mercado y congelado al iniciar. Editable después.":
    "Estimated at market price and frozen when you start. Editable afterwards.",
  "Filamento(s) o baliza. Lo paga quien lanza; en blanco en las runs de antes de que Koru lo guardara.":
    "Filament(s) or beacon. Paid by whoever launches; blank on runs from before Koru recorded it.",
  "lanza la run": "launches the run",
  "participa. Pulsa para que sea quien lanza": "takes part. Click to make him the launcher",
  "lanzó la run": "launched the run",
  "verde = lanza la run · azul = participa · pulsa uno azul para ascenderlo":
    "green = launches the run · blue = takes part · click a blue one to promote it",
  "Una run abortada no tiene botín que corregir. Si te equivocaste al cerrarla, bórrala y vuelve a registrarla.":
    "A bailed run has no loot to fix. If you closed it by mistake, delete it and log it again.",
  "Salió vivo": "Survived",
  Murió: "Died",
  Abortó: "Bailed",
  "Su nave (ISK)": "His ship (ISK)",
  "La nave perdida se apunta a quien la perdió; el botín se reparte a partes iguales.":
    "A lost ship goes against whoever lost it; loot is split equally.",
  "Sus muertes entre las runs en que participó. Distinto de «runs con bajas», que mide el riesgo de la actividad.":
    "His deaths across the runs he joined. Different from “runs with losses”, which measures the activity's risk.",
  "Su parte del botín (a partes iguales) menos las naves que perdió él.":
    "His share of the loot (split equally) minus the ships he lost.",
  "Su P&L entre la duración REAL de las runs: el tiempo no se reparte, los 20 minutos los vivisteis todos.":
    "His P&L over the REAL run duration: time isn't split — all of you lived those 20 minutes.",
  "Botín a partes iguales; la nave perdida es de quien la perdió. Por eso un piloto puede salir en rojo aunque el conjunto gane: ahí es donde toca mirar el fiteo.":
    "Loot split equally; a lost ship belongs to whoever lost it. That's why one pilot can show red while the group profits — that's where to look at the fit.",
  "Mejor día": "Best day",
  // Rastreador: catálogo de tipos de WH
  "código (K162…) o nombre…": "code (K162…) or name…",
  salida: "exit",
  "K162 es la boca de SALIDA: sus propiedades dependen del agujero de origen.":
    "K162 is the EXIT side: its properties depend on the origin hole.",
  "Del catálogo del SDE": "From the SDE catalogue",
  "clase de destino": "target class",
  vida: "life",
  "masa total": "total mass",
  "por salto": "per jump",
  // F1d — build-vs-buy y lista de la compra del BOM
  Comprar: "Buy",
  tipos: "types",
  fabricar: "build",
  comprar: "buy",
  "Qué comprar (las hojas del árbol, descontado tu stock)":
    "What to buy (the tree's leaves, minus your stock)",
  "Qué transportar": "What to haul",
  "tipo(s) sin precio de mercado (el ISK se queda corto)":
    "type(s) without market price (the ISK falls short)",
  "sin volumen (el m³ se queda corto)": "without volume (the m³ falls short)",
  "Lo que te falta, a precio de mercado (prices_map local)":
    "What you're missing, at market price (local prices_map)",
  "Fabricar la unidad": "Build one unit",
  // F2 — invención
  "tiene laboratorio (invención / copia / investigación)":
    "has a laboratory (invention / copying / research)",
  "¿Tiene laboratorio Standup (invención, copia, investigación ME/TE)?":
    "Does it have a Standup laboratory (invention, copying, ME/TE research)?",
  // F2c — modo Copiar y cadena hacia atrás de la invención
  Copiar: "Copy",
  "runs por copia": "runs per copy",
  "máximo por copia según el plano": "max per copy, from the blueprint",
  "runs con licencia": "licensed runs",
  "Candidato: materiales de 1 run del plano a adjusted, × las runs con licencia. El tiempo SÍ escala así (verificado); el coste con varias runs está sin contrastar — compáralo con el tooltip del juego.":
    "Candidate: materials for 1 run of the blueprint at adjusted price, × the licensed runs. Time does scale this way (verified); cost with several runs is unconfirmed — compare it with the game's tooltip.",
  "Sin índice de copia: elige una instalación con laboratorio para calcular la tasa.":
    "No copying index: pick a facility with a laboratory to work out the fee.",
  "sobre el CTB": "on the CTB",
  "La instalación elegida no tiene laboratorio declarado (marca 🔬 «Lab» en su ficha).":
    "The chosen facility has no laboratory declared (tick 🔬 “Lab” on its card).",
  "Copiar es un «trabajo de ciencia»: comparte fórmula con la invención (capa CTB del 2 %) y compite por las mismas ranuras que copiar, investigar e inventar. Un BPO T1 no pide materiales; un BPO T2 sí (hojas de datos y BDI), y eso todavía no se cuenta aquí.":
    "Copying is a “science job”: it shares the invention formula (the 2% CTB layer) and competes for the same slots as copying, research and invention. A T1 BPO needs no materials; a T2 BPO does (datasheets and R.Db's), and that isn't counted here yet.",
  Para: "For",
  unidades: "units",
  "BPC T2": "T2 BPCs",
  intentos: "attempts",
  "runs de BPC T1 a copiar": "T1 BPC runs to copy",
  "Con la mejor fila": "With the best row",
  "por run": "per run",
  // Impuesto por actividad en la ficha (las 8 claves del juego)
  "Impuesto por actividad": "Tax per activity",
  Fabricación: "Manufacturing",
  Copia: "Copying",
  "Investigación ME": "ME research",
  "Investigación TE": "TE research",
  "Reacciones compuestas": "Composite reactions",
  "Reacciones bioquímicas": "Biochemical reactions",
  "Reacciones híbridas": "Hybrid reactions",
  general: "general",
  "Opcional. Lo que dejes en blanco usa el impuesto general de arriba (sale de fondo en el hueco). Rellena solo las actividades que tu estructura cobre distinto — las refinerías cobran las tres reacciones por separado.":
    "Optional. Anything left blank uses the general tax above (shown greyed in the box). Only fill the activities your structure charges differently — refineries bill the three reaction types separately.",
  // F-REACCIONES — panel «Reaccionar»
  Reaccionar: "React",
  "Lista de la compra": "Shopping list",
  "Volumen a transportar": "Volume to haul",
  "runs de su reacción": "runs of its own reaction",
  "plegar: volver a comprarlo": "collapse: buy it instead",
  "desplegar: reaccionarlo tú": "expand: react it yourself",
  "Ya lo tienes en otro sitio": "You already have it elsewhere",
  ubicaciones: "locations",
  "mismo sistema": "same system",
  "sin ubicar": "location unknown",
  "Saltos por puertas desde el sistema de la instalación. Las estructuras sin resolver salen como «sin ubicar»: preferimos decirlo a inventar una distancia.":
    "Gate jumps from the facility's system. Structures we couldn't resolve show as “location unknown”: we'd rather say so than make a distance up.",
  "La instalación elegida no tiene reactor declarado (marca «Reactor» en su ficha).":
    "The chosen facility has no reactor declared (tick “Reactor” on its card).",
  "Reaccionar en highsec no se puede: lo dice el propio módulo en el SDE.":
    "Reactions can't run in highsec: the module itself says so in the SDE.",
  "Sin índice de reacción: elige una instalación con reactor para calcular la tasa.":
    "No reaction index: pick a facility with a reactor to work out the fee.",
  "reaccionar no tiene bonificación de coste: ninguna estructura ni rig la dan (SDE)":
    "reactions get no cost bonus: no structure and no rig provides one (SDE)",
  "Tasa del job": "Job fee",
  bruto: "gross",
  centro: "facility",
  "sin skills": "no skills",
  "skill Reactions −4%/nivel": "Reactions skill −4%/level",
  "rigs y estructura": "rigs and structure",
  "Bonificaciones de reacción": "Reaction bonuses",
  materiales: "materials",
  "Las reacciones no llevan ME/TE: los materiales solo bajan con los rigs de la refinería. Y no existe bonificación de coste — ni de estructura ni de rig —, así que la tasa es índice + impuestos y nada más.":
    "Reactions have no ME/TE: materials only drop with the refinery's rigs. And there is no cost bonus at all — neither structure nor rig — so the fee is index + taxes and nothing else.",
  // F-REACCIONES — servicio de reactor en la ficha
  Reactor: "Reactor",
  "tiene reactor (reacciones)": "has a reactor (reactions)",
  "¿Tiene reactor Standup? Solo cabe en refinerías (Athanor / Tatara).":
    "Does it have a Standup reactor? It only fits refineries (Athanor / Tatara).",
  "el reactor solo cabe en refinerías (Athanor / Tatara): lo dice su propio módulo en el SDE":
    "the reactor only fits refineries (Athanor / Tatara): its own module says so in the SDE",
  "Este tipo no admite reactor: solo encaja en refinerías (Athanor / Tatara), y lo dice su propio módulo en el SDE.":
    "This type takes no reactor: it only fits refineries (Athanor / Tatara), and its own module says so in the SDE.",
  Invención: "Invention",
  "Sin decryptor": "No decryptor",
  base: "base",
  "Skills (nivel activo; toca para simular)": "Skills (active level; tweak to simulate)",
  Intento: "Attempt",
  Laboratorio: "Laboratory",
  Fabricar: "Build",
  Inventar: "Invent",
  "Datacores: ya están EN la instalación": "Datacores: already AT the facility",
  "Datacores: los tienes": "Datacores: you have them",
  "Datacores que faltan": "Missing datacores",
  "Tus inventores (clic = usar sus niveles)": "Your inventors (click = use their levels)",
  "Tus fabricantes (velocidad del job)": "Your builders (job speed)",
  "Tus reaccionadores (velocidad del job)": "Your reactors (job speed)",
  "Avisos de PI": "PI alerts",
  // Campañas militares (fase 1 pública)
  Campañas: "Campaigns",
  Campaña: "Campaign",
  "Las campañas militares de Nueva Eden: progreso en vivo, objetivos y recompensas":
    "New Eden's military campaigns: live progress, objectives and rewards",
  "Cargando campañas…": "Loading campaigns…",
  "Cargando objetivos…": "Loading objectives…",
  "Ahora mismo no hay campañas visibles en ESI.": "No campaigns visible on ESI right now.",
  "definición pendiente del próximo SDE": "definition pending the next SDE",
  Activa: "Active",
  Fallida: "Failed",
  Expirada: "Expired",
  // Vigía de campañas (vigiaCampanas.ts): aviso nativo al cambiar de estado o aparecer una nueva.
  activa: "active",
  completada: "completed",
  fallida: "failed",
  expirada: "expired",
  "Campaña militar nueva": "New military campaign",
  "Campaña militar completada": "Military campaign completed",
  "Campaña militar": "Military campaign",
  "mírala en Bitácora → Campañas": "see it in Log → Campaigns",
  "una campaña sin definición en el SDE todavía": "a campaign not yet defined in the SDE",
  "Koru avisa con una notificación del sistema cuando una campaña se completa o aparece una nueva, aunque no estés en esta pestaña (mientras Koru esté en marcha).":
    "Koru sends a system notification when a campaign completes or a new one appears, even if you're not on this tab (while Koru is running).",
  // («Objetivo» ya existía como "Target" en ~188 — usamos el plural para la cabecera, TS1117)
  Objetivos: "Objectives",
  Método: "Method",
  Progreso: "Progress",
  Participan: "Committed",
  Recompensa: "Reward",
  "Comprometidos ahora (tooltip: total apuntados · contribuyentes)":
    "Committed right now (tooltip: total signed up · contributors)",
  "Recompensas por intervalo de progreso": "Rewards per progress interval",
  "Total apuntados": "Total signed up",
  contribuyentes: "contributors",
  "Solo milicianos de esta facción": "Militia members of this faction only",
  "Solo milicia": "Militia only",
  Minar: "Mine ore",
  "Matar NPC": "Kill NPCs",
  "Misiones de agente": "Agent missions",
  Hackear: "Hack",
  "Complejos de FW": "FW complexes",
  "Matar capsuleers": "Kill capsuleers",
  "Hacer daño": "Deal damage",
  "Reparación remota": "Remote repair",
  "Datos en vivo de ESI (rutas públicas, sin permisos) + definiciones del SDE. La participación enseña los comprometidos AHORA; el tooltip trae el total histórico y los que han contribuido.":
    "Live data from ESI (public routes, no permissions) + SDE definitions. Participation shows those committed NOW; the tooltip has the historical total and actual contributors.",
  // Fase 2 — columna «Tú». («Tú» ya existe como "You" en ~752: se reutiliza, no se duplica.)
  "Tus personajes apuntados y lo que llevan aportado":
    "Your characters signed up and how much they've contributed",
  "apuntado ahora": "signed up now",
  "ya no apuntado": "no longer signed up",
  aportado: "contributed",
  "La columna «Tú» sale de tus personajes que han concedido el permiso de campañas: retrato encendido = apuntado ahora mismo, apagado = ya no lo está pero su aportación cuenta. Pasa el ratón para ver cuánto lleva cada uno.":
    "The “You” column comes from your characters that granted the campaigns permission: lit portrait = signed up right now, dimmed = no longer signed up but their contribution still counts. Hover to see how much each one has done.",
  "¿Quieres ver TU aportación en cada objetivo? Vuelve a iniciar sesión eligiendo «Campañas militares» en el diálogo de permisos. Es un permiso solo de lectura y no hace falta concederlo en todos los personajes: los que no lo tengan seguirán funcionando igual.":
    "Want to see YOUR contribution to each objective? Sign in again choosing “Military campaigns” in the permissions dialog. It's a read-only permission and you don't need to grant it on every character: the ones without it keep working the same.",
  "Le falta": "Missing",
  "Sin resultados… pero tienes": "No results… but you have",
  "en el buscador — bórralo para ver la pestaña completa.":
    "in the search box — clear it to see the full tab.",
  "la instalación elegida no tiene laboratorio declarado (marca 🔬 «Lab» en su ficha)":
    "the chosen facility has no laboratory declared (tick 🔬 “Lab” on its card)",
  "elige arriba una instalación con laboratorio — sin ella falta la tasa del job":
    "pick a facility with a laboratory above — without it the job fee is missing",
  "Tasa del job por intento": "Job fee per attempt",
  declarados: "declared",
  estructura: "structure",
  impuestos: "taxes",
  "tipo de estructura no resuelto": "structure type not resolved",
  "VEO de invención": "Invention EIV",
  tasa: "fee",
  intento: "attempt",
  // («tiempo» ya existía en la línea ~328 — no duplicar, TS1117)
  "VEO de invención (candidato: materiales del T2 a adjusted — compáralo con el tooltip del juego)":
    "Invention EIV (candidate: T2 materials at adjusted — compare it with the in-game tooltip)",
  "Coste = datacores + decryptor + tasa del job (fórmula verificada al ISK contra un job real; el VEO es candidato — compáralo arriba). Sin el coste de la copia del T1.":
    "Cost = datacores + decryptor + job fee (formula verified to the ISK against a real job; the EIV is a candidate — compare it above). Without the T1 copy cost.",
  "Coste = datacores + decryptor, SIN la tasa del job (elige laboratorio). Sin el coste de la copia del T1.":
    "Cost = datacores + decryptor, WITHOUT the job fee (pick a laboratory). Without the T1 copy cost.",
  "La probabilidad es la fórmula estándar — compárala con la que enseña tu ventana de industria.":
    "The probability is the standard formula — compare it with what your industry window shows.",
  "Por ÉXITO": "Per SUCCESS",
  "Por run": "Per run",
  mejor: "best",
  "El coste por run del BPC más barato con estos precios y skills":
    "The cheapest cost per BPC run with these prices and skills",
  "Falta el precio de algún datacore: los costes se quedan cortos.":
    "A datacore price is missing: costs fall short.",
  "Coste = datacores + decryptor. SIN la tasa del job de invención (pendiente de calibrar contra un job real) y sin el coste de la copia del T1. La probabilidad es la fórmula estándar — compárala con la que enseña tu ventana de industria.":
    "Cost = datacores + decryptor. WITHOUT the invention job fee (pending calibration against a real job) and without the T1 copy cost. The probability is the standard formula — compare it with what your industry window shows.",
  // F1d+ — stock EN la instalación elegida
  "En instalación": "At facility",
  "Qué comprar (descontado lo que ya hay EN la instalación)":
    "What to buy (minus what's already AT the facility)",
  "Lo que ya está DENTRO de la estructura de tu ficha (contenedores y naves incluidos)":
    "What's already INSIDE your facility's structure (containers and ships included)",
  "Todos tus assets, estén donde estén": "All your assets, wherever they are",
  "«En instalación» cuenta SOLO lo que ya está dentro de la estructura de tu ficha (subiendo por contenedores y naves): lo que falte ahí es exactamente lo que hay que comprar o transportar.":
    "“At facility” counts ONLY what's already inside your facility's structure (climbing through containers and ships): whatever is missing there is exactly what you need to buy or haul.",
  "Tu ficha es manual (sin estructura de ESI), así que no sabemos qué hay dentro: se usa el total de tus assets.":
    "Your facility card is manual (no ESI structure), so we can't know what's inside: your total assets are used.",
  Comprarla: "Buy it",
  "Fabricar = sus materiales (un nivel, a mercado) + la tasa de su job con TU instalación. No optimiza el árbol entero: es la comparación de ESTE nodo.":
    "Build = its materials (one level, at market) + its job fee with YOUR facility. It doesn't optimize the whole tree: it's THIS node's comparison.",
  "Estimado: falta algún precio o el plano (ME 0).":
    "Estimated: a price is missing or you lack the blueprint (ME 0).",
  "El veredicto 🔧/🛒 compara comprar cada unidad a mercado con fabricarla (sus materiales a un nivel + la tasa del job); lo que despliegas se fabrica y las hojas van a la lista de la compra.":
    "The 🔧/🛒 verdict compares buying each unit at market vs building it (its materials one level down + the job fee); what you expand gets built and the leaves go to the shopping list.",
  "El día en que más ISK cobraste en ese sistema": "The day you earned the most ISK in that system",
  "Iniciar run": "Start run",
  "Botín de la run": "Run loot",
  "Usar botín": "Use loot",
  Completada: "Completed",
  Muerto: "Died",
  Abortada: "Aborted",
  "Confirmar abortar": "Confirm abort",
  "Pegar loot": "Paste loot",
  "Nave perdida": "Ship lost",
  "Guardar run": "Save run",
  quedan: "left",
  pasado: "over",
  "P&L neto (ISK)": "Net P&L (ISK)",
  "ISK/hora neto": "Net ISK/hour",
  "tasa de muerte": "death rate",
  Duración: "Duration",
  Resultado: "Outcome",
  "Estimación por filamentos comprados": "Estimate from purchased filaments",
  "al histórico": "to history",
  "Marcar como hecha y registrar el botín": "Mark as done and record the loot",
  "ISK (p.ej. 45m)": "ISK (e.g. 45m)",
  "qué cayó (opcional)": "what dropped (optional)",
  "sitios hechos": "sites done",
  "botín total (ISK)": "total loot (ISK)",
  "Aún no has marcado ninguna firma como hecha. En «Pendientes», pulsa «✓ Hecha» en una firma que hayas corrido para registrarla aquí con su botín.":
    "You haven't marked any signature as done yet. In “Pending”, press “✓ Done” on a signature you've run to record it here with its loot.",
  "Deshacer: quita del histórico y devuelve a Pendientes":
    "Undo: removes from history and returns it to Pending",
  "Devuelto a Pendientes (si la firma sigue viva).":
    "Returned to Pending (if the signature is still live).",
  // TAB_HEAD de las dos pestañas de Exploración
  "Exploración — Pendientes": "Exploration — Pending",
  "Exploración — Histórico": "Exploration — History",
  "Tus firmas VIVAS del escáner por sistema: combate, minado, exploración y wormholes. Pega el escaneo, anota los agujeros y marca «hecha» lo que corras":
    "Your LIVE scanner signatures by system: combat, mining, exploration and wormholes. Paste the scan, note the holes and mark “done” what you run",
  "Lo que YA exploraste: sitios completados con su botín y fecha. Permanente (no caduca en el downtime) y con estadísticas de tu exploración":
    "What you've ALREADY explored: completed sites with their loot and date. Permanent (doesn't expire at downtime) and with exploration stats",
  Wormhole: "Wormhole",
  Reliquias: "Relic",
  Datos: "Data",
  Gas: "Gas",
  Menas: "Ore",
  // --- Capa de firmas en el mapa ---
  "Firmas escaneadas (tuyas)": "Scanned signatures (yours)",
  Firmas: "Signatures",
  "con destino": "with destination",
  "sin identificar": "unidentified",
  "WH con destino": "WH with destination",
  "WH sin destino": "WH without destination",
  Identificadas: "Identified",
  "Sistemas con firmas": "Systems with signatures",
  "con destino anotado": "with a set destination",
  "Tus firmas del escáner de sondas, por sistema (violeta = wormhole con destino anotado · cian = wormhole sin destino · ámbar = firmas sin identificar · gris = todo identificado). Se pegan y guardan en Ajustes → Firmas.":
    "Your probe-scanner signatures, by system (violet = wormhole with a set destination · cyan = wormhole without destination · amber = unidentified signatures · grey = all identified). Paste and save them in Settings → Signatures.",
  Copias: "Backups",
  Medallas: "Medals",
  "Exploración": "Exploration",
  Minado: "Mining",
  "Cambiar categoría": "Change category",
  "nombre…": "name…",
  "Buscar este sitio en la wiki de EVE University": "Search this site on the EVE University wiki",
  "Selecciona las firmas en el escáner de sondas del juego (Ctrl+A), cópialas y pégalas aquí. El sistema lo pones tú: el pegado no lo trae. Anota el destino de un wormhole y se convierte en atajo de ruta en el mapa.":
    "Select the signatures in the game's probe scanner (Ctrl+A), copy them and paste them here. You set the system: the paste doesn't carry it. Annotate a wormhole's destination and it becomes a route shortcut on the map.",
  "Mis WH": "My WHs",
  "Usar TUS wormholes escaneados con destino anotado al calcular la ruta":
    "Use YOUR scanned wormholes with a set destination when plotting the route",
  "La ruta usa wormholes tuyos: EVE tampoco los rutea, tendrás que dar el salto a mano.":
    "The route uses your wormholes: EVE won't route those either, you'll have to make the jump yourself.",

  // --- Intel: pilotos que cuentan para la proximidad (map.tsx) ---
  "Pilotos que cuentan para la proximidad": "Pilots that count for proximity",
  "Cuenta para los saltos. Pulsa para apagarlo.": "Counts towards jumps. Click to turn it off.",
  "Apagado: no cuenta para los saltos ni sale en los avisos.":
    "Off: doesn't count towards jumps and won't show in alerts.",
  "Desconectado: no cuenta aunque esté encendido (ESI devuelve su última posición conocida).":
    "Offline: doesn't count even if enabled (ESI still reports their last known position).",
  fuera: "away",
  "ver todos": "show all",
  "solo conectados": "online only",
  // Esta ya faltaba de antes; se añade de paso.
  "Abrir ficha del hostil en Cazador": "Open the hostile's card in Hunter",

  // --- Capa RECORRIDO: por dónde has pasado de verdad (map.tsx) ---
  "Tu recorrido": "Your route",
  Recorrido: "Route",
  "1 h": "1 h",
  "6 h": "6 h",
  "24 h": "24 h",
  "7 d": "7 d",
  "Salto visto": "Jump seen",
  "Tramo no visto": "Leg not seen",
  "Sin cobertura": "No coverage",
  "Pasó por sistemas que Koru no llegó a ver.":
    "Passed through systems Koru never saw.",
  "Sin cobertura: Koru estaba cerrado o el piloto desconectado.":
    "No coverage: Koru was closed or the pilot was offline.",
  "Visto aquí": "Seen here",
  "De paso": "Passing through",

  // --- Ajustes → Intel: la config que se pone una vez (overlaySettings.tsx, IntelSettings) ---
  // --- Ajustes → Intel: el archivo de líneas y el selector de canales (2026-09-08) ---
  // ⚠️ Nueve de estas ya se usaban SIN traducir desde antes («Activado», «Probar», «vigilados»…):
  // en inglés salían en castellano. Se añaden aquí de paso, que es el mismo fallo.
  "Continuar": "Continue",
  "Empezar de cero": "Start over",
  "Quedó una pasada a medias, pero la hizo otra versión de Koru: se empieza de cero para no mezclar dos lectores distintos.":
    "A pass was left unfinished, but a different version of Koru made it: it starts over so two different readers don't get mixed.",
  "Rehacer los avistamientos": "Rebuild sightings",
  "Rehaciendo…": "Rebuilding…",
  "Vuelve a leer todo lo guardado con el lector de hoy.": "Re-reads everything stored with today's reader.",
  "Se van a borrar los avistamientos y a rehacer desde las líneas guardadas. No se pierde nada: las líneas se conservan. Tarda un rato y conviene no cerrar Koru mientras.":
    "Sightings will be deleted and rebuilt from the stored lines. Nothing is lost: the lines are kept. It takes a while, and it's best not to close Koru meanwhile.",
  "líneas releídas": "lines re-read",
  "Borrados": "Deleted",
  "ahora": "now",
  // «avistamientos» ya estaba (linea ~2538): NO se repite. Es la misma trampa de siempre.
  "No se pudo rehacer": "Could not rebuild",
  "Aprender nombres en minúscula": "Learn lowercase names",
  // La duda de lectura en la ficha del piloto (ver `dudaDeLectura` en intel.ts). Plantilla con
  // marcadores, no fragmentos sueltos: en inglés el orden y los artículos cambian.
  "Koru ha leído este nombre entero. También podría ser «CORTO» y COSA «COLA».":
    "Koru read this as one whole name. It could also be «CORTO» plus COSA «COLA».",
  "el sistema": "the system",
  "la palabra": "the word",
  "Leyendo…": "Reading…",
  "Preguntando…": "Asking…",
  // Respaldo del botón cuando se vuelve a Ajustes con la pasada ya en marcha: la FASE vivía en el
  // componente y se pierde al desmontar, pero el porcentaje del módulo sigue ahí.
  "Aprendiendo…": "Learning…",
  // ⚠️ Se quitó el «Hazlo antes de rehacer» del final: el orden ya no hay que recordarlo, lo lleva
  //    la pantalla (ver `veredictosNuevos` en overlaySettings.tsx).
  "Mucha gente escribe los nombres en minúscula y Koru los tiraba. Esto recorre lo guardado y pregunta UNA vez por cada uno; la respuesta se queda para siempre.":
    "Plenty of people type names in lowercase and Koru used to drop them. This walks through what's stored and asks ONCE about each; the answer is kept forever.",
  "veredictos nuevos. Para que entren en tus avistamientos hay que releer lo guardado; tarda un rato.":
    "new verdicts. To bring them into your sightings, what's stored has to be read again; it takes a while.",
  "Nada nuevo que aprender: no hace falta rehacer los avistamientos.":
    "Nothing new to learn: no need to rebuild the sightings.",
  // ⚠️ «comprobados», no «preguntados»: la mayoría de las veces no se pregunta a ESI nada, porque
  //    `resolve_intel_entities` mira primero la caché local. Ver el porqué en overlaySettings.tsx.
  "Nombres comprobados": "Names checked",
  "veredictos nuevos": "new verdicts",
  "son personas": "are people",
  "No se pudo aprender": "Could not learn",
  "Archivo del intel": "Intel archive",
  "Koru guarda cada línea tal como se escribió. Sirve para rehacer los avistamientos cuando se mejora el lector, y para que tu histórico sobreviva a una limpieza de la carpeta de EVE.":
    "Koru keeps every line exactly as it was written. It's what lets sightings be rebuilt when the reader improves, and what makes your history survive a cleanup of EVE's folder.",
  "Importar lo ya cantado": "Import what's already been called",
  "Importando…": "Importing…",
  "contando…": "counting…",
  "todavía no hay nada guardado": "nothing stored yet",
  "líneas leídas": "lines read",
  "nuevas": "new",
  "desde": "since",
  "No se pudo importar": "Could not import",
  "Marca antes los canales que quieres archivar.": "Tick the channels you want archived first.",
  "Ninguno todavía.": "None yet.",
  "Dejar de vigilar": "Stop watching",
  "Añadir canal…": "Add channel…",
  "Ningún canal con ese nombre.": "No channel by that name.",
  "Lectura de los chats de intel": "Reading the intel chats",
  "Carpeta de logs de EVE": "EVE log folder",
  "Donde el juego escribe los chats. Sin esto el intel no puede leer nada.":
    "Where the game writes the chat logs. Without this, intel has nothing to read.",
  "Canales que se vigilan": "Channels being watched",
  vigilados: "watched",
  "Cuánto vive un avistamiento": "How long a sighting lasts",
  "Recencia: qué se considera «pasando ahora». Rastro: cuánto queda pintado en el mapa.":
    "Recency: what counts as happening now. Trail: how long it stays drawn on the map.",
  "Sonido al detectar algo cerca": "Sound when something is detected nearby",
  "Suena solo cuando el aviso entra en tu umbral de saltos.":
    "Only sounds when the report falls inside your jump threshold.",
  Activado: "On",
  "Carpeta, canales y sonido…": "Folder, channels and sound…",
  "Falta decirle a Koru dónde guarda EVE los chats.":
    "Koru still needs to know where EVE keeps the chat logs.",
  "Elige al menos un canal para empezar.": "Pick at least one channel to get started.",
  "Configurar el intel": "Set up intel",

  // --- Overlay de avisos sobre el juego (overlay.tsx / overlaySettings.tsx) ---
  Avisos: "Alerts",
  "Avisos sobre el juego": "Alerts over the game",
  "Mostrar los avisos flotando sobre el juego": "Float alerts over the game",
  "Una ventanita sin bordes en la esquina que elijas. Al pulsarla, Koru se pone delante y abre el mapa en ese sistema.":
    "A small borderless window in the corner you pick. Click it and Koru comes to the front with the map on that system.",
  "Dónde aparece": "Where it shows up",
  "Elige un hueco que no te tape nada del juego.": "Pick a spot that doesn't cover anything you need.",
  "Monitor principal": "Primary monitor",
  principal: "primary",
  "Arriba izquierda": "Top left",
  "Arriba centro": "Top centre",
  "Arriba derecha": "Top right",
  "Abajo izquierda": "Bottom left",
  "Abajo centro": "Bottom centre",
  "Abajo derecha": "Bottom right",
  "Ver un aviso de prueba": "Show a test alert",
  "Lanza uno de mentira para colocarlo sin esperar a que salte de verdad.":
    "Fires a fake one so you can position it without waiting for a real alert.",
  "Qué avisos salen aquí": "Which alerts show up here",
  "Intel de proximidad": "Proximity intel",
  "De momento el único. El criterio: solo sale aquí lo que te haría actuar en los próximos segundos — lo demás (planetología, logros, trabajos) vive en la app, que son cosas de cuando atracas.":
    "The only one for now. The rule: this space is for things you'd act on within seconds — everything else (planetology, achievements, industry jobs) lives in the app, because those are things you deal with docked.",
  "Si juegas en pantalla completa exclusiva no se verá: EVE tapa cualquier ventana. Cambia a ventana o ventana sin bordes.":
    "It won't show in exclusive fullscreen: EVE covers every window. Switch to windowed or borderless.",
  "La ventana del aviso no existe. Es un problema de configuración, no de pintado.":
    "The alert window doesn't exist. That's a config problem, not a rendering one.",
  "La ventana existe pero está FUERA de la pantalla": "The window exists but is OFF-SCREEN",
  "La ventana existe y está colocada, pero oculta.": "The window exists and is placed, but hidden.",
  "La ventana está visible y en pantalla": "The window is visible and on-screen",
  "Si aun así no la ves, el problema es el pintado (transparencia).":
    "If you still can't see it, the problem is rendering (transparency).",
  escala: "scale",
  monitores: "monitors",
  "esperando avisos": "waiting for alerts",
  "hostil sin identificar": "unidentified hostile",
  "Ver este aviso": "Show this alert",
  Descartar: "Dismiss",
  segundos: "seconds",
  "Cuánto dura en pantalla": "How long it stays on screen",
  "El aviso enseña siempre cuánto tiempo hace que se cantó, así que no engaña por mucho que dure.":
    "The alert always shows how long ago it was called, so it can't mislead you no matter how long it stays.",
  "Hasta que lo cierre o lo pulse": "Until I close it or click it",
  "Abrir Koru en el mapa": "Open Koru on the map",
  "EN TU SISTEMA": "IN YOUR SYSTEM",
  salto: "jump",

  // --- Franja de estado de la Bitácora (.bit-hero) ---
  "De oro": "Gold",
  Empezadas: "Started",
  "Último oro": "Latest gold",
  "Logros EVE": "EVE achievements",
  "del medallero": "of the medal set",
  "del juego": "in-game",
  "sin empezar": "not started",
  "bronce 1 · plata 3 · oro 8": "bronze 1 · silver 3 · gold 8",
  "Medallas llevadas hasta el nivel máximo": "Medals taken all the way to the top tier",
  "Medallas con al menos el bronce conseguido": "Medals with at least bronze earned",
  "Cada segmento es una medalla, teñida por su nivel. Pulsa uno para ver su evolución":
    "Each segment is one medal, tinted by its level. Click one to see how it grew.",

  // --- Ficha de medalla (medalDetail.tsx) ---
  meses: "months",
  "En el mes": "That month",
  "en el mes": "that month",
  "Ese mes": "That month",
  "ese mes": "that month",
  "Total acumulado": "Running total",
  "total acumulado": "running total",
  Récord: "Record",
  "Récord vigente": "Record so far",
  "récord entonces": "record then",
  "mejor marca": "best mark",
  "Lo que sumaste ese mes": "What you added that month",
  "Valor de cada mes": "Each month's value",
  "Cuándo cruzaste cada nivel": "When you crossed each tier",
  "Ver mes a mes": "See month by month",
  "Pasa el ratón por la gráfica para ver cada mes.": "Hover the chart to read each month.",
  "Todavía no hay evolución que enseñar para esta medalla.": "There's no history to show for this medal yet.",
  "Aparecerá en cuanto Koru tenga al menos un mes de histórico de esta actividad.":
    "It'll show up once Koru has at least one month of history for this activity.",
  "Tu mejor mes fue": "Your best month was",
  Llevas: "You're on",
  "meses seguidos sumando": "months in a row adding to this",
  "Este mes todavía no has sumado nada aquí.": "You haven't added anything here this month.",
  "Al ritmo de los últimos 3 meses llegas a": "At the last 3 months' pace you reach",
  sobre: "around",
  para: "to reach",

  // --- Repesca del 2026-08-10. Salieron de auditar la app CON LA INTERFAZ EN INGLÉS delante:
  //     unas estaban escritas a pelo sin `tr()` y otras tenían `tr()` pero sin clave aquí, que es
  //     el fallo silencioso feo — el código parece correcto y el texto sale en castellano igual. ---
  "Copiar el detalle": "Copy the details",
  Reintentar: "Retry",
  "Recargar Koru": "Reload Koru",
  "Por categoría": "By category",
  "sin bono de material": "no material bonus",
  // Textos del aviso de prueba del overlay. Vivían dentro del Rust, que no tiene i18n.
  "Aviso de prueba: así se verá el intel sobre el juego.":
    "Test alert: this is how intel will look over the game.",
  "Alt de prueba": "Test alt",
  "Piloto de prueba": "Test pilot",
  // El motor humano (N1): notas ancladas. "Guardar" y "Borrar" ya existían más arriba.
  "Tus notas aquí": "Your notes here",
  "Añadir nota": "Add note",
  "Lo que quieras recordar de este sitio…": "Whatever you want to remember about this place…",
  "Marcar como hecha": "Mark as done",
  "Sin notas": "No notes",
  // A quién le toca la nota (no quién la escribió).
  "¿A quién le toca?": "Whose job is it?",
  Cualquiera: "Anyone",
  Notas: "Notes",
  // N2, el disparador. "Nota", "Hechas" y "Cerrar" ya existían más arriba.
  "Avisarme al llegar aquí": "Remind me when I arrive here",
  "Ver en el mapa": "View on the map",
  // N2b: «avisarme cuando llegue X aquí» (para lo que llega SIN ti: couriers, deliveries).
  "Avisarme cuando llegue algo aquí": "Remind me when something arrives here",
  "Avisar cuando llegue": "Alert when it arrives",
  "¿Qué esperas que llegue?": "What are you waiting for?",
  "Quitar el aviso": "Remove the alert",
  "Ya está aquí": "It's here",
  // Editar la nota y anclarla a un piloto («esto se lo dejé a Reclutador»).
  "Pulsa para editar": "Click to edit",
  "Nombre exacto del piloto": "Pilot's exact name",
  "No existe ese piloto": "No such pilot",
  // Temas visuales: «Nebulosa» pasó a EDENCOM y «Abismo» a Triglaviano (los dos con escudo real).
  Triglaviano: "Triglavian",
  Piratas: "Pirates",
  "Koru (según dónde estés)": "Koru (based on where you are)",
  Tema: "Theme",
  // Ficha de instalación: módulos de servicio declarados (SDE 3464040).
  "Módulos instalados": "Installed modules",
  "+ añadir módulo…": "+ add module…",
  "las casillas de abajo se rellenan solas con lo que dan estos módulos":
    "the boxes below fill themselves from what these modules provide",
  "opcional: si los declaras, los servicios de abajo se marcan solos. Solo se ofrecen los que caben en este tipo de estructura, según el propio módulo en el SDE.":
    "optional: declare them and the services below tick themselves. Only the ones that fit this structure type are offered, according to the module itself in the SDE.",
  "un reactor no cabe en este tipo de estructura":
    "a reactor doesn't fit in this structure type",
  // Industria: por qué no hay índice de coste. Antes decía «elige una estructura» aunque hubiera
  // una elegida; la causa real es que su ficha no tiene marcada la actividad.
  "Esta instalación no tiene marcada la fabricación en su ficha":
    "This installation doesn't have manufacturing enabled in its sheet",
  "Márcala en Ajustes → Instalaciones si de verdad fabrica ahí.":
    "Enable it in Settings → Installations if it really manufactures there.",
  solo: "only",
  laboratorio: "laboratory",
  reactor: "reactor",
  // N3: el reloj del abismo sobre el juego. "Abismo" ya existía más arriba.
  "¡FUERA DEL ABISMO!": "GET OUT OF THE ABYSS!",
  // "Piloto", "Quitar" y "Cancelar" ya existían más arriba.
  "una vez": "once",
  "cada visita": "every visit",
  "Una vez avisa y archiva la nota; siempre la deja abierta":
    "Once reminds you and files the note away; every visit keeps it open",

  // --- CATEGORÍAS DE ASSETS ---
  // Salían en CASTELLANO con la app en inglés: `tr()` cae al original cuando no hay clave, y estas
  // siete nunca la tuvieron. Ya pasaba antes, pero desde que la cuenta vive en la pestaña son la
  // forma principal de moverse por la sección. «Starbase» e «Items» no llevan entrada a propósito:
  // se escriben igual en los dos idiomas y el propio fallback ya devuelve lo correcto.
  Módulos: "Modules",
  Cargas: "Charges",
  Materiales: "Materials",
  "Ore / Asteroides": "Ore / Asteroids",
  Desplegables: "Deployables",
  Subsistemas: "Subsystems",

  // --- Top de assets por familia ---
  "Los blueprints se quedan fuera: un BPC no se puede vender en el mercado —solo por contrato—, y el average_price de un BPO es su valor base, no lo que sacarías por él. Su total sigue arriba, en su propio dato.":
    "Blueprints are left out: a BPC can't be sold on the market —only by contract— and a BPO's average_price is its base value, not what you'd actually get for it. Their total is still above, in its own figure.",
  "Nada de esta familia.": "Nothing in this family.",

  // --- EL PRIMER MINUTO: lo que ve quien abre Koru sin ningún personaje ---
  Empezar: "Get started",
  "Primeros pasos": "First steps",
  "Ver la guía de inicio": "Open the getting-started guide",
  "Qué necesita Koru para funcionar y qué sabe hacer ya sin cuenta. Se puede abrir siempre, no solo la primera vez.":
    "What Koru needs in order to work, and what it can already do without an account. You can open it any time, not just on the first run.",
  "Cerrar la guía": "Close the guide",
  // Mantener Koru en marcha: un interruptor, dos comportamientos, y el texto dice los dos.
  "Mantener Koru en marcha": "Keep Koru running",
  "No se ha podido cambiar. El sistema respondió esto:":
    "It couldn't be changed. This is what the system said:",
  "Mantener Koru en marcha: activado": "Keep Koru running: on",
  "Mantener Koru en marcha: desactivado": "Keep Koru running: off",
  "Koru arranca con el sistema, directo a la bandeja y sin abrir ventana. El botón de cerrar lo esconde ahí en vez de salir: para salir del todo, botón derecho en el icono de la bandeja → Salir.":
    "Koru starts with your system, straight to the tray and without opening a window. The close button tucks it back there instead of quitting: to quit for good, right-click the tray icon → Quit.",
  "Koru solo ve lo que pasa mientras está abierto: el intel, tu posición y los cambios de tus hangares dejan hueco cuando lo cierras, y ese hueco no se recupera. Activándolo arranca con el sistema y se queda en la bandeja, sin molestar.":
    "Koru only sees what happens while it's open: intel, your position and changes in your hangars leave a gap when you close it, and that gap can't be recovered. Turn this on and it starts with your system and sits in the tray, out of the way.",
  // Pistas de sección: una por sección, pegada a lo que señala.
  "No volver a mostrar esta pista": "Don't show this hint again",
  "Pistas en las secciones: activadas": "Section hints: on",
  "Pistas en las secciones: apagadas": "Section hints: off",
  "Una sola pista por sección, señalando lo que más cuesta encontrar. Al volver a activarlas reaparecen también las que hayas ido callando.":
    "One hint per section, pointing at whatever is hardest to find. Turning them back on also brings back the ones you've dismissed.",
  "Declara aquí cómo es cada estructura. ESI no da los bonuses reales de una instalación, así que sin esto los costes no cuadran — y no hay forma de que sepas por qué.":
    "Declare here what each structure is like. ESI doesn't give an installation's real bonuses, so without this your costs won't add up — and you'd have no way of knowing why.",
  "El fit de una nave se abre desde el icono de la columna «Contenedor», no pinchando la nave.":
    "A ship's fit opens from the icon in the “Container” column, not by clicking the ship.",
  "Una nota puede avisarte sola: al llegar a un sistema, o cuando aparezca un objeto en tu hangar. Eso es lo que no hace una aplicación de notas.":
    "A note can warn you on its own: when you arrive in a system, or when an item shows up in your hangar. That's the part a notes app doesn't do.",
  "Bienvenido a Koru": "Welcome to Koru",
  "Conecta tu personaje de EVE": "Connect your EVE character",

  // Bloque 1 — empezar
  "Empieza aquí": "Start here",
  "Koru pide acceso de SOLO LECTURA a tu personaje. Es lo que llena el mapa, tus assets, la industria y tu histórico de combate. Nunca puede actuar por ti.":
    "Koru asks for READ-ONLY access to your character. It's what fills the map, your assets, industry and combat history. It can never act on your behalf.",
  "Iniciar sesión": "Log in",
  "Dile dónde guarda EVE sus registros": "Tell it where EVE keeps its logs",
  "El intel del chat, tus conversaciones privadas y las runs abisales salen de ficheros que EVE ya escribe en tu disco. Sin esa carpeta, esas tres secciones se quedan vacías.":
    "Chat intel, your private conversations and abyssal runs all come from files EVE already writes to your disk. Without that folder, those three sections stay empty.",
  "Elegir carpeta": "Choose folder",

  // Bloque 2 — qué puedes hacer (seis, ni una más)
  "Qué puedes hacer": "What you can do",
  "El intel del chat, pintado en el mapa": "Chat intel, drawn on the map",
  "Lo que se canta en tus canales aparece en el sistema donde se dijo y a su hora: ves de dónde viene el peligro y decides si esquivas o si vas a cazar.":
    "What gets called in your channels shows up in the system where it was said, at the time it was said: you see where the danger is coming from and decide whether to dodge it or go hunting.",
  "Abrir el mapa": "Open the map",
  "Vuelve a ver la op que mandaste": "Watch the op you led, again",
  "Graba la flota mientras la comandas y después la reproduces sobre el mapa: quién entró, quién saltó, quién cayó y qué se cantó por el camino.":
    "Record the fleet while you command it, then replay it on the map: who joined, who jumped, who died and what was called along the way.",
  "Ir a Flotas": "Go to Fleets",
  "Tus conversaciones privadas, cosidas": "Your private conversations, stitched back together",
  "EVE parte cada chat privado en cientos de ficheros de sesión. Koru los junta y te devuelve el historial completo, agrupado por persona.":
    "EVE splits every private chat across hundreds of session files. Koru puts them back together and gives you the full history, grouped by person.",
  "Ir a Social": "Go to Social",
  "Rutas con tus Ansiblex": "Routes through your Ansiblex network",
  "El planificador usa la red de puentes que tú declaras, así que la ruta que calcula es la que puedes volar de verdad, no la teórica.":
    "The planner uses the bridge network you declare, so the route it works out is the one you can actually fly, not the theoretical one.",
  "Planificar una ruta": "Plan a route",
  "Todo tu inventario de todos tus personajes en una lista, con lo que vale y en qué estación duerme.":
    "Everything you own, across all your characters, in one list — what it's worth and which station it's sitting in.",
  "Ver el inventario": "Open the inventory",
  "Quién es esa persona para ti": "Who that person is to you",
  "Pincha el nombre de cualquiera —en una op, en un chat, en tus kills— y sale su ficha: si volasteis juntos, si os matasteis, de qué hablasteis.":
    "Click anyone's name —in an op, in a chat, in your kills— and their card opens: whether you flew together, whether you killed each other, what you talked about.",
  "Ver una ficha": "Open a card",

  // Bloque 3 — incidencias que YA han ocurrido, no imaginadas
  "Si algo no va": "If something isn't working",
  "Dice que no encuentra canales de intel": "It says it can't find any intel channels",
  "Casi siempre es la carpeta: hay que elegir la de Chatlogs, no la de logs que la contiene. El panel te cuenta qué vio dentro para que lo veas al instante.":
    "It's nearly always the folder: you need to pick Chatlogs, not the logs folder that contains it. The panel tells you what it found inside, so you can see it right away.",
  "Revisar el intel": "Check intel",
  "No sé dónde está esa carpeta": "I don't know where that folder is",
  "Si juegas por Steam puede estar en otro disco. Koru la busca por ti, incluidas las bibliotecas de Steam fuera del disco principal.":
    "If you play through Steam it may live on another drive. Koru will look for it, including Steam libraries outside your main disk.",
  Buscarla: "Find it",
  "No puedo grabar una flota": "I can't record a fleet",
  "Grabar pide un permiso aparte, y solo lo necesita quien MANDA la flota. Si tu personaje inició sesión antes, hay que volver a entrar concediéndolo.":
    "Recording needs a separate permission, and only whoever COMMANDS the fleet needs it. If your character logged in before, you have to log in again and grant it.",
  "Algo falla y quiero pedir ayuda": "Something's broken and I want to ask for help",
  "Koru prepara un informe técnico de tu equipo y te lo ENSEÑA antes de copiar nada. No se envía a ningún sitio: lo pegas tú donde quieras.":
    "Koru puts together a technical report about your machine and SHOWS it to you before copying anything. It's never sent anywhere: you paste it wherever you want.",
  "Ver el diagnóstico": "Open the diagnostics",
  "🔒 Todo se queda en tu ordenador. Koru guarda lo que lee en una base de datos local y no envía tus datos a ningún sitio.":
    "🔒 Everything stays on your computer. Koru keeps what it reads in a local database and never sends your data anywhere.",

  // --- PLANES DE ESTUDIO GUARDADOS: un plan, todos los pilotos ---
  "Abrir este plan": "Open this plan",
  "Borrar este plan guardado": "Delete this saved plan",
  "Nombre del plan (p. ej. «Logi para el finde»)": "Plan name (e.g. “Logi for the weekend”)",
  "Guardar plan": "Save plan",
  "Guardar cambios": "Save changes",
  Conseguido: "Completed",
  Otras: "Other",
  "Ver el plan como lista": "View the plan as a list",
  "Editar el texto del plan": "Edit the plan text",
  "TOTAL SP en total, desde cero": "TOTAL SP in total, from scratch",
  "Se lo he puesto a él": "This one's on him",
  "Quitar la marca": "Remove the mark",
  "Lo que ha subido desde que guardaste el plan": "How much it's gone up since you saved the plan",
  "Desde la foto ha bajado: si ampliaste el plan, es lo normal.":
    "It's gone down since the baseline: if you extended the plan, that's expected.",
  "Has cambiado el texto de este plan guardado. El avance de abajo se sigue midiendo contra el plan ANTERIOR: guarda los cambios para que vuelva a cuadrar.":
    "You've changed the text of this saved plan. The progress below is still measured against the PREVIOUS plan: save your changes so it adds up again.",

  // --- SOCIAL: historial de conversaciones privadas ---
  "Tus conversaciones privadas, reconstruidas de los chatlogs — el histórico que el juego escribe y no enseña":
    "Your private conversations, rebuilt from the chatlogs — the history the game writes but never shows",
  // ⚠️ NO volver a decir que el juego «no deja releer» los chatlogs: son texto plano en disco y
  // cualquiera los abre. Un CSM lo corrigió en público (2026-08-31). Lo cierto: el CLIENTE no te
  // enseña el historial y los logs quedan PARTIDOS en cientos de ficheros. Koru COSE, no rescata.
  "Tus conversaciones privadas, reconstruidas de los chatlogs: el juego los escribe partidos en cientos de ficheros de sesión que el cliente no vuelve a enseñarte. Solo lectura: Koru no puede escribir en un chat, y no quiere.":
    "Your private conversations, rebuilt from the chatlogs: the game writes them split across hundreds of session files the client never shows you again. Read-only: Koru cannot write into a chat, and doesn't want to.",
  // «Escaneando…» ya existía más arriba.
  "Escanear conversaciones": "Scan conversations",
  "Falta la carpeta de chats: es la misma del intel, en Ajustes → Intel.":
    "The chat folder is missing: it's the same one intel uses, in Settings → Intel.",
  "FICHEROS ficheros mirados · PRIV privados · NUEVOS mensajes nuevos":
    "FICHEROS files checked · PRIV private · NUEVOS new messages",
  "Todavía no hay nada: pulsa «Escanear conversaciones». La primera pasada mira toda la carpeta; las siguientes solo lo nuevo.":
    "Nothing here yet: press “Scan conversations”. The first pass reads the whole folder; later ones only what changed.",
  "Buscar piloto…": "Search pilot…",
  "Entre tus personajes / sin respuesta": "Between your characters / unanswered",
  Grupo: "Group",
  msgs: "msgs",
  "Elige una conversación de la lista.": "Pick a conversation from the list.",
  "Cambiar el orden de la lista": "Change list order",
  "Cambiar el orden de los mensajes": "Change message order",
  "Recientes primero": "Recent first",
  "Antiguas primero": "Oldest first",
  Cronológico: "Chronological",
  "Sin mensajes.": "No messages.",
  "Esto son conversaciones privadas: las tuyas y las de quienes hablaron contigo. Se quedan en tu ordenador y no se envían a ningún sitio — y son lo último que debería salir en una captura.":
    "These are private conversations: yours and those of the people who talked to you. They stay on your computer and are never sent anywhere — and they are the last thing that should ever appear in a screenshot.",

  // «Flota» = pestaña de la tarjeta derecha del mapa (el roster en vivo junto al intel).
  Flota: "Fleet",

  // --- TUS OPS: el visor (la película) ---
  "Tus ops": "Your ops",
  "La película de cada flota que grabaste: quién fue, qué pasó y cuándo":
    "The movie of every fleet you recorded: who came, what happened and when",
  "Todavía no hay ninguna op grabada. Se graban desde «Grabar una op», mientras mandas una flota.":
    "No ops recorded yet. They are recorded from “Record an op”, while you command a fleet.",
  "Op del": "Op from",
  "grabando ahora": "recording now",
  // «pilotos», «sistemas», «Duración», «Pilotos», «Sistemas» ya existían más arriba.
  eventos: "events",
  "Elige una op de la lista.": "Pick an op from the list.",
  "en curso": "ongoing",
  "La película": "The movie",
  "entra en la flota": "joins the fleet",
  "sale de la flota": "leaves the fleet",
  "cambia a": "switches to",
  "salta a": "jumps to",
  atraca: "docks",
  desatraca: "undocks",
  "cambia de puesto": "changes position",
  "sin cambios (o sin mirar: los huecos largos son Koru cerrado)":
    "without changes (or without watching: long gaps mean Koru was closed)",
  "La cinta": "The ribbon",
  "cada color, una nave; cada corte, un cambio": "each colour a ship; each cut a change",
  "Tus pilotos": "Your pilots",
  "del gamelog, golpe a golpe — solo tus personajes":
    "from the gamelog, hit by hit — your characters only",
  DPS: "DPS",
  "Pico/s": "Peak/s",
  Reps: "Reps",
  Bounty: "Bounty",
  "daño hecho / duración de la op": "damage done / op duration",
  "quién comía la presión": "who was eating the pressure",
  "reparación remota dada · recibida (HP)": "remote reps given · received (HP)",
  "sin log en la ventana — no es cero actividad, es que no se vio":
    "no log in the window — not zero activity, just not seen",
  Película: "Movie",
  "Con quién": "With whom",
  Contraparte: "Counterpart",
  "Le diste": "You gave",
  "Te dio": "They gave you",
  "HP que TÚ le reparaste": "HP YOU repaired on them",
  "HP que te reparó a TI": "HP they repaired on YOU",
  "cantado en el intel, en un sistema donde estaba la flota":
    "called on intel, in a system where the fleet was",
  "Reproducir en el mapa": "Play on the map",
  "Aún no ha pasado nada.": "Nothing has happened yet.",
  Velocidad: "Speed",
  Op: "Op",
  "Mando de flota": "Fleet command",
  // Bitácora — dominio «Mando» (las tarjetas FC, del grabador de ops)
  "Mando": "Command",
  "Primera silla": "First chair",
  "Ops de flota grabadas al mando": "Fleet ops recorded in command",
  "Al mando": "In command",
  "Horas acumuladas mandando una flota grabada": "Hours accumulated commanding a recorded fleet",
  "Pastor de gatos": "Cat herder",
  "Pico de pilotos simultáneos en una op": "Peak simultaneous pilots in one op",
  "Serie negra": "Killing spree",
  "Kills de la flota acumulados en tus ops grabadas": "Fleet kills accumulated across your recorded ops",
  // La ficha de piloto
  "Abrir la ficha del piloto": "Open the pilot's card",
  "hoy": "today",
  "ayer": "yesterday",
  "hace N días": "N days ago",
  "El nombre no resuelve a un personaje (¿renombrado o biomasado?). Lo local se enseña igual.":
    "The name doesn't resolve to a character (renamed or biomassed?). Local data is shown anyway.",
  "Tu histórico no dice nada de esta persona todavía: ni kills compartidos, ni ops, ni conversaciones, ni intel.":
    "Your history says nothing about this person yet: no shared kills, no ops, no conversations, no intel.",
  "Habéis volado juntos": "You've flown together",
  "kills juntos": "kills together",
  "días distintos": "distinct days",
  "Sus naves en esos kills": "Their ships in those kills",
  "De tus killmails guardados — quien comparte killmail contigo estaba contigo.":
    "From your stored killmails — whoever shares a killmail with you was with you.",
  "En tus ops grabadas": "In your recorded ops",
  "ops": "ops",
  "a bordo contigo": "aboard with you",
  "última": "last",
  "Con qué ha volado": "What they've flown",
  "Del grabador de flotas — solo las ops que grabaste.":
    "From the fleet recorder — only the ops you recorded.",
  "Os habéis hablado": "You've talked",
  "mensajes en": "messages across",
  "conversaciones": "conversations",
  "Abrir Social": "Open Social",
  "Ver en Social": "See in Social",
  "EVE está en downtime.": "EVE is in downtime.",
  "Ritmo real": "Actual rate",
  "Plan de estudios": "Skill plan",
  "Tachado del proyecto": "Ticked off the project",
  "Ha llegado algo que esperaban VARIAS tareas: elige tú a cuál apuntarlo":
    "Something arrived that VARIAS tasks were waiting for: you choose which one it counts for",
  "Nombre del piloto": "Pilot name",
  "Buscar en ESI (nombre exacto)": "Search ESI (exact name)",
  "Añadir pilotos": "Add pilots",
  "Tareas": "Tasks",
  "Tareas hechas": "Tasks done",
  "Añadir una tarea…": "Add a task…",
  "Quitar la tarea": "Remove the task",
  "Cuántas hacen falta para darla por cumplida": "How many are needed to consider it done",
  "Añadir objetos": "Add items",
  "Desclavar": "Unpin",
  "Partes": "Parts",
  "Partes hechas": "Parts done",
  "Añadir una parte…": "Add a part…",
  "Añadir": "Add",
  "Nueva nota": "New note",
  "¿Qué hay que recordar o hacer?": "What needs remembering or doing?",
  "Al guardar se abre la nota para ponerle pilotos o un aviso.":
    "On saving, the note opens so you can add pilots or an alert.",
  "Abrir la nota": "Open the note",
  "Destacada": "Pinned",
  "Clavada en": "Pinned to",
  "Avisarme al llegar a": "Warn me when I arrive at",
  "Esta nota no está clavada en ningún sitio, así que la nota en sí no dispara nada. Ánclala desde la ficha de un sistema o de un hangar. Sus tareas con objeto sí se tachan solas: al no haber sitio, vale cualquier hangar tuyo.":
    "This note isn't pinned anywhere, so the note itself triggers nothing. Pin it from a system's or a hangar's card. Its item tasks do tick themselves: with no place set, any hangar of yours counts.",
  "Creada": "Created",
  "Notas y tareas": "Notes and tasks",
  "Lo que te has apuntado, y lo que Koru te va a recordar solo cuando toque":
    "What you've written down, and what Koru will remind you of on its own when the time comes",
  "Todo lo que has apuntado, venga de donde venga. Las que te avisan solas van primero. Para anclar una nota a un sistema, a un hangar o a un piloto, se hace desde su propia ficha.":
    "Everything you've written down, wherever it came from. The ones that warn you on their own come first. To pin a note to a system, a hangar or a pilot, do it from its own card.",
  "Apunta algo — sin atarlo a ningún sitio": "Write something down — not tied to any place",
  "No tienes nada pendiente.": "Nothing pending.",
  "Hangar o estructura": "Hangar or structure",
  "hangar": "hangar",
  "Objeto": "Item",
  "Te avisa al llegar": "Warns you on arrival",
  "Te avisa cuando llegue": "Warns you when it arrives",
  "al llegar": "on arrival",
  "Reabrir": "Reopen",
  "Aquí no tienes nada apuntado todavía.": "Nothing noted here yet.",
  "Avisarte al llegar aquí": "Warn you when you arrive here",
  "marca la casilla de arriba y Koru te lo recuerda cuando entres, una vez o cada visita.":
    "tick the box above and Koru reminds you when you jump in, once or on every visit.",
  "Avisarte cuando llegue algo a este hangar": "Warn you when something arrives in this hangar",
  "útil para un courier o para lo que otro piloto te va a entregar; lo tuyo ya sabes cuándo llega.":
    "useful for a courier or for what another pilot is delivering to you; your own hauling you already know about.",
  "Anclarla a un piloto": "Pin it to a pilot",
  "«esto se lo dejé a fulano»; luego se puede consultar por persona.":
    "“I lent this to so-and-so”; it can then be looked up by person.",
  "Decir a quién le toca": "Say whose job it is",
  "con varios personajes, «que lo compre Vera» es otra tarea distinta.":
    "with several characters, “have Vera buy it” is a different task.",
  "Todo eso se elige en la propia nota, en cuanto escribas la primera.":
    "All of that is chosen on the note itself, as soon as you write your first one.",
  "El ritmo de cada skill sale de tus atributos, ajustado con el ritmo REAL medido en la cola — así entran también implantes y boosters.":
    "Each skill's rate comes from your attributes, adjusted with the REAL rate measured from the queue — so implants and boosters count too.",
  "Este personaje no está entrenando nada, así que el ritmo es SOLO el de tus atributos: si lleva implantes, irá más rápido de lo que dice aquí.":
    "This character isn't training anything, so the rate is ONLY from attributes: if they have implants, they'll be faster than shown here.",
  "Ver qué le falta exactamente": "See exactly what they're missing",
  "No le falta nada de este plan.": "Nothing missing from this plan.",
  "Tiene": "Has",
  "Quiere": "Wants",
  "Rango de skill": "Skill rank",
  "Pega aquí un plan de habilidades exportado del juego (una línea por nivel, como lo copia EVE). Koru te dice lo que te falta y con cuál de tus personajes sale antes.":
    "Paste a skill plan exported from the game (one line per level, the way EVE copies it). Koru tells you what you're missing and which of your characters gets there soonest.",
  "SKILLS habilidades en el plan": "SKILLS skills in the plan",
  "LINEAS líneas no reconocidas": "LINEAS lines not recognised",
  "Ya tiene": "Already has",
  "SP que faltan": "SP missing",
  "Tardaría": "Would take",
  "ya lo tiene": "already has it",
  "sin ritmo medible": "no measurable rate",
  "No está entrenando nada, así que no hay ritmo que medir. No se estima: se dice.":
    "Not training anything, so there's no rate to measure. We don't estimate it: we say so.",
  "El tiempo sale de tu ritmo REAL medido en la cola del servidor, así que ya cuenta tus implantes y boosters actuales. Si los cambias, cambia el tiempo.":
    "The time comes from your REAL rate, measured from the server's own queue, so your current implants and boosters are already counted. Change those and the time changes.",
  "Medido de lo que estás entrenando ahora, no calculado: es la cuenta del propio servidor, así que ya lleva dentro tus implantes y tus boosters.":
    "Measured from what you're training right now, not calculated: it's the server's own maths, so your implants and boosters are already in it.",
  "Tu histórico local se sigue viendo entero; lo que necesite datos en vivo no llegará hasta que Tranquility vuelva.":
    "Your local history is still fully visible; anything that needs live data won't arrive until Tranquility is back.",
  "Ninguna conversación con ese nombre.": "No conversation with that name.",
  "De tus chatlogs — cuentan los dos lados de cada conversación.":
    "From your chatlogs — both sides of each conversation count.",
  "Cantado en el intel": "Called in intel",
  "último": "last",
  "donde más": "most seen in",
  "De los canales de intel que vigilas.": "From the intel channels you watch.",
  "Tus notas sobre este piloto": "Your notes on this pilot",
  "Todo sale de TU histórico local — nada se pregunta a nadie.":
    "Everything comes from YOUR local history — nothing is asked of anyone.",
  "Más daño en los kills": "Top damage on kills",
  "Golpes finales": "Final blows",
  "De principio a fin": "Start to finish",
  "Más presión encajada": "Most pressure absorbed",
  Dadas: "Given",
  Recibidas: "Received",
  "sumatorio de la op": "op totals",
  "reps que tocan a TUS personajes — lo que un tercero reparó a otros queda fuera de tu vista":
    "reps touching YOUR characters — what a third party repaired on others is outside your view",
  "Cara a cara de la op": "The op face to face",
  "daño cruzado con cada rival, visto por tus personajes":
    "damage traded with each rival, as seen by your characters",
  Rival: "Rival",
  "El detalle PvE de ese día, en su sección": "That day's PvE detail, in its own section",
  "la flota mata a": "the fleet kills",
  "pierde su": "loses their",
  "de la flota en el kill": "from the fleet on the kill",

  // --- FLOTAS: composición en vivo ---
  Composición: "Composition",
  "a bordo": "aboard",
  Ala: "Wing",
  Escuadra: "Squad",
  // Contratos (Comercio → Contratos). `comercio.tsx` traduce ANTES los valores crudos de ESI
  // (`item_exchange`, `finished`) a castellano; aquí solo van del castellano al inglés, como
  // cualquier otro texto de la app. Una sola cadena por concepto.
  Intercambio: "Exchange",
  Subasta: "Auction",
  Préstamo: "Loan",
  Pendiente: "Outstanding",
  Completado: "Completed",
  Fallido: "Failed",
  Rechazado: "Rejected",
  Cancelado: "Cancelled",
  Revertido: "Reversed",
  Borrado: "Deleted",
  Emisor: "Issuer",
  "Cuánto le pedimos a EVE": "How much we're asking of EVE",
  "Peticiones que salen de verdad y lo que cuestan, para saber si Koru está apretando de más.":
    "Requests that actually go out and what they cost, so you can tell whether Koru is pushing too hard.",
  "fichas por ventana de 15 min": "tokens per 15-minute window",
  "min en marcha": "min running",
  "servidas por la caché de Koru (no salieron)": "served by Koru's cache (never left)",
  "respuestas con datos nuevos": "responses carrying new data",
  "«no ha cambiado» (ETag)": "«not modified» (ETag)",
  "errores 4xx": "4xx errors",
  "errores 5xx": "5xx errors",
  "fichas gastadas en total": "tokens spent in total",
  "Lo que está fallando:": "What is failing:",
  "CCP pone los topes entre 1.000 y 1.800 fichas por ventana de 15 minutos, y las fichas vuelven al cubo pasados esos 15 minutos. Ojo: la cifra de arriba es la MEDIA desde que arrancó Koru, no un pico.":
    "CCP sets the caps between 1,000 and 1,800 tokens per 15-minute window, and tokens return to the bucket after those 15 minutes. Note: the figure above is the AVERAGE since Koru started, not a peak.",
  "Otra región": "Another region",
  Activos: "Active",
  COMPLETADOS: "COMPLETED",
  "SIN COMPLETAR": "NOT COMPLETED",
  PERSONAS: "PEOPLE",
  "ISK RECIBIDOS": "ISK RECEIVED",
  "m³ MOVIDOS": "m³ MOVED",
  "pendientes de aceptar o en curso": "waiting to be accepted, or under way",
  "Ninguno abierto ahora mismo.": "None open right now.",
  ACTIVOS: "ACTIVE",
  "EN EL LIBRO": "IN THE LEDGER",
  NUEVOS: "NEW",
  "Sin título": "Untitled",
  "caduca en": "expires in",
  caducado: "expired",
  "Lo que te juegas": "What you're risking",
  "Contratos que habéis cruzado": "Contracts between you two",
  "contratos con esta persona": "contracts with this person",
  Contenido: "Contents",
  Recibes: "You receive",
  "Entregas a cambio": "You hand over",
  "Este contrato no lleva objetos.": "This contract carries no items.",
  "Leyendo el contenido…": "Reading the contents…",
  "No se pudo leer el contenido:": "Couldn't read the contents:",
  copia: "copy",
  "Recompensa por llevarlo": "Reward for hauling it",
  "Precio del intercambio": "Exchange price",
  Título: "Title",
  "Cargando contratos…": "Loading contracts…",
  "No hay contratos guardados. EVE solo deja consultar los de los últimos 30 días: Koru los va guardando en cada sincronización, así que esta lista crecerá aunque EVE los olvide.":
    "No contracts stored yet. EVE only lets you query the last 30 days: Koru saves them on every sync, so this list will grow even after EVE forgets them.",
  "Los sistemas salen de las ubicaciones que Koru ya ha resuelto; las que nunca ha visto salen como «—». Un courier de un contrato ajeno puede no tener ruta hasta que lo aceptes.":
    "Systems come from locations Koru has already resolved; ones it has never seen show as «—». A courier contract from someone else may have no route until you accept it.",
  CONTRATOS: "CONTRACTS",
  "EN CURSO": "IN PROGRESS",
  COURIER: "COURIER",
  // «Ruta» y «Recompensa» ya existen más arriba (mapa y trabajos por libre): la traducción es
  // global por clave, así que aquí no se repiten.
  Volumen: "Volume",
  Fianza: "Collateral",
  Emitido: "Issued",
  Aceptó: "Accepted by",
  Entrega: "Delivery",
  "Koru guarda contratos desde": "Koru has been storing contracts since",
  "Lo anterior no es que no existiera: es que aún no lo miraba.":
    "Anything before that didn't fail to happen — Koru just wasn't looking yet.",
  "El ISK/m³ sale de la misma cuenta que hace el juego en la ventana del contrato. Lo que aquí añade Koru no es la cifra: es tenerla de TODOS tus contratos juntos y más allá de los 30 días que EVE recuerda.":
    "ISK/m³ is the same figure the game shows in the contract window. What Koru adds isn't the number: it's having it for ALL your contracts at once, and beyond the 30 days EVE remembers.",
  "al completarte un contrato": "when they complete a contract for you",
  "Koru ve que se completó el contrato, no lo que llevaba dentro":
    "Koru sees that the contract was completed, not what was inside it",
  "Desconectar de EVE": "Disconnect from EVE",
  "Koru deja de pedirle nada a EVE. Su histórico se queda entero y lo puedes seguir consultando.":
    "Koru stops asking EVE for anything about them. Their history stays intact and you can still browse it.",
  "Desconectado. Su histórico sigue aquí y ya no sincroniza.":
    "Disconnected. Their history is still here and it no longer syncs.",
  "Borrar sus datos": "Delete their data",
  "Esto no se puede deshacer.": "This cannot be undone.",
  "Se borra todo lo que Koru guarda de este personaje: assets, contratos, industria, PI, wallet, minería, killmails, gamelogs, posición y estudios.":
    "Everything Koru stores about this character is deleted: assets, contracts, industry, PI, wallet, mining, killmails, game logs, location and studies.",
  "NO se borran tus conversaciones de Social ni las notas que le tengas puestas: eso es tuyo, no suyo. Las ops de flota que grabó tampoco se borran, pero él desaparece de dentro: su nave y sus movimientos se van con el resto.":
    "What is NOT deleted: your Social conversations and any notes you wrote about them — those are yours, not theirs. The fleet ops they recorded stay too, but they vanish from inside them: their ship and movements go with the rest.",
  "Tus datos siguen en la carpeta antigua. No pasa nada: Koru los lee igual. Volverá a intentar moverlos al arrancar.":
    "Your data is still in the old folder. Nothing is wrong: Koru reads it just the same. It will try to move it again on the next start.",
  "¿quién era?": "who was it?",
  "Corregido por ti": "Corrected by you",
  "Usar este nombre": "Use this name",
  "De los que Koru ya conoce. Si no está, escríbelo entero igual.":
    "From the ones Koru already knows. If it is not there, type it in full anyway.",
  "Koru no conoce a nadie así todavía. Escríbelo entero y lo comprueba con EVE.":
    "Koru does not know anyone by that name yet. Type it in full and it will check with EVE.",
  deshacer: "undo",
  corregir: "correct it",
  editar: "edit",
  // Cazador → modo Sistemas (2026-09-19)
  Hostiles: "Hostiles",
  hostiles: "hostiles",
  "Buscar sistema o región…": "Search system or region…",
  // Cazador: placeholders cortos, el campo es estrecho y el largo salía recortado (22-09).
  "Sistema o región…": "System or region…",
  "Nombre del hostil…": "Hostile name…",
  "Ningún sistema así con avistamientos en ese periodo.": "No such system with sightings in that period.",
  "Sin avistamientos en ese periodo. Prueba una ventana más larga.": "No sightings in that period. Try a longer window.",
  "Selecciona un sistema para ver quién pasa por él, a qué horas y en qué.": "Pick a system to see who passes through it, at what hours and in what.",
  "No se pudo leer el sistema.": "Could not read the system.",
  "Nada cantado en este sistema en ese periodo. Eso no dice que esté tranquilo: dice que nadie de tus canales lo ha reportado.":
    "Nothing called in this system in that period. That does not mean it is quiet: it means nobody in your channels reported it.",
  "Hostiles distintos": "Distinct hostiles",
  "Primero del periodo": "First in period",
  "Solo lo que se ha cantado en tus canales de intel en ese periodo. Un hueco es que nadie lo reportó, no que no hubiera nadie.":
    "Only what was called in your intel channels in that period. A gap means nobody reported it, not that nobody was there.",
  "Días de la semana": "Days of the week",
  "Cuándo (día de la semana × hora UTC)": "When (day of week × UTC hour)",
  "en la ventana": "in the window",
  "semana del": "week of",
  "filtrar por esta hora": "filter by this hour",
  "filtrar por este día": "filter by this day",
  "pincha una celda, un día o una hora para filtrar": "click a cell, a day or an hour to filter",
  "quitar filtro": "clear filter",
  "Nadie con esa selección.": "Nobody in that selection.",
  "Nada con esa selección.": "Nothing in that selection.",
  "Por dónde pasa": "Where they pass through",
  "Abrir la ficha del sistema": "Open the system card",
  "avistamientos en la ventana": "sightings in the window",
  "No se pudo leer el rastro.": "Could not read the trail.",
  "Sin avistamientos con sistema y hora en ese periodo.": "No sightings with system and time in that period.",
  "Ordenar por": "Sort by",
  "No consigo alcanzar el servidor de imágenes de EVE (images.evetech.net).": "I can't reach EVE's image server (images.evetech.net).",
  "Todo lo demás funciona: solo faltan iconos y retratos. Suele ser un antivirus o cortafuegos cortando la app instalada con el .exe. Dos salidas: instalar con el .msi desde la página de la release, o añadir Koru a las excepciones de tu antivirus.":
    "Everything else works: only icons and portraits are missing. It is usually an antivirus or firewall cutting off the app installed with the .exe. Two ways out: install with the .msi from the release page, or add Koru to your antivirus exceptions.",
  "Abrir la página de la release": "Open the release page",
  "Reintentar ahora": "Retry now",
  // Fabricador (Rampancy), 2026-09-19
  "Contenido de los agujeros de gusano. Hoy: el Rampant Drone Fabricator — qué nivel de amenaza te espera con la flota que llevas, y tus runs":
    "Wormhole-space content. Today: the Rampant Drone Fabricator — which threat level awaits with the fleet you bring, and your runs",
  "Qué es esto": "What this is",
  "El Rampant Drone Fabricator es un sitio de combate que solo aparece en agujeros de gusano (C1–C6), permanente desde julio de 2026. En el centro hay una estructura de drones rebeldes, el Fabricator, que suelta oleadas de drones cada vez más duras, hasta 100. Los drones no dejan botín: se acumula dentro del Fabricator y lo recoges al destruirlo o cuando decides irte. Está pensado para grupos pequeños, y lo que decide lo duro que se pone es la Rampancy: cada nave que tengas cerca suma según su clase, y al pasar de 12, 36 y 72 el sitio sube de nivel de amenaza. Más nivel, más peligro y más recompensa.":
    "The Rampant Drone Fabricator is a combat site found only in wormhole space (C1–C6), permanent since July 2026. At its centre sits a rogue-drone structure, the Fabricator, that spawns waves of drones of increasing strength, up to 100. The drones drop no loot: it builds up inside the Fabricator and you collect it by destroying it or when you decide to leave. It is meant for small groups, and what decides how hard it gets is Rampancy: every ship you have nearby adds points by its class, and at 12, 36 and 72 the site raises its threat level. More level, more danger, more reward.",
  "Lo que hace Koru: sumar la Rampancy de tu plan ANTES de entrar —con la nave que lleva cada uno de tus pilotos, sin que escribas nada— y guardar después cómo fue cada run: oleadas, botín, quién fue y en qué.":
    "What Koru does: add up your plan's Rampancy BEFORE you go in — from the ship each of your pilots is flying, nothing typed — and afterwards keep how each run went: waves, loot, who went and in what.",
  "Ficha del sitio en la wiki de EVE University": "Site page on the EVE University wiki",
  "La Rampancy es la suma de las naves que hay cerca del Fabricator y decide el nivel de amenaza: 12 Moderada · 36 Severa · 72 Crítica. El juego la enseña entre oleadas, cuando ya estás dentro; aquí se calcula ANTES, con la nave que lleva cada piloto y las que añadas a mano.":
    "Rampancy is the sum of the ships near the Fabricator and decides the threat level: 12 Moderate · 36 Severe · 72 Critical. The game shows it between waves, once you are already inside; here it is worked out BEFORE, with the ship each pilot is in and the ones you add by hand.",
  "Rampancy prevista": "Expected Rampancy",
  "Nivel de amenaza": "Threat level",
  "Naves en el plan": "Ships in the plan",
  "Por encima de": "Above",
  "Margen sobre": "Margin over",
  "Sin escalación": "No escalation",
  Moderada: "Moderate",
  Severa: "Severe",
  Crítica: "Critical",
  "Estás justo sobre el umbral: un crucero menos y bajas de nivel. Si lo quieres, bien; si no, quita algo antes de entrar.":
    "You are right on the threshold: one cruiser fewer and you drop a level. If that is what you want, fine; if not, remove something before going in.",
  "Los NPC del sitio hacen el doble de daño a las capitales (a los carriers, +40 %). Un capital te pone en Crítica él solo.":
    "The site's NPCs deal double damage to capitals (+40% to carriers). A single capital puts you at Critical on its own.",
  "Tus pilotos, con la nave que llevan ahora": "Your pilots, in the ship they are flying now",
  "Ningún personaje con nave conocida. Hace falta el permiso de nave (read_ship_type) y que esté conectado: Koru no adivina.":
    "No character with a known ship. It needs the ship permission (read_ship_type) and to be online: Koru does not guess.",
  Conectado: "Online",
  "Desconectado: la nave es la última conocida": "Offline: the ship is the last one known",
  desconectado: "offline",
  "La nave es la que ESI dice que lleva puesta ahora (hasta 30 s de retraso). Si va a cambiarla antes de entrar, desmárcalo y añade la buena a mano.":
    "The ship is the one ESI says they are in right now (up to 30 s behind). If they will swap before going in, untick them and add the right one by hand.",
  "Compañeros y naves a mano": "Fleetmates and ships by hand",
  "Nadie más en el plan. Añade las naves de los compañeros que no son personajes tuyos.":
    "Nobody else in the plan. Add the ships of fleetmates who are not your characters.",
  "Quitar una": "Remove one",
  "Añadir otra": "Add another",
  "Este plan se recuerda en este ordenador.": "This plan is remembered on this computer.",
  "Cuánto suma cada clase": "How much each class adds",
  "Entre oleadas": "Between waves",
  // Tienda de Fabricator Data (Wormholes, 2026-09-22).
  "Qué se compra con el Fabricator Data": "What Fabricator Data buys",
  "No se ha podido leer la tienda de LP de Pochven (ESI).": "Couldn't read the Pochven LP store (ESI).",
  "Leyendo la tienda de LP de Pochven…": "Reading the Pochven LP store…",
  "La tienda de LP de Pochven no tiene hoy ninguna oferta que acepte Fabricator Data.":
    "The Pochven LP store has no offer accepting Fabricator Data today.",
  Oferta: "Offer",
  "Comprarlo hecho": "Buy it made",
  "Vender el Data": "Sell the Data",
  "Tienda de The Convocation of Triglav (Pochven), leída de ESI sin permisos. Sin LP: se paga con el Data del sitio más ISK. Las dos últimas columnas son de Jita: lo que costaría comprar el objeto ya hecho (mejor orden de venta) frente a lo que te darían por el Data que entregas (mejor orden de compra). Se marca en verde la que sale mejor, sin contar el viaje a Pochven.":
    "The Convocation of Triglav store (Pochven), read from ESI with no permissions. No LP: you pay with the site's Data plus ISK. The last two columns are Jita: what buying the finished item would cost (best sell order) versus what you'd get for the Data you hand over (best buy order). The better option is marked in green, not counting the trip to Pochven.",
  "Ahora mismo por el Fabricator Data te dan": "Right now Fabricator Data fetches",
  "Desde el 22-09-2026: los NPC son inmunes al warp disruption y salen a buscar a quien se queda fuera del alcance del Fabricator; los interdictores solo reciben el 20 % del daño; el tiempo entre oleadas depende del nivel (antes de la oleada 5, 6 s siempre); y el Fabricator Data se puede cambiar en la tienda de LP de Pochven por mutaplásmidos de drones y el libro Hybrid Drone Specialization.":
    "Since 2026-09-22: NPCs are immune to warp disruption and go after anyone sitting outside the Fabricator's range; interdictors take only 20% damage; the time between waves depends on the level (before wave 5, always 6 s); and Fabricator Data can be exchanged in the Pochven LP store for drone mutaplasmids and the Hybrid Drone Specialization skillbook.",
  "Desde el 22-09-2026 los Ansiblex tienen capacitor (se agota con el tráfico y con la distancia al sistema capital de tu alianza), solo los usan miembros de la alianza dueña con soberanía en el origen, y las capitales no pasan. Koru no modela nada de eso: una ruta con Ansiblex da por hecho que el puente está cargado y te deja pasar.":
    "Since 2026-09-22 Ansiblexes have a capacitor (drained by traffic and by distance from your alliance's capital system), only members of the owning alliance with sovereignty at the origin can use them, and capitals cannot. Koru models none of that: a route with Ansiblex assumes the bridge is charged and lets you through.",
  "Selecciona un personaje para registrar runs del Fabricador. El planificador de arriba funciona igual en Global.":
    "Pick a character to log Fabricator runs. The planner above works the same in Global.",
  "Agujero · oleadas": "Hole · waves",
  "Clase del agujero": "Wormhole class",
  "La Rampancy del plan de arriba, tal y como está ahora. Se guarda con la run.": "The Rampancy of the plan above, as it stands now. It is saved with the run.",
  Oleadas: "Waves",
  oleadas: "waves",
  "Rampancy prevista al entrar, congelada en esta run": "Rampancy expected on entry, frozen in this run",
  "oleadas de media": "waves on average",
  "mejor oleada": "best wave",
  "Oleadas alcanzadas": "Waves reached",
  "Rampancy al entrar": "Rampancy on entry",
  "Capital (otros)": "Capital (other)",
  "Battleship (otros)": "Battleship (other)",
  "Battlecruiser (otros)": "Battlecruiser (other)",
  "Cruiser (otros)": "Cruiser (other)",
  "Fragatas, destructores, industriales y lo demás": "Frigates, destroyers, industrials and everything else",
  "Fuente: notas de la versión 24.01 (2026-07-23). Solo en agujeros C1–C6. Koru no ve quién está a 50 km del Fabricator: esto es lo que sumaría tu plan si todos están cerca.":
    "Source: version 24.01 patch notes (2026-07-23). Only in C1–C6 wormholes. Koru cannot see who is within 50 km of the Fabricator: this is what your plan would add up to if everyone is close.",
  "Con actividad en la última hora": "Activity in the last hour",
  "Últimos 7 días": "Last 7 days",
  "El ×N compara los últimos 7 días con la media semanal del periodo elegido. Más de 1 = más movido que de costumbre en esa ventana.":
    "The ×N compares the last 7 days with the weekly average of the chosen period. Above 1 = busier than usual within that window.",
  "Alrededor · a 1 salto": "Around · 1 jump",
  "A 2 saltos": "2 jumps",
  "Se enseñan los 20 con más actividad de": "Showing the 20 most active of",
  "Las cifras de alrededor son de la misma ventana que la lista. Una raya es que nadie lo cantó, no que estuviera vacío.":
    "The figures around are from the same window as the list. A dash means nobody called it, not that it was empty.",
  "Se enseñan los 20.000 más recientes: antes de esa fecha no es que no hubiera nada, es que no se está mirando.":
    "Showing the 20,000 most recent: before that date it is not that nothing happened, it is that it is not being looked at.",
  "En el tiempo": "Over time",
  "Quién pasa por aquí": "Who passes through here",
  "Abrir su ficha": "Open their card",
  "Deja la línea como debería leerse: quita lo que sobra, añade lo que falta. Koru comprueba cada piloto con EVE antes de apuntarlo.":
    "Leave the line as it should read: remove what is wrong, add what is missing. Koru checks every pilot with EVE before saving.",
  "Añadir esta palabra al nombre del piloto": "Add this word to the pilot's name",
  "sin confirmar": "unconfirmed",
  ninguno: "none",
  "Añadir piloto": "Add pilot",
  "Buscar nave en el catálogo": "Search ship in the catalogue",
  "Añadir esta nave": "Add this ship",
  "Guardar así apunta que en esta línea no hay nadie.": "Saving like this records that there is nobody in this line.",
  "Escribe el nombre EXACTO del personaje. Koru lo comprueba con EVE antes de apuntarlo.":
    "Type the character's EXACT name. Koru checks it with EVE before saving it.",
  "Nombre del personaje": "Character name",
  "Comprobando…": "Checking…",
  "¿Con qué van?": "What are they flying?",
  "viene puesto con lo que llevan ahora mismo; corrígelo si no es eso":
    "pre-filled with what they are flying right now; correct it if that is not it",
  "Nave y fit perdidos (ISK)": "Ship and fit lost (ISK)",
  "Te mataron dentro": "You were killed inside",
  "La escalación queda como perdida: la ventana se gastó igual. El valor de la nave lo pone tu killmail cuando llegue.":
    "The escalation is marked as lost: the window was spent all the same. The ship value comes from your killmail once it arrives.",
  "solo si Koru no lo encuentra": "only if Koru cannot find it",
  "Hacer copia de seguridad antes": "Back up first",
  "Borrar definitivamente": "Delete permanently",
  "Datos borrados": "Data deleted",
  "filas borradas en": "rows deleted across",
  tablas: "tables",
  "No había ninguna fila que borrar.": "There was nothing to delete.",
  "Probar los avisos": "Test notifications",
  "Manda un aviso de prueba al sistema. Si no lo ves aparecer, Koru te dice si lo rechazó el sistema o si lo está silenciando Windows.":
    "Sends a test notification to the system. If you don't see it appear, Koru tells you whether the system refused it or Windows is silencing it.",
  "Aviso enviado sin errores.": "Notification sent, no errors.",
  "Si NO ha aparecido nada junto al reloj, el aviso salió bien y es Windows quien lo está silenciando. Míralo en Configuración → Sistema → Notificaciones: que estén activadas, que Koru aparezca en la lista con el permiso puesto, y que no tengas el Modo Concentración encendido.":
    "If NOTHING appeared by the clock, the notification went out fine and it's Windows silencing it. Check Settings → System → Notifications: that they're turned on, that Koru is listed and allowed, and that Focus Assist isn't on.",
  "El sistema no ha aceptado el aviso. Respondió esto:":
    "The system did not accept the notification. It replied:",
  "Sin encuadrar": "Unassigned",
  atracado: "docked",
  salió: "left",
  // ---- Pedidos P4 (seguimiento) ----
  entregados: "delivered",
  "Recogido en el juego; la foto de assets de ESI tarda hasta una hora en reflejarlo": "Collected in game; ESI's assets snapshot takes up to an hour to show it",
  "Entregado: llegando a tu hangar": "Delivered: on its way to your hangar",
  "entregado; Koru lo verá en tu hangar con la próxima foto de assets": "delivered; Koru will see it in your hangar with the next assets snapshot",
  "Ya está en tus hangares": "Already in your hangars",
  "en marcha": "running",
  "Solo falta que acaben los jobs": "Just waiting for the jobs to finish",
  "En marcha (jobs ya lanzados)": "Running (jobs already started)",
  "acaba": "ends",
  "listo para recoger": "ready to collect",
  "Marcar listo": "Mark ready",
  "Marcar en curso": "Mark in progress",
  // ---- Pedidos P3 (calendario) ----
  "Calendario de fabricación": "Manufacturing schedule",
  "Empieza": "Starts",
  "Fecha estimada contando desde que tengas los materiales que faltan": "Estimated date, counting from when you have the missing materials",
  "Ninguno de tus personajes tiene las skills que piden algunos planos": "None of your characters have the skills some blueprints require",
  "No hay personajes con las skills de fabricación cargadas para repartir los jobs.": "No characters with manufacturing skills loaded to share out the jobs.",
  "Pedido": "Order",
  "Reparte los jobs de todos los pedidos entre tus personajes: cada uno con sus ranuras de fabricación (1 + Mass Production + Advanced Mass Production), descontando las que ya tienes ocupadas, y solo quien tiene las skills que pide el plano. Un job no empieza hasta que acaban sus componentes. Las fechas cuentan desde que tengas los materiales que faltan: ni las compras, ni la minería, ni el transporte entran todavía.": "Shares out the jobs from every order among your characters: each with their manufacturing slots (1 + Mass Production + Advanced Mass Production), minus the ones already busy, and only whoever has the skills the blueprint requires. A job doesn't start until its components are done. Dates count from when you have the missing materials: purchases, mining and transport aren't included yet.",
  "Sin instalación elegida, las duraciones van sin bonos de estructura ni rigs.": "With no facility chosen, durations have no structure or rig bonuses.",
  "Trocear jobs largos en partes de": "Split long jobs into parts of",
  "Ver menos": "Show less",
  "d tarde": "d late",
  "jobs": "jobs",
  "no trocear": "don't split",
  "ocupadas": "busy",
  "ranuras": "slots",
  "sin fabricante para": "no builder for",
  "todo listo hacia": "all done around",
  // ---- Pedidos P2b (producirlo tú) ----
  "Capacidad de tus fábricas: solo se cumple si les llega el material": "Your factories' capacity: only met if the material reaches them",
  "No hay minería tuya de esa mena: no se puede estimar el tiempo": "You have no mining of that ore: the time can't be estimated",
  "Producirlo tú": "Make it yourself",
  "Rendimiento de reprocesado": "Reprocessing yield",
  "Ritmo real de tus extractores activos": "Real rate of your active extractors",
  "Tu ritmo con": "Your pace with",
  "depende de tus skills, implantes y la estructura donde reprocesas": "depends on your skills, implants and the structure where you reprocess",
  "ninguna colonia tuya lo produce": "none of your colonies produce it",
  "ninguna mena lo da": "no ore yields it",
  "por día de minería": "per mining day",
  "sin ritmo tuyo": "no pace of yours",
  "«Producirlo tú»: ⛏️ la mena que antes te lo da A TU RITMO (la media de m³ de los días que minaste esa mena, del registro de minería) y cuántos días de minería serían; una mena da varios minerales a la vez y aquí cada uno se cuenta por separado. 🪐 lo que producen hoy tus colonias: extractores activos (ritmo real) o fábricas (capacidad, que solo se cumple si les llega el material). «⚠» en LP = la oferta pide además objetos.": "«Make it yourself»: ⛏️ the ore that gets it to you fastest AT YOUR PACE (your average m³ on the days you mined that ore, from the mining log) and how many mining days that would be; one ore yields several minerals at once and here each is counted separately. 🪐 what your colonies produce today: active extractors (real rate) or factories (capacity, only met if the material reaches them). «⚠» on LP = the offer also asks for items.",
  // ---- Pedidos P2 (vías de obtención) ----
  "Abrir la sección que lo resuelve": "Open the section that handles it",
  "Consultando precios de Jita…": "Checking Jita prices…",
  "De dónde": "Source",
  "Decidido comprar": "Decided to buy",
  "Jita (venta)": "Jita (sell)",
  "Koru propone las vías con sus números y tú decides. La decisión vale para ese material en todos los pedidos y se recuerda.": "Koru suggests the options with their numbers and you decide. The decision applies to that material across all orders and is remembered.",
  "LP": "LP",
  "Lo que falta, entre todos los pedidos — y de dónde sacarlo": "Missing across all orders — and where to get it",
  "Por LP": "Via LP",
  "Si lo compras todo en Jita": "If you buy it all in Jita",
  "Sin decidir": "Undecided",
  "Traer": "Bring",
  "Ver dónde": "See where",
  "oferta": "offer",
  "pide además objetos": "also asks for items",
  "sin precio": "no price",
  "tienes": "you have",
  "— sin decidir —": "— undecided —",
  // ---- Pedidos (SPEC_PEDIDOS.md, P1) ----
  "A traer de otros hangares": "To bring from other hangars",
  "Apunta lo que te encargan —qué, cuánto, para quién y para cuándo— y Koru junta todos los pedidos y los cruza con lo que ya tienes: tus planos, tus hangares y tu instalación. El que antes vence se lleva primero el stock, y el siguiente ve lo que queda.": "Log what you're asked to build — what, how many, for whom and by when — and Koru puts every order together and checks it against what you already have: your blueprints, your hangars and your facility. The one due first takes the stock first, and the next one sees what's left.",
  "Bajar prioridad": "Lower priority",
  "Buscar piloto de EVE": "Find EVE pilot",
  "Calcular con la instalación": "Calculate with facility",
  "Cliente": "Customer",
  "Cubierto con tu stock": "Covered by your stock",
  "Editar pedido": "Edit order",
  "Elige el producto de la lista": "Pick the product from the list",
  "En la instalación": "At the facility",
  "En otro sitio": "Elsewhere",
  "Entregado": "Delivered",
  "Escribe el nombre (p. ej. Hammerhead II)": "Type the name (e.g. Hammerhead II)",
  "Esta ficha no tiene estructura conocida: no se distingue lo que está en la instalación de lo que hay que traer.": "This facility has no known structure: what's already there can't be told apart from what needs bringing.",
  "Estimado a precio medio de New Eden. Decidir si se compra, se mina, sale de tus colonias o se reacciona es la fase siguiente.": "Estimated at the New Eden average price. Deciding whether to buy it, mine it, get it from your colonies or react it is the next phase.",
  "Fabricar en total": "Build in total",
  "Falta": "Missing",
  "Fecha de entrega": "Due date",
  "Jobs de este pedido": "Jobs for this order",
  "Lo que falta (precio medio)": "Missing (average price)",
  "Lo que falta para este pedido": "Missing for this order",
  "Lo que falta, entre todos los pedidos": "Missing, across all orders",
  "Lo que te encargan, para quién y para cuándo — qué puedes empezar ya y qué te falta": "What you're asked to build, for whom and by when — what you can start now and what you're missing",
  "Lo tienes, pero en otro sitio: hay que traerlo": "You have it, but elsewhere: it needs bringing",
  "Los jobs de todos los pedidos sumados por producto. Cuando un componente lo piden varios pedidos, aquí se ve junto; el redondeo conjunto en un solo job llega con la fase de lotes.": "Jobs from every order added up by product. When several orders need the same component it shows here together; rounding them into a single job comes with the batching phase.",
  "Necesita": "Needs",
  "No hay pedidos activos. Pulsa «Nuevo pedido» para apuntar el primero.": "No active orders. Press «New order» to log the first one.",
  "Nuevo pedido": "New order",
  "Para cada pedido te dice si puedes empezarlo ya, qué jobs hay que lanzar y qué materiales faltan. Un componente se fabrica si tienes su plano; si no, sale como algo a conseguir. Lo que ya tienes hecho se usa antes de fabricar más, y lo que sobra de un job pasa al pedido siguiente.": "For each order it tells you whether you can start it now, which jobs to run and which materials are missing. A component is built if you have its blueprint; if not, it shows as something to get. What you already have built is used before building more, and what a job has left over goes to the next order.",
  "Pedidos": "Orders",
  "Plan de producción": "Production plan",
  "Pedidos activos": "Active orders",
  "Pedidos cerrados": "Closed orders",
  "Pedidos, en el orden en que se reparten el stock": "Orders, in the order they share out the stock",
  "Plano": "Blueprint",
  "Precio acordado": "Agreed price",
  "Prioridad manual": "Manual priority",
  "Se puede empezar": "Can start",
  "Se pueden empezar ya": "Can start now",
  "Stock tuyo que los pedidos usan y que no está en la instalación elegida.": "Your stock that the orders use and that isn't at the chosen facility.",
  "Subir prioridad": "Raise priority",
  "Tipos que faltan": "Missing types",
  "Debajo de los pedidos: de dónde sacar cada cosa que falta (comprar, minar, planetología, traer, LP…), un calendario con tus ranuras y tus skills, y los jobs que ya tienes en marcha, que Koru cuenta solo. Si un job era para otro pedido, se corrige al editar el pedido.": "Below the orders: where to get each missing thing (buy, mine, planetary, bring, LP…), a calendar with your slots and your skills, and the jobs you already have running, which Koru counts on its own. If a job was for another order, fix it by editing the order.",
  "Pega el loot del carguero o de la estación (Ctrl+A, Ctrl+C en el inventario). Koru valora cada objeto a lo que te pagarían ahora en Jita (la mejor orden de compra). También puedes teclear el ISK a mano abajo.":
    "Paste the loot from your cargo or station (Ctrl+A, Ctrl+C in the inventory). Koru values each item at what you'd get in Jita right now (the best buy order). You can also type the ISK by hand below.",
  "Lo que te pagarían ahora en Jita (mejor orden de compra).": "What you'd get in Jita right now (best buy order).",
  "Sin precio en Jita: este es el precio estimado del juego (media de New Eden).": "No price in Jita: this is the game's estimated price (New Eden average).",
  "juego": "game",
  "consultando precios en Jita…": "checking Jita prices…",
  "con precio de Jita": "with Jita price",
  "con precio del juego": "with game price",
  "El juego lo estimaba en": "The game estimated it at",
  "(media de New Eden). Koru usa lo que te pagarían en Jita.": "(New Eden average). Koru uses what you'd get in Jita.",
  "No se pudieron consultar los precios de Jita.": "Couldn't fetch Jita prices.",
  "objeto sin precio en Jita ni media de mercado.": "item with no Jita price or market average.",
  "objetos sin precio en Jita ni media de mercado.": "items with no Jita price or market average.",
  "No se pudieron consultar los precios de Jita. Prueba otra vez en un rato.": "Couldn't fetch Jita prices. Try again in a while.",
  "Revalorado": "Revalued",
  "aún quedan objetos sin precio": "some items still have no price",
  "Lo que te pagarían en Jita (mejor orden de compra) cuando se guardó.": "What you'd get in Jita (best buy order) when it was saved.",
  "Precio estimado del juego (media de New Eden).": "The game's estimated price (New Eden average).",
  "Hay objetos guardados sin precio (la consulta pudo fallar al guardar).": "Some saved items have no price (the lookup may have failed when saving).",
  "Consultando…": "Checking…",
  "Revalorar con precios de Jita": "Revalue with Jita prices",
  "Jobs y pedidos": "Jobs and orders",
  "Koru reparte cada job al pedido activo que antes lo necesita. Si un job era para otro pedido (o para ti), dilo aquí y deja de contar para este.": "Koru gives each job to the active order that needs it first. If a job was for another order (or for you), say so here and it stops counting for this one.",
  "Automático": "Automatic",
  "Este pedido": "This order",
  "De ningún pedido": "No order",
  "entregado": "delivered",
  "Ya lo tienes hecho": "Already built",
  "copia sin runs suficientes": "copy without enough runs",
  "faltan planos": "blueprints missing",
  "hacen falta": "needed",
  "no hay plano que lo fabrique": "no blueprint builds it",
  "no lo tienes": "you don't have it",
  "opcional, p. ej. 5,2b": "optional, e.g. 5.2b",
  "original": "original",
  "pedido propio": "own order",
  "piloto comprobado": "pilot verified",
  "sin el plano (estimado con ME 0)": "no blueprint (estimated at ME 0)",
  "sin fecha": "no date",
  "vacío = pedido propio": "empty = own order",
  "vence hoy": "due today",
  "vencido hace": "overdue by",
  "¿Borrar el pedido de": "Delete the order for",
  "— sin instalación (solo ME) —": "— no facility (ME only) —",
  "⚗️ sale de reacción": "⚗️ comes from a reaction",
  "🔧 fabricable si tuvieras el plano": "🔧 buildable if you had the blueprint",
  // El plan de escalaciones (planNav.tsx, escalaciones.tsx).
  "(sin título)": "(untitled)",
  "Arrastra para cambiar el orden": "Drag to change the order",
  "Cerrar el plan (no lo borra)": "Close the plan (does not delete it)",
  "Con más de": "With more than",
  "El orden propuesto salva las mismas con": "The suggested order saves the same ones with",
  "El orden propuesto salvaría": "The suggested order would save",
  "El plan está vacío: añade escalaciones desde la sección Escalaciones.": "The plan is empty: add escalations from the Escalations section.",
  "Estás interceptando a un piloto: la línea del mapa es la suya y el plan no la pisa.": "You are intercepting a pilot: the line on the map is theirs and the plan does not overwrite it.",
  "Falta el origen: Koru no sabe dónde está el personaje activo. Elige el sistema de salida.": "Missing the origin: Koru does not know where the active character is. Pick the starting system.",
  "Fuera del cálculo": "Left out of the calculation",
  "Minutos en cada sitio": "Minutes at each site",
  "Personaje activo": "Active character",
  "Plan": "Plan",
  "Sacar del plan": "Remove from the plan",
  "Sacar del plan (la escalación no se toca)": "Remove from the plan (the escalation is left as is)",
  "Salvas": "You save",
  "Sin ruta con los filtros actuales: no se puede contar.": "No route with the current filters: it cannot be counted.",
  "Sistema de salida…": "Starting system…",
  "Tipo de parada desconocido": "Unknown stop type",
  "Tu orden salva lo mismo que el propuesto.": "Your order saves as many as the suggested one.",
  "Usar el orden propuesto": "Use the suggested order",
  "Volver a contar desde donde está el personaje activo": "Count again from where the active character is",
  "de sobra": "to spare",
  "el tuyo salva": "yours saves",
  "este Koru no sabe leerla": "this Koru cannot read it",
  "este tramo cruza un wormhole: puede haberse cerrado": "this leg goes through a wormhole: it may have closed",
  "llegas": "you arrive",
  "llegas con": "you arrive with",
  "menos de recorrido.": "less travel.",
  "No llegas ni yendo directo": "You cannot make it even going straight there",
  "yendo directo llegas": "going straight there you arrive",
  "tarde: perdida hagas lo que hagas": "late: lost whatever you do",
  "no sabe en qué sistema está": "does not know which system it is in",
  "orden propuesto por Koru": "order suggested by Koru",
  "orden tuyo": "your order",
  "paradas el orden es por caducidad, no el óptimo.": "stops the order is by expiry, not the optimum.",
  "recorrido": "travel",
  // Estética del panel del plan (29-11): etiquetas de la franja de cifras y del margen de cada parada.
  "esperas": "waiting",
  "isótopos": "isotopes",
  "no se cuenta": "not counted",
  "tarde: se pierde con este orden": "late: lost with this order",
  "vendida: la corre el comprador": "sold: the buyer runs it",
  "ya no está por hacer": "no longer to do",
  "ya no existe y su borrado no limpió el plan": "no longer exists and deleting it did not clean up the plan",
  "Abrir el plan en el mapa: orden propuesto, margen de cada parada y arrastre": "Open the plan on the map: suggested order, margin for each stop and drag to reorder",
  "Añadir al plan": "Add to the plan",
  "Borrar plan": "Delete plan",
  "Está en el plan: pulsa para sacarla": "It is in the plan: click to remove it",
  "Marca con ＋ las escalaciones que entran; el orden y los márgenes se ven en el mapa.": "Mark with ＋ the escalations that go in; the order and margins are shown on the map.",
  "Nombre del plan nuevo": "New plan name",
  "Nuevo plan": "New plan",
  "Ver el plan en el mapa": "See the plan on the map",
  "plan": "plan",
  "¿Borrar este plan? Las escalaciones no se tocan.": "Delete this plan? The escalations are left as is.",
  "— ninguno —": "— none —",
  "La ruta del mapa ya no es la del plan: los márgenes de aquí no cuentan lo dibujado.": "The route on the map is no longer the plan's: the margins here do not match what is drawn.",
  "Volver a pintar el plan": "Draw the plan again",
  // Fase 2 del plan: el riesgo del camino.
  "El intel mira": "Intel is watching",
  "El intel no está vigilando: el camino del plan no se mira.": "Intel is not watching: nobody is checking the plan's route.",
  "El intel no recibió los tramos del plan": "Intel did not receive the plan's legs",
  "Hacer antes otra parada": "Do another stop first",
  "Intel en este tramo": "Intel on this leg",
  "Ir seguro no te cuesta ninguna escalación.": "Going safe costs you no escalation.",
  "Ir seguro te cuesta": "Going safe costs you",
  "La corta ya va entera por alta seguridad.": "The shortest route is already all high-sec.",
  "No hay ruta por alta seguridad": "There is no high-sec route",
  "No hay ruta por alta seguridad: la más segura sale igual que la corta.": "There is no high-sec route: the safest one is the same as the shortest.",
  "No se pudieron leer las marcas del intel": "Could not read the intel marks",
  "No se pudo leer el estado del intel": "Could not read the intel status",
  "Por alta seguridad": "Through high-sec",
  "Por la más segura": "By the safest route",
  "Por la segura, otro orden salvaría": "Going safe, another order would save",
  "en camino": "on the way",
  "en el camino": "on the route",
  "la corta": "shortest",
  "la más segura aún cruza": "the safest one still crosses",
  "marcado, no suena: Intel en vivo está apagado": "marked, silent: live Intel is off",
  "marcado, no suena: el sistema está silenciado": "marked, silent: the system is muted",
  "marcado, no suena: no has pulsado «Voy» en esta": "marked, silent: you have not pressed «Going» on this one",
  "nada cantado en el camino": "nothing reported on the route",
  "ninguno empezado: marca sin sonar": "none started: marks without sound",
  "ningún sistema con muertes en la última hora": "no system with kills in the last hour",
  "no llegas ni yendo directo": "you do not make it even going straight",
  "pierdes": "you lose",
  "por la corta": "by the shortest",
  "por la segura": "going safe",
  "que la corta": "vs the shortest",
  "salvas": "you save",
  "salvas las mismas": "you save the same",
  "sin datos de muertes": "no kill data",
  "ningún sistema con muertes en esa hora": "no system with kills in that hour",
  "también con el plan cerrado": "also with the plan closed",
  "No se pudieron leer las paradas empezadas": "Could not read the started stops",
  "el camino del plan no está al día": "the plan route is not up to date",
  "Camino: fallo": "Route: fault",
  "Posición: fallo": "Position: fault",
  // Sin orígenes, pero el tramo empezado del plan sí suena: «No avisa» sería mentira (saludIntel.ts).
  "Solo el plan": "Plan only",
  // Un tramo empezado de OTRO plan que se sigue vigilando con este panel abierto (planNav.tsx).
  "de otro plan": "from another plan",
  "Conectados": "Online",
  "Resto": "Others",
  "Ver todos los personajes": "Show all characters",
  "Ver todos los personajes. A alguno de los recogidos le falta acceso a alguna sección.": "Show all characters. One of the hidden ones is missing access to some section.",
  "Nombre, corp., sistema o nave": "Name, corp, system or ship",
  "Ningún personaje coincide.": "No character matches.",
  "A alta seguridad no se salta.": "You can't jump into high-sec.",
  "Cooldown: ESI no lo da. Por su último salto, puede saltar como muy tarde a las": "Cooldown: ESI doesn't provide it. From their last jump, they can jump again at the latest at",
  "ESI no la dio": "ESI didn't return it",
  "El cyno no tiene ruta a puertas hasta aquí con los filtros actuales.": "The cyno has no gate route to here with the current filters.",
  "Es una cota, no una lectura.": "It's a bound, not a reading.",
  "Fatiga de": "Fatigue of",
  // Plan: «cómo viajas» (28-11). «Ficha» sale de la pantalla y «salto» que era puerta pasa a «puerta».
  "Cómo viajas": "How you travel",
  "Por puertas": "By gates",
  "+ Salto con cyno": "+ Cyno jump",
  "Nave que salta": "Jumping ship",
  "Tipo de cyno": "Cyno type",
  "Minutos por puerta del cyno": "Cyno minutes per gate",
  "Minutos por puerta": "Minutes per gate",
  "puertas": "gates",
  "puertas del cyno": "cyno gates",
  "min": "min",
  // Plan, fase 3b: el salto intermedio.
  "Buscar intermedio": "Find an intermediate",
  "Otro…": "Other…",
  "Quitar intermedio": "Remove intermediate",
  "Sistema intermedio…": "Intermediate system…",
  "Fuera de alcance": "Out of range",
  "Intel en el camino del cyno": "Intel on the cyno's route",
  "La usan": "Used by",
  "No se pudieron leer las formas de viajar": "Could not read the ways of travelling",
  "No se pudieron leer las skills de salto de": "Could not read the jump skills of",
  "No se sabe dónde está": "Unknown location for",
  "Quién pone el cyno": "Who lights the cyno",
  "Quién salta": "Who jumps",
  "Sin «quién pone el cyno»: se supone que sale de donde el que salta (el origen).": "No “who lights the cyno”: assumed to start where the jumper does (the origin).",
  "Sin «quién salta»: se suponen Jump Drive Calibration y Jump Fuel Conservation a V, y sin fatiga.": "No “who jumps”: Jump Drive Calibration and Jump Fuel Conservation assumed at V, and no fatigue.",
  "acabas con": "you end with",
  "al": "ly",
  "al, y llegas a": "ly, and you reach",
  "alcance": "range",
  "de cooldown": "of cooldown",
  "de fatiga": "of fatigue",
  "el cyno": "the cyno",
  "falta el permiso de lectura; se calcula con cero.": "read permission missing; counted as zero.",
  "fatiga al empezar": "fatigue at start",
  "p. ej. blops con cyno covert": "e.g. blops with covert cyno",
  "se calcula con cero.": "counted as zero.",
  "se supone que el cyno sale de donde el que salta (el origen).": "the cyno is assumed to start where the jumper does (the origin).",
  "se suponen a V.": "assumed at V.",
  "sin ruta con los filtros actuales": "no route with the current filters",
  "sistemas de baja o nula": "low or null-sec systems",
  "suena el de": "sounds for",
  "suena: has salido hacia aquí": "sounds: you are on your way here",
  "tarde": "late",
  "tramos": "legs",
  "En tu camino a": "On your way to",
};

export function t(s: string, lang: Lang): string {
  return lang === "en" ? EN[s] ?? s : s;
}

// --- tr() global: idioma activo a nivel de módulo, para que CUALQUIER componente traduzca
// sin pasar props. App llama setLang(lang) en cada render; los componentes llaman tr("texto"). ---
let _lang: Lang = "es";
export function setLang(l: Lang) {
  _lang = l;
}
export function getLang(): Lang {
  return _lang;
}
export function tr(s: string): string {
  return t(s, _lang);
}
