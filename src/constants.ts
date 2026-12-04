// Constantes y tipos pequeños compartidos por la app (datos estáticos, sin lógica).

export type Tab =
  | "resumen"
  | "notas"
  | "pvp"
  | "actividad"
  | "rivales"
  | "vuelas"
  | "flotas"
  | "batallas"
  | "cazador"
  | "mapa"
  | "patrimonio"
  | "wallet"
  | "skills"
  | "assets"
  | "industria"
  | "pedidos"
  | "fabricacion"
  | "comercio"
  | "comercio_pnl"
  | "comercio_watch"
  | "comercio_contratos"
  | "rateo"
  | "abyssals"
  | "crab"
  | "wormholes"
  | "escalaciones"
  | "campanas"
  | "factional"
  | "mineria"
  | "contactos"
  | "planetologia"
  | "fiteos"
  | "bitacora"
  | "diario"
  | "freelance"
  | "logis"
  | "exploracion"
  | "exploracion_log"
  | "recon"
  | "lealtad"
  | "naves"
  | "inventario"
  | "social"
  | "ops";

// Navegación en grupos → subsecciones. `soon` = placeholder "Próximamente".
// `scopes` = habilitada si el personaje tiene ALGUNO de esos scopes (en global siempre habilitada).
export type NavSub = { key: Tab; label: string; scopes?: string[]; soon?: boolean };
// `typeId` opcional = icono real de EVE (images.evetech.net) para el grupo; si no, se usa `icon` (emoji).
// `imgSrc` opcional = imagen local propia (p.ej. retrato B&W) que prevalece sobre typeId/emoji.
export const NAV: { group: string; icon: string; typeId?: number; imgSrc?: string; subs: NavSub[] }[] = [
  {
    group: "Bitácora",
    icon: "📖",
    // «Chronologically Curious Blue Diary»: un diario de papel con cubierta azul. Es la traducción
    // literal de «Bitácora» y lo más parecido al 📖 que había antes, así que el cambio no
    // desorienta a quien ya conoce la app. Verificado publicado en el SDE 3457062.
    typeId: 62049,
    subs: [
      // Sin scopes: se genera del histórico local que Koru ya acumula. Es la landing por defecto.
      { key: "bitacora", label: "Logros" },
      // Diario: timeline de la historia jugada (hitos + corporationhistory público, sin scope).
      { key: "diario", label: "Diario" },
      // Trabajos por libre (Freelance) + Proyectos de corp — objetivos del EVE actual.
      {
        key: "freelance",
        label: "Trabajos y proyectos",
        scopes: ["esi-characters.read_freelance_jobs.v1", "esi-corporations.read_projects.v1"],
      },
      // Campañas militares (Cradle of War): rutas PÚBLICAS de ESI + definiciones del SDE.
      // Sin scope en fase 1; la contribución personal (esi.activity.char:read) llegará en fase 2.
      { key: "campanas", label: "Campañas" },
      // Reconstrucción (Fase C): minería/rateo/viaje del gamelog local (sin scopes). Al escanear.
      { key: "recon", label: "Reconstrucción" },
    ],
  },
  {
    group: "Patrimonio",
    icon: "💰",
    typeId: 44992, // PLEX
    subs: [
      { key: "patrimonio", label: "Patrimonio", scopes: ["esi-wallet.read_character_wallet.v1", "esi-assets.read_assets.v1"] },
      // Flujo de caja mensual por categoría (antes era el grupo "Resumen" de primer nivel).
      { key: "resumen", label: "Balance mensual", scopes: ["esi-wallet.read_character_wallet.v1"] },
      { key: "wallet", label: "Wallet", scopes: ["esi-wallet.read_character_wallet.v1"] },
      { key: "assets", label: "Assets", scopes: ["esi-assets.read_assets.v1"] },
    ],
  },
  {
    group: "Comercio",
    icon: "📈",
    // Antes iba el 1000 Aurum Token: Aurum es la moneda de la tienda NEX, no el mercado, y en el
    // juego nadie lo asocia a comerciar. El skillbook de Trade es la habilidad base de todo el que
    // compra y vende.
    typeId: 3443, // Trade (skillbook)
    subs: [
      { key: "comercio", label: "Órdenes", scopes: ["esi-markets.read_character_orders.v1"] },
      { key: "comercio_pnl", label: "Rentabilidad", scopes: ["esi-markets.read_character_orders.v1"] },
      { key: "comercio_watch", label: "Watchlist", scopes: ["esi-markets.read_character_orders.v1"] },
      // Contratos vive aquí y no en su propio grupo por decisión suya. Ojo al matiz que él mismo
      // apuntó: un courier es TRANSPORTE y un intercambio es comercio. Cuando exista el pilar de
      // Transporte, los courier se lucirán allí con su ISK/m³ — pero verlos ya es mejor que la
      // situación de hoy, que es no verlos en ningún sitio.
      { key: "comercio_contratos", label: "Contratos", scopes: ["esi-contracts.read_character_contracts.v1"] },
    ],
  },
  {
    group: "PvP",
    icon: "⚔️",
    typeId: 587, // Rifter
    subs: [
      { key: "pvp", label: "PvP", scopes: ["esi-killmails.read_killmails.v1"] },
      { key: "actividad", label: "Actividad", scopes: ["esi-killmails.read_killmails.v1"] },
      { key: "rivales", label: "Rivales", scopes: ["esi-killmails.read_killmails.v1"] },
      { key: "batallas", label: "Batallas", scopes: ["esi-killmails.read_killmails.v1"] },
      // Cazador: análisis de hostiles desde el intel local (no depende de scopes ESI).
      { key: "cazador", label: "Cazador" },
    ],
  },
  {
    group: "PvE",
    icon: "🛡️",
    typeId: 17248, // Dread Guristas Gold Tag (chapa de rateo)
    subs: [
      { key: "rateo", label: "Ingresos PvE", scopes: ["esi-wallet.read_character_wallet.v1"] },
      { key: "abyssals", label: "Abyssals", scopes: ["esi-wallet.read_character_wallet.v1"] },
      // CRAB: tracker manual de runs (sesión+cronómetro+loot), sin scope ESI — siempre habilitada.
      { key: "crab", label: "CRAB" },
      // Wormholes: el contenido PvE propio de los agujeros. Hoy, el Rampant Drone Fabricator
      // (planificador de Rampancy con la nave real de cada piloto + runs). El nombre es la
      // categoría y no el sitio a propósito —él no sabía qué era «Fabricador» al verlo en el menú—
      // y deja hueco a lo que venga (sleepers, etc.). Sin scope propio: usa poll_positions.
      { key: "wormholes", label: "Wormholes" },
      // Escalaciones: como CRAB, tracker manual sin scope. Lo que la hace distinta es el RELOJ:
      // caducan a las 24 h y una olvidada se pierde entera.
      { key: "escalaciones", label: "Escalaciones" },
      { key: "factional", label: "Factional", scopes: ["esi-characters.read_fw_stats.v1"] },
      // Misiones: LP por corp NPC + agentes con los que progresas (standings). Scope read_loyalty.
      { key: "lealtad", label: "Misiones", scopes: ["esi-characters.read_loyalty.v1"] },
    ],
  },
  {
    group: "Industria",
    icon: "🏭",
    typeId: 1230, // Veldspar (roca)
    subs: [
      { key: "mineria", label: "Minería", scopes: ["esi-industry.read_character_mining.v1"] },
      { key: "industria", label: "Industria", scopes: ["esi-industry.read_character_jobs.v1"] },
      // Pedidos (SPEC_PEDIDOS.md): qué te encargan, para quién y para cuándo, cruzado con tus planos
      // y tu stock. Sin scope propio: usa lo que ya sincronizan Industria y Assets.
      // La sección se LLAMA «Plan de producción» (30-11); la clave sigue siendo `pedidos` (rutas,
      // ajustes guardados) y dentro, cada encargo se sigue llamando pedido.
      { key: "pedidos", label: "Plan de producción" },
      // Fabricación (fase 1, 04-12): el plan NUEVO de lo que te encargan, por etapas, con el stock
      // bien leído (aquí · en una nave · en otra estación). Vive aparte de «Plan de producción»
      // mientras se construye: aquel no se toca hasta que este lo cubra entero. Sin scope propio:
      // sin el de assets, ese personaje sale en la franja ámbar, no como cero.
      { key: "fabricacion", label: "Fabricación" },
      { key: "planetologia", label: "Planetología", scopes: ["esi-planets.manage_planets.v1"] },
    ],
  },
  {
    group: "Personaje",
    icon: "👤",
    imgSrc: "/char-bw.svg", // retrato B&W propio
    subs: [
      { key: "skills", label: "Skills", scopes: ["esi-skills.read_skills.v1"] },
      { key: "contactos", label: "Contactos", scopes: ["esi-characters.read_contacts.v1"] },
      // Social: conversaciones privadas de los chatlogs locales — sin scope, como Cazador o CRAB.
      // Es el hermano hablado de «Con quién vuelas»: allí con quién VUELAS, aquí con quién HABLAS.
      { key: "social", label: "Social" },
      { key: "fiteos", label: "Fiteos" },
      // Notas y tareas: lo ÚNICO de Koru que escribe el jugador. Vive en Personaje
      // porque es suyo, no del juego — al lado de Social, que es el otro histórico propio.
      { key: "notas", label: "Notas" },
    ],
  },
  {
    // Transporte: su propio espacio desde el primer día. Es el «epicentro poco agradecido» —
    // enlaza industria, planetaria, minería y contratos—, y enterrarlo como pestaña de otra cosa
    // sería exactamente el error que la regla de la casa evita.
    group: "Transporte",
    icon: "🚚",
    typeId: 20185, // Charon (freighter): nadie duda de lo que significa
    subs: [
      // T2: qué naves tienes, dónde están y cuánto mueven DE VERDAD (base + tus skills).
      { key: "naves", label: "Tus naves", scopes: ["esi-assets.read_assets.v1"] },
      // T1b: la pregunta gemela — qué COSAS tienes y dónde, con sus m³. Con las dos sale T3.
      { key: "inventario", label: "Qué tienes y dónde", scopes: ["esi-assets.read_assets.v1"] },
    ],
  },
  {
    // FLOTAS: espacio propio desde el primer día, y por la regla de la casa — cada actividad con su
    // sección, sin enterrar features en pestañas de otra cosa. Aquí acaban las dos caras de la misma
    // pregunta: con quién has volado (deducido de los killmails, retroactivo) y con quién vuelas
    // AHORA (grabado mientras mandas, que es lo único que ve a los logi).
    group: "Flotas",
    icon: "🛰",
    // Skirmish Command Burst I (42530), verificado en market_types.json. Antes iba el skillbook
    // «Fleet Command» (24764) y RoGiz7 pidió algo más de flota: el Command Burst ES el módulo de
    // flota por excelencia. Skirmish y no Armor/Shield a propósito — elegir uno de esos sería
    // tomar partido en la guerra de doctrinas, mismo criterio que no elegir casco de facción.
    typeId: 42530,
    subs: [
      { key: "flotas", label: "Grabar una op", scopes: ["esi-fleets.read_fleet.v1"] },
      // El visor: la película de cada grabación. Sin scope — lee lo YA grabado en local.
      { key: "ops", label: "Tus ops" },
      { key: "vuelas", label: "Con quién vuelas", scopes: ["esi-killmails.read_killmails.v1"] },
    ],
  },
  {
    // Logis: su propio espacio (reparación remota del gamelog local). Grupo de un solo sub.
    group: "Logis",
    icon: "🏥",
    typeId: 11978, // Scimitar (nave de logi)
    subs: [{ key: "logis", label: "Logis" }],
  },
  {
    // Exploración: firmas y anomalías del escáner de sondas. Va aquí y NO en Ajustes (donde sí se
    // queda Ansiblex, que es casi configuración) porque las firmas CAMBIAN cada día — enterrarlas en
    // ajustes era poco intuitivo. De un vistazo: combate, minado, exploración y wormholes.
    group: "Exploración",
    icon: "📡",
    // OJO: el 30752 de antes era "Intact Hull Section" (salvage), no una sonda → icono roto (sin
    // variante en el image server). El bueno es la Sisters Core Scanner Probe 30488, que además ya
    // se renderiza en la Bitácora (medalla «Nómada»), así que es seguro. Reserva: emoji 📡.
    typeId: 30488, // Sisters Core Scanner Probe (sonda de exploración)
    subs: [
      // Pendientes: las firmas VIVAS del escáner (caducan en el downtime). Pegar → clasificar →
      // anotar → marcar «hecha».
      { key: "exploracion", label: "Pendientes" },
      // Histórico: lo que YA hiciste (permanente). Marcar una firma «hecha» la mueve aquí con su
      // botín y fecha. De aquí salen las estadísticas de exploración.
      { key: "exploracion_log", label: "Histórico" },
    ],
  },
];

export type MapOverlay =
  | "ubicacion"
  | "poi"
  | "pvp"
  | "security"
  | "soberania"
  | "fw"
  | "incursion"
  | "kills"
  | "jumps"
  | "assets"
  | "mineria"
  | "pi"
  | "standings"
  | "agentes"
  | "corps_npc"
  | "wormholes"
  | "firmas"
  | "mejoras"
  | "recorrido"
  | "intel";

export type Poi = { name: string; kind: "hub" | "historico" | "pvp"; note: string };

export const FEATURES = [
  { key: "core", label: "Set completo (recomendado)" },
  { key: "pvp", label: "PvP / killmails" },
  { key: "wallet", label: "Wallet" },
  { key: "skills", label: "Skills" },
  { key: "assets", label: "Assets / industria" },
  // R4: blueprints (ME/TE reales) + contratos. Grupo propio para concederlo suelto.
  { key: "industria", label: "Industria (blueprints y contratos)" },
  // Campañas Militares fase 2. La clave es "actividad" (el scope `esi.activity.char:read` es más
  // ancho que la feature), pero la etiqueta dice «Campañas militares» para no chocar con la
  // sección Actividad, que es otra cosa (actividad diaria y horas calientes).
  { key: "actividad", label: "Campañas militares (tu contribución)" },
  // Flotas. ⚠️ El comentario que había aquí decía «se concede suelto porque HOY no hay ninguna
  // sección que lo use», y llevaba desfasado desde la v0.46.0, que sacó el pilar entero. El scope
  // está en `core_v1()` desde el 2026-08-19: el grupo suelto se queda para quien quiera conceder
  // solo esto, no porque sea la vía normal.
  { key: "flota", label: "Flotas (con quién vuelas)" },
  { key: "location", label: "Ubicación (sistema actual)" },
  { key: "identity", label: "Solo identidad (0 scopes)" },
];

export const SCOPE = {
  pvp: "esi-killmails.read_killmails.v1",
  wallet: "esi-wallet.read_character_wallet.v1",
  skills: "esi-skills.read_skills.v1",
  assets: "esi-assets.read_assets.v1",
  jobs: "esi-industry.read_character_jobs.v1",
  mining: "esi-industry.read_character_mining.v1",
};

// Capacidades comprobables por personaje (scope representativo de cada sección).
// Sirve para avisar en la tarjeta si a un personaje le falta acceso a algo.
export const CAPS: { label: string; scope: string }[] = [
  { label: "PvP", scope: "esi-killmails.read_killmails.v1" },
  { label: "Wallet", scope: "esi-wallet.read_character_wallet.v1" },
  { label: "Skills", scope: "esi-skills.read_skills.v1" },
  { label: "Assets", scope: "esi-assets.read_assets.v1" },
  { label: "Comercio", scope: "esi-markets.read_character_orders.v1" },
  { label: "Planetología", scope: "esi-planets.manage_planets.v1" },
  { label: "Industria", scope: "esi-industry.read_character_jobs.v1" },
  { label: "Blueprints (ME/TE reales)", scope: "esi-characters.read_blueprints.v1" },
  { label: "Contratos", scope: "esi-contracts.read_character_contracts.v1" },
  { label: "Ubicación", scope: "esi-location.read_location.v1" },
  { label: "Estructuras (assets en citadels)", scope: "esi-universe.read_structures.v1" },
  { label: "Fatiga de salto", scope: "esi-characters.read_fatigue.v1" },
  { label: "Fittings (fiteos del juego)", scope: "esi-fittings.read_fittings.v1" },
  { label: "Medallas (Bitácora)", scope: "esi-characters.read_medals.v1" },
  { label: "Lealtad / LP (misiones)", scope: "esi-characters.read_loyalty.v1" },
  { label: "Trabajos por libre", scope: "esi-characters.read_freelance_jobs.v1" },
  { label: "Proyectos de corp", scope: "esi-corporations.read_projects.v1" },
  { label: "Campañas militares (tu contribución)", scope: "esi.activity.char:read" },
];

export const KM_LIMIT = 50;
export const AUTO_SYNC_MS = 30 * 60 * 1000; // auto-sync cada 30 min
/** Sondeo de posición de los personajes conectados. Corto a propósito: de él dependen los saltos
 *  del intel y el aviso flotante, y un salto deja de importar en menos de un minuto. */
export const POSITION_POLL_MS = 30 * 1000;

export const TABS: { key: Tab; label: string; enabled: (s: string[]) => boolean }[] = [
  { key: "pvp", label: "PvP", enabled: (s) => s.includes(SCOPE.pvp) },
  { key: "rivales", label: "Rivales", enabled: (s) => s.includes(SCOPE.pvp) },
  { key: "batallas", label: "Batallas", enabled: (s) => s.includes(SCOPE.pvp) },
  { key: "patrimonio", label: "Patrimonio", enabled: (s) => s.includes(SCOPE.wallet) || s.includes(SCOPE.assets) },
  { key: "wallet", label: "Wallet", enabled: (s) => s.includes(SCOPE.wallet) },
  { key: "skills", label: "Skills", enabled: (s) => s.includes(SCOPE.skills) },
  { key: "assets", label: "Assets", enabled: (s) => s.includes(SCOPE.assets) },
  {
    key: "industria",
    label: "Industria",
    enabled: (s) => s.includes(SCOPE.jobs) || s.includes(SCOPE.mining),
  },
];

// Título + subtítulo por sección (header consistente del stage)
export const TAB_HEAD: Record<Tab, { title: string; subtitle: string }> = {
  resumen: { title: "Balance mensual", subtitle: "Balance del mes, ingresos y gastos por categoría" },
  mapa: { title: "Mapa", subtitle: "New Eden con overlays de actividad, assets y soberanía" },
  pvp: { title: "PvP", subtitle: "Killmails, eficacia ISK y actividad de combate" },
  actividad: { title: "Actividad", subtitle: "Actividad diaria y horas calientes (UTC EVE)" },
  rivales: { title: "Rivales", subtitle: "A quién matas y quién te mata (por personaje y corp)" },
  vuelas: { title: "Con quién vuelas", subtitle: "Quién aparece contigo en tus kills, y en bandas de cuántos" },
  flotas: { title: "Flotas", subtitle: "Graba la composición y el movimiento de la flota que mandas" },
  batallas: { title: "Batallas", subtitle: "Concentraciones de killmails por sistema y momento" },
  cazador: { title: "Cazador", subtitle: "Fichas de hostiles del intel: horas activas, sistemas, naves y rastro" },
  patrimonio: { title: "Patrimonio", subtitle: "Líquido + valor de assets y su evolución en el tiempo" },
  wallet: { title: "Wallet", subtitle: "Balance, ingresos, gastos y movimientos recientes" },
  skills: { title: "Skills", subtitle: "SP totales y cola de entrenamiento" },
  assets: { title: "Assets", subtitle: "Inventario, tipos y valor estimado de mercado" },
  industria: { title: "Industria", subtitle: "Trabajos activos y registro de minería" },
  pedidos: {
    title: "Plan de producción",
    subtitle: "Lo que te encargan, para quién y para cuándo — qué puedes empezar ya y qué te falta",
  },
  fabricacion: {
    title: "Fabricación",
    subtitle: "Lo que te encargan, pieza a pieza: qué tienes, dónde está, qué hay que lanzar y qué falta",
  },
  mineria: { title: "Minería", subtitle: "Mineral extraído, valor estimado y por sistema" },
  bitacora: {
    title: "Bitácora",
    subtitle: "Tus logros y retos personales, generados de tu propia historia",
  },
  diario: {
    title: "Diario",
    subtitle: "La historia jugada: tus hitos y tu trayectoria de corporaciones en el tiempo",
  },
  freelance: {
    title: "Trabajos y proyectos",
    subtitle: "Freelance Jobs + Proyectos de corporación en los que participas — el sucesor de las Opportunities",
  },
  logis: {
    title: "Logis",
    subtitle: "Reparación remota (dada y recibida) reconstruida de tu histórico de combate local",
  },
  exploracion: {
    title: "Exploración — Pendientes",
    subtitle: "Tus firmas VIVAS del escáner por sistema: combate, minado, exploración y wormholes. Pega el escaneo, anota los agujeros y marca «hecha» lo que corras",
  },
  exploracion_log: {
    title: "Exploración — Histórico",
    subtitle: "Lo que YA exploraste: sitios completados con su botín y fecha. Permanente (no caduca en el downtime) y con estadísticas de tu exploración",
  },
  recon: {
    title: "Reconstrucción",
    subtitle: "Minería, rateo y viaje reconstruidos de tu histórico de gamelog local (años que ESI no guarda)",
  },
  lealtad: {
    title: "Misiones",
    subtitle: "Tu LP por corporación NPC y los agentes con los que progresas (standing)",
  },
  naves: {
    title: "Tus naves",
    subtitle: "Qué naves tienes, dónde está cada una y cuánto mueve de verdad con tus skills",
  },
  inventario: {
    title: "Qué tienes y dónde",
    subtitle: "Tus cosas repartidas por New Eden, con los m³ que costaría moverlas",
  },
  comercio: { title: "Comercio", subtitle: "Tus órdenes abiertas: competencia, % vendido y vencimiento" },
  comercio_pnl: { title: "Rentabilidad (P&L)", subtitle: "Beneficio realizado de tu trading (coste medio ponderado)" },
  comercio_watch: { title: "Watchlist de mercado", subtitle: "Precios, spread y libro por hub · arbitraje entre hubs · buscador de oportunidades" },
  comercio_contratos: { title: "Contratos", subtitle: "Tus contratos de los últimos 30 días · courier, intercambio, subasta y préstamo" },
  rateo: { title: "Ingresos PvE", subtitle: "Ingresos por bounties (PvE)" },
  abyssals: { title: "Abyssals", subtitle: "Sesiones cronometradas + estimación por filamentos" },
  escalaciones: {
    title: "Escalaciones",
    subtitle: "Caducan a las 24 h. Apúntalas y Koru te avisa antes de que se pierdan",
  },
  crab: { title: "CRAB", subtitle: "Sesiones cronometradas de CONCORD Rogue Analysis Beacon (ISK/hora, tasa de muerte, P&L)" },
  wormholes: { title: "Wormholes", subtitle: "Contenido de los agujeros de gusano. Hoy: el Rampant Drone Fabricator — qué nivel de amenaza te espera con la flota que llevas, y tus runs" },
  campanas: { title: "Campañas", subtitle: "Las campañas militares de Nueva Eden: progreso en vivo, objetivos y recompensas" },
  factional: { title: "Factional", subtitle: "Tu participación en la Guerra de Facciones" },
  planetologia: { title: "Planetología", subtitle: "Tus colonias y extractores (PI)" },
  contactos: { title: "Contactos", subtitle: "Tus contactos y standings con NPC" },
  fiteos: { title: "Fiteos", subtitle: "Tus fits guardados (importados por EFT)" },
  notas: {
    title: "Notas y tareas",
    subtitle: "Lo que te has apuntado, y lo que Koru te va a recordar solo cuando toque",
  },
  social: {
    title: "Social",
    subtitle: "Tus conversaciones privadas, reconstruidas de los chatlogs — el histórico que el juego escribe y no enseña",
  },
  ops: {
    title: "Tus ops",
    subtitle: "La película de cada flota que grabaste: quién fue, qué pasó y cuándo",
  },
};

// Facciones de la Guerra de Facciones (los 4 imperios). Color + nombre por faction_id.
export const FW_FACTIONS: Record<number, { name: string; color: string }> = {
  500001: { name: "Estado Caldari", color: "#4a90d9" },
  500002: { name: "República Minmatar", color: "#c0392b" },
  500003: { name: "Imperio Amarr", color: "#d4af37" },
  500004: { name: "Federación Gallente", color: "#2ecc71" },
};

// Lugares notables (POI). Se buscan por NOMBRE en neweden.json (sin hardcodear IDs);
// si un nombre no existe en el SDE, simplemente no se dibuja (sin romper nada).
export const POIS: Poi[] = [
  { name: "Jita", kind: "hub", note: "Mayor hub comercial (Caldari)" },
  { name: "Amarr", kind: "hub", note: "Hub comercial del Imperio Amarr" },
  { name: "Dodixie", kind: "hub", note: "Hub comercial Gallente" },
  { name: "Rens", kind: "hub", note: "Hub comercial Minmatar" },
  { name: "Hek", kind: "hub", note: "Hub comercial Minmatar" },
  { name: "Yulai", kind: "historico", note: "Antiguo hub universal; corazón histórico" },
  { name: "New Caldari", kind: "historico", note: "Sistema natal Caldari (Caldari Prime)" },
  { name: "Tama", kind: "pvp", note: "Lowsec célebre de PvP (frontera Caldari/Gallente)" },
  { name: "Rancer", kind: "pvp", note: "Famoso por las emboscadas en su ruta" },
  { name: "Old Man Star", kind: "pvp", note: "Icono de la Guerra de Facciones (lowsec)" },
];

// Sub-filtros desplegables por capa (estilo mapa oficial). Solo las capas que aquí aparecen
// muestran desplegable; el valor "all" = sin filtrar.
export const SUBFILTERS: Partial<Record<MapOverlay, { v: string; l: string }[]>> = {
  // Ventana del recorrido. No hay «todo»: el rastro solo existe desde que Koru sondea posiciones,
  // y ofrecer «siempre» prometería un histórico que no tenemos.
  recorrido: [
    { v: "1", l: "1 h" },
    { v: "6", l: "6 h" },
    { v: "24", l: "24 h" },
    { v: "168", l: "7 d" },
  ],
  soberania: [
    { v: "all", l: "Todos" },
    { v: "alliance", l: "Alianzas" },
    { v: "faction", l: "Facciones" },
  ],
  fw: [
    { v: "all", l: "Todos" },
    { v: "500003", l: "Amarr" },
    { v: "500001", l: "Caldari" },
    { v: "500004", l: "Gallente" },
    { v: "500002", l: "Minmatar" },
  ],
  poi: [
    { v: "all", l: "Todos" },
    { v: "hub", l: "Hubs" },
    { v: "historico", l: "Históricos" },
    { v: "pvp", l: "PvP" },
  ],
  // Mejoras de soberanía: la pregunta real es «¿dónde se ratea?» o «¿dónde hay zydrine?».
  mejoras: [
    { v: "all", l: "Todas" },
    { v: "combate", l: "Combate" },
    { v: "mineral", l: "Mineral" },
    { v: "efecto", l: "Efectos" },
    { v: "otros", l: "Otras" },
  ],
};

// Categorías para agrupar las capas del mapa en desplegables (evita la fila enorme de iconos).
export type OverlayCat = "tu" | "universo" | "vivo";
// `typeId` = icono REAL de EVE (Image Server). Los emojis se quedan solo de reserva: si la imagen no
// carga, o si Windows no tiene ese emoji en la fuente, algo tiene que salir. Los typeID están
// verificados contra `public/market_types.json`, nunca de memoria.
export const OVERLAY_CATS: { key: OverlayCat; label: string; icon: string; typeId?: number }[] = [
  // «Tú» es el único que NO lleva typeId a propósito: el mapa le pone TU RETRATO, que es lo más
  // literal que puede haber. Ver `map.tsx`, donde se resuelve con el personaje activo.
  { key: "tu", label: "Tú", icon: "👤" },
  // «Universo» tampoco lleva typeId: el mapa le pone el ICONO DE KORU. Probé antes con Astrometrics
  // (3412) y se quedaba en un pergamino soso — el problema de fondo es que ningún objeto del juego
  // significa «todo New Eden». El de la app sí: este mapa es la mirada de Koru sobre la galaxia, y
  // deja la pareja bien repartida — tu cara = tú, la marca de Koru = todo lo demás.
  { key: "universo", label: "Universo", icon: "🌌" },
  { key: "vivo", label: "En vivo", icon: "📡", typeId: 1973 }, // Sensor Booster I: lo que está pasando ahora
];

// `typeId` opcional = icono real de EVE (images.evetech.net) para la capa; si no, se usa el emoji `icon`.
export const OVERLAYS: { key: MapOverlay; label: string; short: string; icon: string; typeId?: number; factionId?: number; cat: OverlayCat }[] = [
  { key: "ubicacion", label: "Ubicación", short: "Ubicación", icon: "📍", typeId: 670, cat: "tu" }, // Capsule
  { key: "pvp", label: "Tu PvP", short: "Tu PvP", icon: "⚔️", typeId: 587, cat: "tu" }, // Rifter
  { key: "assets", label: "Tus assets", short: "Assets", icon: "📦", typeId: 17366, cat: "tu" }, // Station Container
  { key: "mineria", label: "Tu minería", short: "Minería", icon: "⛏️", typeId: 1230, cat: "tu" }, // Veldspar
  { key: "pi", label: "Tu PI (colonias)", short: "PI", icon: "🪐", cat: "tu" }, // salud de extractores por sistema
  { key: "recorrido", label: "Tu recorrido", short: "Recorrido", icon: "🧭", typeId: 21096, cat: "tu" },
  { key: "standings", label: "Standings NPC", short: "Standings", icon: "🤝", cat: "tu" },
  { key: "agentes", label: "Tus agentes", short: "Agentes", icon: "🧑‍✈️", cat: "tu" },
  { key: "corps_npc", label: "Mis corps NPC (LP)", short: "Corps NPC", icon: "🏢", cat: "tu" },
  { key: "poi", label: "Lugares notables", short: "Lugares", icon: "🏛️", typeId: 35832, cat: "universo" }, // Astrahus
  { key: "security", label: "Seguridad", short: "Seguridad", icon: "🛡️", typeId: 2046, cat: "universo" }, // Damage Control I
  { key: "soberania", label: "Soberanía", short: "Soberanía", icon: "👑", typeId: 32458, cat: "universo" }, // Sovereignty Hub
  { key: "fw", label: "Guerra de facciones", short: "Facciones", icon: "◎", typeId: 17841, cat: "universo" }, // Federation Navy Comet
  // ★ Mejoras de soberanía (Equinox) que declara la alianza en Ajustes (2026-09-22): ESI no las
  // publica. Icono: Major Threat Detection Array 3, la mejora que más decide dónde se ratea.
  { key: "mejoras", label: "Mejoras de soberanía (alianza)", short: "Mejoras", icon: "🏗️", typeId: 82498, cat: "universo" },
  { key: "kills", label: "Kills última hora", short: "Kills 1h", icon: "💥", typeId: 484, cat: "vivo" }, // 125mm Gatling AutoCannon I
  { key: "jumps", label: "Jumps última hora", short: "Jumps 1h", icon: "➿", typeId: 21096, cat: "vivo" }, // Cynosural Field Generator I
  // Filamento triglaviano: icono rojo incandescente, imposible de confundir con el resto de la
  // barra. Era el requisito de RoGiz7 — el 🚨 llamaba la atención y eso no se podía perder.
  { key: "intel", label: "Intel en vivo (chat)", short: "Intel", icon: "🚨", typeId: 56071, cat: "vivo" },
  // El ESCUDO de Sansha's Nation (500019), no un objeto: una incursión no es una cosa, es ELLOS.
  // Mismo ID que el tema pirata de `themePicker.tsx`.
  { key: "incursion", label: "Incursiones (Sansha)", short: "Incursiones", icon: "🌀", factionId: 500019, cat: "vivo" },
  { key: "wormholes", label: "Wormholes Thera/Turnur", short: "Wormholes", icon: "🕳️", cat: "vivo" },
  // La flota en vivo NO es una capa: se pinta SOBRE cualquier capa mientras hay op grabándose
  // (anillos verdes, patrón de los saltos calientes de la ruta) y tiene su pestaña en la tarjeta
  // derecha. Fue capa un commit (1f9ccda) y RoGiz7 lo corrigió al verla: competía con el intel,
  // que es justo al lado de quien quieres verla.
  { key: "firmas", label: "Firmas escaneadas (tuyas)", short: "Firmas", icon: "📡", typeId: 30488, cat: "vivo" }, // Sisters Core Scanner Probe
];
