// Tipos de datos compartidos (formas que devuelve el backend / SDE). Solo tipos, sin lógica.

export type Character = {
  character_id: number;
  name: string;
  scopes: string[];
  last_sync: string | null;
  /** Token retirado a propósito (paso 1 de cerrar sesión): conserva su histórico y no sincroniza. */
  sin_acceso: boolean;
};
export type LoginOutcome = { character_id: number; character_name: string; scopes: string[] };
export type CharacterCard = {
  character_id: number;
  name: string;
  corporation_id: number | null;
  corporation_name: string | null;
  alliance_id: number | null;
  alliance_name: string | null;
  system_id: number | null;
  system_name: string | null;
  ship_type_id: number | null;
  ship_type_name: string | null;
  ship_name: string | null;
  /** ¿Conectado AHORA? `null` = no se pudo saber (sin scope o falló). Ver commands.rs. */
  online: boolean | null;
  scopes: string[];
  /** ¿Contestó `/characters/{id}/`? `false` = no se sabe su corporación ni su alianza (no es «no
   *  tiene»): `fusionarRefresh` conserva las de antes. Ver commands.rs. */
  publica_confirmada: boolean;
};

/** Por qué la capa Ubicación del mapa no sitúa a nadie. Existe porque el cartel NO puede elegir
 *  una causa sin comprobarla: decir «falta el permiso» cuando el piloto solo estaba desconectado
 *  costó dos rondas de diagnóstico. Ver koru-ubicacion-vacia-tras-actualizar. */
export type UbicacionMotivo =
  /** Hay al menos un personaje situado: no hay nada que explicar. */
  | "ok"
  /** Todavía no hay tarjetas: `get_character_cards` es caro y solo corre al arrancar y al loguear. */
  | "cargando"
  /** Ninguno tiene `esi-location.read_location.v1`. Es lo ÚNICO que el cartel viejo afirmaba. */
  | "sin-scope"
  /** Tienen el permiso, pero EVE dice que no están conectados. `poll_positions` no los sitúa a
   *  propósito: dibujarlos sería pintar a un piloto dormido en un sistema toda la noche. */
  | "desconectados"
  /** Permiso sí, desconexión no, y aún así sin posición: ESI todavía no la ha dado. */
  | "sin-posicion";

export type NameCount = { id: number; count: number; name: string | null; region: string | null };
/// Punto de serie semanal por entidad (nave/sistema) para las líneas de "tops" de PvP.
export type TopSeriesPoint = {
  week: string;
  date: string;
  id: number;
  count: number;
  name: string | null;
};
export type TopKill = {
  killmail_id: number;
  isk_value: number | null;
  system_id: number | null;
  system_name: string | null;
  victim_ship_id: number | null;
  victim_ship_name: string | null;
  killed_at: string | null;
};
export type KillmailRow = {
  killmail_id: number;
  is_loss: boolean;
  ship_type_id: number | null;
  victim_ship_id: number | null;
  system_id: number | null;
  isk_value: number | null;
  killed_at: string | null;
  solo: boolean;
  char_damage: number | null;
  final_blow: boolean;
  top_damage: boolean;
  ship_name: string | null;
  victim_ship_name: string | null;
  system_name: string | null;
};
export type PvpStats = {
  kills: number;
  losses: number;
  isk_destroyed: number;
  isk_lost: number;
  solo_kills: number;
  final_blows: number;
  top_damage_kills: number;
  efficiency: number;
  top_ships: NameCount[];
  top_systems: NameCount[];
  top_expensive: TopKill[];
  recent: KillmailRow[];
};

export type RefTypeSum = { ref_type: string; total: number };
export type JournalRow = {
  id: number;
  date: string | null;
  ref_type: string | null;
  amount: number | null;
  balance: number | null;
  description: string | null;
};
export type WalletStats = {
  income: number;
  expense: number;
  net: number;
  entries: number;
  top_income: RefTypeSum[];
  top_expense: RefTypeSum[];
  recent: JournalRow[];
};
export type WalletView = { balance: number; stats: WalletStats };
export type WalletTrendPoint = { month: string; income: number; expense: number };
export type WalletDay = { date: string; income: number; expense: number };
export type WalletCatDay = { cat: string; date: string; net: number };
export type WalletCharDay = { character_id: number; date: string; net: number };
export type WalletSeries = {
  daily: WalletDay[];
  by_cat: WalletCatDay[];
  by_char: WalletCharDay[];
};

export type NetworthPoint = { date: string; liquid: number; asset_value: number; total: number };
export type NetworthView = {
  liquid: number;
  asset_value: number;
  total: number;
  series: NetworthPoint[];
  prices_loaded: number;
};

export type QueueItem = {
  skill_id: number;
  finished_level: number;
  finish_date: string | null;
  queue_position: number;
  skill_name: string | null;
  /** Lo que permite MEDIR el ritmo real (SP/min) en vez de estimarlo por atributos: el servidor
   *  ya ha hecho la cuenta, y su cuenta lleva dentro implantes y boosters. Opcionales porque no
   *  damos por hecho que ESI los mande; si faltan, se estima y se dice que es una estimación. */
  start_date?: string | null;
  level_start_sp?: number | null;
  level_end_sp?: number | null;
  training_start_sp?: number | null;
};
export type SkillsSummary = {
  total_sp: number;
  unallocated_sp: number;
  skill_count: number;
  queue: QueueItem[];
};
// Línea de intel parseada de un log de chat del juego.
export type IntelLine = {
  ts_ms: number;
  channel: string;
  author: string;
  message: string;
};

// Una entrada del HISTÓRICO de exploración: una firma que marcaste como "hecha". Permanente (no
// caduca en el downtime), con identidad `id` propia. system_name/kind/name son snapshot congelado.
// Espejo de db::ExplorationLogRow. Ver koru-desktop-EXPLORACION_HISTORICO_diseno.md.
export type ExplorationLogRow = {
  id: number;
  system_id: number;
  system_name: string;
  sig_id: string | null;
  kind: string;
  name: string;
  scanned_at: string | null;
  entered_at: string | null;
  done_at: string;
  loot_isk: number | null;
  loot_note: string | null;
  note: string | null;
  character_id: number | null;
};

// Run cronometrada de actividad (abisales por filamento, CRAB…): sesión con tiempo → ISK/hora,
// tasa de muerte y P&L honesto. Espejo de la tabla activity_runs / comandos run_*.
export type ActivityRun = {
  id: number;
  activity: string; // "abyssal" | "crab" | "escalacion" | "fabricator"
  variant_id: number | null; // typeID del filamento / beacon
  variant_name: string;
  tier: string | null;
  weather: string | null;
  system_id: number | null;
  system_name: string;
  ship_type_id: number | null;
  started_at: string;
  ended_at: string | null; // null = sesión abierta en curso
  outcome: string; // "open" | "done" | "died" | "aborted"
  loot_isk: number | null;
  loot_note: string | null;
  ship_loss_isk: number | null;
  note: string | null;
  /** Quien REGISTRÓ la run. Con multibox ya no implica que la volara: los que vuelan van en `chars`. */
  character_id: number | null;
  /** Coste de entrada (filamento/baliza) congelado al iniciar. `null` = no declarado. */
  entry_cost: number | null;
  /** Unidades (filamentos/balizas) que componen ese coste. `null` en runs anteriores al
   *  2026-08-13, cuando Koru daba por hecho que siempre era una. */
  entry_units: number | null;
  /** Fabricador: hasta qué oleada se llegó (1-100). `null` en las demás actividades. */
  waves?: number | null;
  /** Fabricador: la Rampancy prevista al entrar. `null` en las demás. */
  rampancy?: number | null;
  /** Participantes (multibox). Vacío = run de un solo piloto, como toda la vida. */
  chars: RunChar[];
};

/** Un personaje que corrió una run. El botín se reparte a partes iguales entre los participantes,
 *  pero la nave perdida es de quien la perdió: así el alt que muere mucho sale en rojo aunque el
 *  conjunto gane dinero — que es justo el dato que hace cambiar un fiteo. */
export type RunChar = {
  character_id: number;
  outcome: string; // "ok" | "dead" | "bail"
  ship_type_id: number | null;
  lost_value: number;
};

// Military Campaigns (rutas públicas de ESI; IDs = UUID, por eso string). Shapes verificados
// contra pegados reales (2026-08-04). Las definiciones (textos/recompensas) van aparte, del SDE.
export type MilitaryCampaign = { id: string; state: string; progress: number };
export type CampaignParticipants = { total: number; committed: number; contributors: number };
export type CampaignObjective = {
  id: string;
  state: string;
  progress: number;
  participants: CampaignParticipants;
  started: string | null;
  last_modified: string | null;
};
// Fase 2: TU participación por personaje (scope esi.activity.char:read).
// Nombres tal cual los sirve ESI: `contributed` e `is_committed` (ojo, no "contribution"/"committed").
export type MyCampaignParticipation = {
  character_id: number;
  objective_id: string;
  campaign_id: string;
  contributed: number;
  is_committed: boolean;
  last_modified: string | null;
};

// Conexión de wormhole pública de eve-scout (Thera/Turnur ↔ k-space).
export type WhConn = {
  system_id: number;
  system_name: string;
  hub: string;
  wh_type: string;
  max_ship_size: string;
  remaining_hours: number;
};

// Fiteo local guardado (importado por EFT).
export type FitModule = { type_id: number; name: string; qty: number; fitted: boolean };
export type Fit = {
  id: number;
  name: string;
  ship_type_id: number;
  ship_name: string;
  modules: FitModule[];
  created_at: string;
};

// Nave capaz de saltar (datos del SDE en public/jumpships.json).
export type JumpShip = {
  id: number; // type_id (para cruzar con assets propios)
  name: string;
  group: string; // clase: Dreadnought, Carrier, Jump Freighter…
  range: number; // rango base en LY (skill 0)
  fuelPerLy: number; // isótopos por LY
  isotope: string; // nombre del isótopo (combustible)
  /** Atributo 1971 del SDE: multiplica la distancia antes del cooldown y la fatiga. 1 = sin rebaja;
   *  Black Ops 0,25; Jump Freighter y Rorqual 0,1. Lo pone `extract_jumpships.py`, siempre. */
  fatMult: number;
};
export type AttrView = {
  charisma: number;
  intelligence: number;
  memory: number;
  perception: number;
  willpower: number;
  bonus_remaps: number | null;
  last_remap_date: string | null;
};
export type ImplantView = { type_id: number; name: string | null };
export type CharacterDetail = {
  birthday: string | null;
  gender: string | null;
  security_status: number | null;
  bio: string | null;
  attributes: AttrView | null;
  implants: ImplantView[];
  jump_clones: number;
  clone_implants: number;
  home_location_id: number | null;
  achievement_score: number | null;
  title_id: string | null;
};
export type CharTraining = {
  character_id: number;
  character_name: string;
  skill_id: number | null;
  skill_name: string | null;
  finished_level: number;
  finish_date: string | null;
};
export type GlobalSkills = {
  total_sp: number;
  unallocated_sp: number;
  skill_count: number;
  character_count: number;
  training: CharTraining[];
};

/** Familia del top de assets. La decide el RUST y viaja en el dato: si cada lado tuviera su propia
 *  tabla de categorías, el día que se añada una las dos divergirían y una columna perdería cosas. */
export type AssetFamily = "Naves" | "Materiales" | "Items";
export type TypeValue = {
  family: AssetFamily;
  type_id: number;
  qty: number;
  value: number;
  category: string;
  name: string | null;
};
export type AssetsSummary = {
  stacks: number;
  distinct_types: number;
  total_units: number;
  est_value: number;
  est_value_clean: number;
  top_value: TypeValue[];
  top_types: NameCount[];
};
export type AssetDetail = {
  type_id: number;
  type_name: string | null;
  quantity: number;
  system_id: number;
  system_name: string | null;
  /** Ubicación RAÍZ del stack (estación/estructura/sistema): casa con facility.structure_id. */
  location_id: number;
  location_name: string;
  container: string | null;
  container_id: number;
  container_type_id: number;
  slot: string;
  category: string;
};
export type JobView = {
  job_id: number;
  activity: string;
  runs: number;
  status: string | null;
  blueprint_name: string | null;
  product_name: string | null;
  end_date: string | null;
  character: string | null;
};
export type MiningRow = {
  date: string | null;
  system_id: number | null;
  type_id: number;
  type_name: string | null;
  quantity: number;
};
export type MiningSummary = {
  total_units: number;
  entries: number;
  top_ores: NameCount[];
  recent: MiningRow[];
};
export type MineDay = { date: string; value: number; units: number };
export type MineDimDay = { id: number; date: string; value: number; units: number };
export type MiningSeries = {
  total_value: number;
  total_units: number;
  daily: MineDay[];
  daily_by_system: MineDimDay[];
  daily_by_char: MineDimDay[];
  daily_by_ore: MineDimDay[];
  ore_names: [number, string][];
};
export type SysActivity = {
  system_id: number;
  kills: number;
  losses: number;
  isk: number;
};
export type Battle = {
  system_id: number;
  system_name: string | null;
  start: string;
  slug: string;
  kills: number;
  losses: number;
  isk: number;
  total: number;
};
export type PvpTrendPoint = {
  date: string;
  kills: number;
  losses: number;
  isk_destroyed: number;
  isk_lost: number;
};
export type RivalEntry = { id: number; name: string | null; count: number };
export type Rivals = {
  you_kill_chars: RivalEntry[];
  you_kill_corps: RivalEntry[];
  kills_you_chars: RivalEntry[];
  kills_you_corps: RivalEntry[];
};
/** Con quién vuelas: deducido de los ATACANTES de tus kills, no de `/fleets/` (que solo lee el FC).
 *  `kills_banda` son los que ocurrieron con pocos atacantes — la diferencia entre un compañero de
 *  vuelo y alguien que estaba en el mismo blob. */
export type Wingmate = {
  character_id: number;
  name: string | null;
  corporation_id: number | null;
  alliance_id: number | null;
  kills: number;
  kills_banda: number;
  /** Días DISTINTOS en que volasteis juntos. 227 kills en un día es una op enorme donde coincidisteis;
   *  40 kills en 18 días es un compañero de vuelo. */
  dias: number;
  ship_type_id: number | null;
  ship_name: string | null;
  /** Con qué ibas TÚ en esos mismos kills. Al lado de la suya, la pareja cuenta el papel de cada
   *  uno: «él en Guardian y tú en Ferox» no es lo mismo que «los dos en Maledictions». */
  mi_ship_type_id: number | null;
  mi_ship_name: string | null;
  first_seen: string | null;
  last_seen: string | null;
};
export type Wingmates = {
  mates: Wingmate[];
  /** Compañeros distintos EN TOTAL. `mates` viene recortado al top: contar sus filas daría el
   *  tamaño de la tabla disfrazado de dato. */
  total_mates: number;
  kills_mirados: number;
  kills_solo: number;
  /** Ceguera: antes de esta fecha no es que volaras solo, es que no hay killmails guardados. */
  desde: string | null;
  banda_pequena: number;
  /** Kills tuyos que la ventana dejó fuera. Se enseña: acotar a un año no puede leerse como
   *  «solo has hecho tantos kills en tu vida». */
  kills_fuera: number;
};
// New Eden desde el SDE local (public/neweden.json)
/** Una fila del libro de viajes (`get_haul_ledger`, T1 del pilar de transporte). */
export type HaulRow = {
  contract_id: number;
  character_id: number;
  kind: string | null;
  status: string | null;
  title: string | null;
  issuer: string | null;
  acceptor: string | null;
  start_location_id: number | null;
  end_location_id: number | null;
  volume: number | null;
  reward: number | null;
  collateral: number | null;
  /** El precio de un intercambio. NO es lo mismo que `reward` y no se suman. */
  price: number | null;
  /** ISK por m³. La métrica honesta simple; la buena (por m³ y salto, con riesgo) llega en T4. */
  isk_por_m3: number | null;
  /** Horas entre aceptar y completar. Solo si están LAS DOS fechas. */
  horas_entrega: number | null;
  date_issued: string | null;
  date_completed: string | null;
  /** Cuándo caduca si nadie lo acepta: es lo que separa lo VIVO del histórico. */
  date_expired: string | null;
  /** A quién va dirigido (un contrato privado lleva destinatario). */
  assignee: string | null;
  for_corporation: boolean;
  availability: string | null;
  /** Cuándo lo vio Koru por primera vez → «nuevos desde tu última visita». La fecha de emisión no
   *  sirve: un contrato viejo puede aparecer hoy en tu ventana de ESI. */
  first_seen: string | null;
  /** Origen y destino con nombre. Un id de estación no le dice nada a nadie. */
  start_name: string | null;
  end_name: string | null;
  start_system: number | null;
  end_system: number | null;
};
export type HaulLedger = {
  rows: HaulRow[];
  total: number;
  /** Antes de esta fecha no es que no movieras nada: es que Koru no miraba. */
  since: string | null;
};

export type NeSystem = {
  id: number;
  n: string;
  x: number;
  y: number;
  s: number;
  r: number;
  c: number;
  gx: number;
  gy: number;
  gz: number;
};
export type NewEden = {
  systems: NeSystem[];
  jumps: [number, number][];
  regions: { id: number; n: string }[];
  constellations: { id: number; n: string }[];
};
export type SystemKills = { system_id: number; ship_kills: number; pod_kills: number; npc_kills: number };
export type SystemJumps = { system_id: number; ship_jumps: number };
export type AssetSystem = { system_id: number; count: number };
/** Estado REAL del vigilante de intel (get_intel_status). El badge NO puede salir del interruptor
 *  del frontend: un intel muerto y uno en calma se veían igual ("Activo · 0 sistemas") y eso nos
 *  costó dos diagnósticos falsos. Si el intel se cae, tiene que gritar. */
export type IntelStatus = {
  collecting: boolean;
  idle_reason: string | null;
  last_error: string | null;
  lines: number;
  files: number;
  last_tick_ms: number;
  /** Sistemas en el grafo del vigilante. 0 = las alertas son imposibles aunque el feed entre. */
  graph_systems: number;
};
/** Un blueprint tuyo con sus ME/TE REALES (F1a, scope read_blueprints).
 *  `quantity`: -1 = BPO · -2 = BPC · >0 = pila de BPCs. `runs`: -1 = BPO (infinitas). */
export type Blueprint = {
  type_id: number;
  name: string | null;
  me: number;
  te: number;
  runs: number;
  quantity: number;
  location_id: number;
  character: string | null;
};
/** Estructura de jugador conocida (sale de tus assets/jobs y se resuelve en ESI). `type_id` es la
 *  llave para saber sus bonos de industria en el SDE: un Sotiyo no boinifica como un Raitaru. */
export type Structure = {
  id: number;
  name: string | null;
  system_id: number;
  type_id: number | null;
};
/** Una colonia para el panel del mapa (status resumido al clicar un sistema en la capa de PI). */
export type PiColony = {
  character: string;
  planet_type: string;
  worst_hours: number | null;
  products: number[];
  factories: number;
};
/** Salud de PI por sistema para el overlay del mapa (get_pi_map): peor extractor + detalle. */
export type PiSystem = {
  system_id: number;
  colonies: number;
  worst_hours: number | null;
  dead: number;
  soon: number;
  detail: PiColony[];
};
export type SovSystem = { system_id: number; owner_id: number | null; kind: string; owner_name: string | null };
export type FwSystem = {
  solar_system_id: number;
  owner_faction_id: number;
  occupier_faction_id: number;
  contested: string | null;
  victory_points: number;
  victory_points_threshold: number;
};
/** Dónde está un personaje tuyo y en qué vuela. La nave es opcional: solo llega si el pj
 *  concedió `esi-location.read_ship_type.v1`. La usa el overlay de avisos. */
export type CharLoc = {
  id: number;
  name: string;
  system_id: number;
  ship?: string | null;
  ship_type_id?: number | null;
  online?: boolean | null;
};
export type RattingPoint = { date: string; isk: number };
export type JournalSample = {
  ref_type: string;
  amount: number;
  date: string | null;
  description: string | null;
  reason: string | null;
  context_id: number | null;
  context_id_type: string | null;
  first_party_id: number | null;
  second_party_id: number | null;
};
export type RattingSummary = { total: number; entries: number; trend: RattingPoint[] };
export type RattingSystem = {
  system_id: number;
  isk: number;
  bounty: number;
  ess: number;
  rats: number;
  active_hours: number;
};
export type RattingDay = {
  date: string;
  bounty: number;
  ess: number;
  rats: number;
  /** Precio de las ratas antes del ESS y del impuesto: Σ(cantidad × valor) del `reason`. */
  gross: number;
};
export type RatSysDay = { system_id: number; date: string; isk: number };
export type RatCharDay = { character_id: number; date: string; isk: number };
export type RattingDetail = {
  total_bounty: number;
  total_ess: number;
  /** Σ del precio de todas las ratas. Frente a bounty+ess = cuánto de lo generado te llegó. */
  total_gross: number;
  rats_killed: number;
  entries: number;
  active_hours: number;
  by_system: RattingSystem[];
  daily: RattingDay[];
  daily_by_system: RatSysDay[];
  daily_by_char: RatCharDay[];
};
export type SpecialRat = {
  type_id: number;
  name: string | null;
  class: "officer" | "capital" | "faction";
  count: number;
};
export type SpecialRatSystem = {
  system_id: number;
  total: number;
  by_type: SpecialRat[];
};
export type SpecialRatDay = { date: string; officers: number; capitals: number; faction: number };
export type SpecialRatsResult = {
  total: number;
  officers: number;
  capitals: number;
  faction: number;
  by_type: SpecialRat[];
  by_system: SpecialRatSystem[];
  /** Solo hay filas donde ESI trajo el desglose del pago. */
  daily: SpecialRatDay[];
};
/** Daño, disparos y fallos por arma/dron y día. Del gamelog: es daño, NUNCA muertes. */
export type WeaponDay = { date: string; weapon: string; dmg: number; shots: number; misses: number };
/** PvP del gamelog (#45): cara a cara con entidades de jugador (kind: 1 nave · 2 dron · 3
 *  estructura). done=true tú a ellos. Daño y fallos, no muertes; ship='' si solo se le vio fallar. */
export type GamelogPvpRow = {
  done: boolean;
  kind: number;
  pilot: string;
  ticker: string;
  ship: string;
  dmg: number;
  shots: number;
  wrecks: number;
  misses: number;
  first: string;
  last: string;
};
/** Punto diario de la serie PvP del gamelog (solo naves/drones, solo daño real):
 *  daño por día/dirección/piloto. `ship` viaja para filtrar deployables por tipo en la vista. */
export type GamelogPvpDay = { date: string; done: boolean; pilot: string; ship: string; dmg: number };
/** Calidad del golpe (1 Roza … 6 Destruye) por día y dirección. Del gamelog. */
export type QualityDay = { date: string; quality: number; done: number; taken: number };
/** Salvage por día: restos recuperados e intentos fallidos. Del gamelog. */
export type SalvageDay = { date: string; salvaged: number; failed: number };
/** DPS por día (gamelog): daño hecho, segundos ACTIVOS (con daño) y mejor segundo del día. */
export type DpsDay = { date: string; dmg: number; secs: number; peak: number };
/** Pulsos de módulos de mando por módulo/día: nº de pulsos y suma de miembros bonificados. */
export type BoostDay = { date: string; module: string; pulses: number; members: number };
export type DayKL = { date: string; kills: number; losses: number };
export type HourKL = { hour: number; kills: number; losses: number };
export type PvpActivity = {
  kills: number;
  losses: number;
  isk_destroyed: number;
  isk_lost: number;
  efficiency: number;
  daily: DayKL[];
  hourly: HourKL[];
};
export type MiningOre = { type_id: number; type_name: string | null; units: number; isk: number };
export type MiningSys = { system_id: number; units: number };
export type MiningMonth = { month: string; units: number; isk: number };
export type MiningDetail = {
  units: number;
  est_value: number;
  ore_types: number;
  by_ore: MiningOre[];
  by_system: MiningSys[];
  monthly: MiningMonth[];
};
export type ContactRow = {
  id: number;
  name: string | null;
  kind: string;
  standing: number;
  blocked: boolean;
  watched: boolean;
};
export type StandingRow = { id: number; name: string | null; kind: string; standing: number };
export type FwCountsView = { yesterday: number; last_week: number; total: number };
export type FactionalView = {
  enlisted: boolean;
  enlisted_on: string | null;
  faction_id: number | null;
  current_rank: number | null;
  highest_rank: number | null;
  kills: FwCountsView;
  victory_points: FwCountsView;
};
export type FilamentRow = { name: string; count: number; isk: number };
export type PaperLoc = { location_name: string; system_id: number; quantity: number };
export type PaperGroup = {
  source: string; // "abyssal" | "crab"
  type_id: number;
  name: string;
  qty: number;
  value: number;
  by_loc: PaperLoc[];
};
export type AbyssalsData = {
  runs_est: number;
  isk_spent: number;
  by_filament: FilamentRow[];
  papers_qty: number;
  papers_value: number;
  papers_by_loc: PaperLoc[];
  papers: PaperGroup[];
};
export type PaperDay = { date: string; source: string; value: number };
export type PaperSeries = { daily: PaperDay[] };
export type ImportResult = {
  total_rows: number;
  imported: number;
  skipped_dup: number;
  skipped_unknown: number;
  date_min: string | null;
  date_max: string | null;
  by_char: [string, number][];
};
export type CategorySum = { category: string; isk: number; prev_isk: number };
export type FinancialSummary = {
  income_total: number;
  expense_total: number;
  net: number;
  prev_income_total: number;
  prev_expense_total: number;
  prev_net: number;
  income_by_category: CategorySum[];
  expense_by_category: CategorySum[];
};
export type Planet = {
  system_id: number;
  system_name: string | null;
  /// Llave del detalle (/planets/{planet_id}/) y dueño: el dashboard PI es multi-personaje.
  planet_id: number;
  character_id: number;
  planet_type: string;
  upgrade_level: number;
  num_pins: number;
  last_update: string | null;
};
// ---- R1a Planetología: detalle de colonia (SPEC_PLANETOLOGIA.md) ----
export type PlanetPinExtractor = {
  product_type_id: number | null;
  qty_per_cycle: number | null;
  cycle_time: number | null;
};
export type PlanetPinContent = { type_id: number; amount: number };
export type PlanetPin = {
  pin_id: number;
  type_id: number;
  schematic_id: number | null;
  /** Caducidad del programa del extractor: LA alarma de Planetología. */
  expiry_time: string | null;
  install_time: string | null;
  last_cycle_start: string | null;
  extractor: PlanetPinExtractor | null;
  contents: PlanetPinContent[];
};
export type PlanetRoute = {
  source_pin_id: number;
  destination_pin_id: number;
  content_type_id: number;
  quantity: number;
};
export type PlanetDetail = { pins: PlanetPin[]; routes: PlanetRoute[] };
/** Esquema PI del SDE (public/pi_schematics.json): ciclo, insumos, producto y pins válidos. */
export type PiSchematic = {
  n: { es: string; en: string };
  t: number;
  in: [number, number][];
  out: [number, number];
  pins: number[];
};
export type MarketOrder = {
  type_id: number;
  type_name: string | null;
  is_buy: boolean;
  price: number;
  volume_remain: number;
  volume_total: number;
  system_id: number;
  system_name: string | null;
  issued: string | null;
  duration: number;
  best_competitor: number | null;
  is_best: boolean;
  competitors: number;
};
export type TradePnlItem = {
  type_id: number;
  name: string | null;
  bought_qty: number;
  sold_qty: number;
  avg_buy: number;
  avg_sell: number;
  revenue: number;
  cost: number;
  profit: number;
  margin: number;
};
export type PnlDay = { date: string; profit: number };
export type HistPoint = { date: string; average: number; volume: number };
export type BookLevel = { price: number; volume: number; orders: number; cum: number };
export type WatchItem = {
  type_id: number;
  name: string | null;
  best_buy: number;
  best_sell: number;
  spread: number;
  margin: number;
  day_volume: number;
  avg_volume: number;
  history: HistPoint[];
  buy_levels: BookLevel[];
  sell_levels: BookLevel[];
};
export type ArbItem = {
  type_id: number;
  name: string | null;
  buy_hub: string;
  buy_price: number;
  sell_hub: string;
  sell_price: number;
  profit: number;
  margin: number;
  dest_volume: number;
};
// Buscador de oportunidades (Comercio Nivel 4): oportunidad de station-trading detectada en un hub.
export type OppItem = {
  type_id: number;
  name: string | null;
  avg_volume: number;
  avg_price: number;
  isk_volume: number;
  best_buy: number;
  best_sell: number;
  spread: number;
  margin: number;
  daily_potential: number;
};
// Un grupo de mercado del SDE (market_groups.json). p = grupo padre, h = tiene tipos directos.
export type MGroup = { i: number; n: string; ne: string; p: number | null; h: boolean };
export type TradePnl = {
  total_profit: number;
  total_revenue: number;
  total_cost: number;
  total_tax: number;
  items: TradePnlItem[];
  daily: PnlDay[];
};
/// Bitácora: retos adaptativos + medallero propio (comando get_bitacora, solo BD local).
export type Challenge = {
  id: string;
  unit: string;
  baseline: number;
  current: number;
  target: number;
};
export type AchievementState = {
  id: string;
  unit: string;
  value: number;
  level: number;
  thresholds: [number, number, number];
  unlocked_at: [string | null, string | null, string | null];
  fresh: boolean;
};
export type Bitacora = {
  challenges: Challenge[];
  achievements: AchievementState[];
  // ¿El sujeto ya estaba sembrado antes de esta evaluación? (el 1er sembrado no se celebra)
  was_seeded: boolean;
};
// Evolución de un logro: valor acumulado por mes (para el mini-gráfico con líneas de tier).
/** Un mes de la evolución de un logro. `delta` = lo de ESE mes (donde está el ritmo);
 *  `value` = el acumulado o el récord vigente (el que cruza bronce/plata/oro). */
export type SeriesPoint = { month: string; value: number; delta: number };
/** `cum` = métrica que suma (delta = lo del mes). `max` = mejor marca (delta = valor real del mes,
 *  que sube y baja; value = récord, que nunca baja). */
export type AchSeries = { kind: "cum" | "max"; points: SeriesPoint[] };
/** Un mes en la historia de un RETO. `target`/`achieved` son opcionales a propósito: hubo meses
 *  sin reto, porque el mes anterior no tocaste esa actividad. Ver `RetoMes` en bitacora.rs. */
export type RetoMes = { month: string; value: number; target: number | null; achieved: boolean | null };
// Evento "bitacora-unlock": logros nuevos detectados en auto_sync (nombres los pone el front).
export type BitacoraUnlock = { id: string; level: number };
export type BitacoraUnlockEvent = { unlocks: BitacoraUnlock[] };
// Diario: etapa de corporationhistory (endpoint público) = espina biográfica del timeline.
export type DiaryCorp = { corporation_id: number; corporation_name: string | null; start_date: string };
// Proyecto personal: meta propia del usuario medida del histórico local (kills/ISK/minería/…).
// Resumen logi all-time (HP dado/recibido por tipo) para el panel de Logros (Fase B).
export type LogiSummary = {
  given_shield: number;
  given_armor: number;
  given_hull: number;
  recv_shield: number;
  recv_armor: number;
  recv_hull: number;
};
// Serie mensual de logi para la gráfica del apartado Logis.
export type LogiSeries = {
  labels: string[];
  given_shield: number[];
  given_armor: number[];
  given_hull: number[];
  recv_shield: number[];
  recv_armor: number[];
  recv_hull: number[];
};
// Desglose de la gráfica por dimensión (personaje/nave/módulo): fechas + series top-8 por día.
export type LogiBreakSeries = { name: string; values: number[] };
export type LogiBreakdown = { dates: string[]; series: LogiBreakSeries[] };
// Fase C — reconstrucción (minería/rateo/viaje) del histórico de gamelog. (ReconOre para no chocar
// con el MiningOre de la vista ESI, que tiene otra forma.)
export type ReconOre = { ore: string; units: number; cycles: number };
export type DayVal = { date: string; value: number };
// Minería del gamelog valorada por modo (units/m3/bruto/comp/reproc): Extraído (base+crit) y Crítico.
// by_ore = extraído valorado por mena/día (id = type_id) para empalmar cada mineral con ESI.
export type GlOreDay = { id: number; date: string; value: number };
export type GamelogMiningValued = {
  extracted: DayVal[];
  crit: DayVal[];
  by_ore: GlOreDay[];
  /** type_id → nombre de las menas vistas en el gamelog (ESI solo nombra las de su ventana). */
  ore_names: [number, string][];
  /** Fase D — extraído por sistema (nombre) y día, valorado en el modo actual. */
  by_sys: GlSysDay[];
  /** Fracción del extraído del gamelog que pudo situarse en un sistema (0..1). */
  sys_covered: number;
  /** Residuo POR MENA (v18): unidades destruidas y su valor en el modo actual. Solo la época en que
   *  el log escribe el residuo junto a su extracción; el anterior vive suelto (sin mena). */
  waste_by_ore: GlOreWasteDay[];
};
export type GlOreWasteDay = { id: number; date: string; units: number; value: number };
export type GlSysDay = { system: string; date: string; value: number };
export type SysVisit = { system: string; visits: number };
export type GamelogRecon = {
  mining_units: number;
  mining_crit: number;
  mining_cycles: number;
  mining_wasted: number;
  top_ores: ReconOre[];
  mining_series: DayVal[];
  mining_crit_series: DayVal[];
  mining_waste_series: DayVal[];
  bounty_isk: number;
  bounty_pays: number;
  bounty_series: DayVal[];
  total_jumps: number;
  distinct_systems: number;
  top_systems: SysVisit[];
  combat_dmg_done: number;
  combat_dmg_taken: number;
  combat_shots_done: number;
  combat_shots_taken: number;
  combat_wrecks_done: number;
  combat_wrecks_taken: number;
  /** Segundos distintos con daño hecho = tiempo de combate REAL (no de sesión). */
  combat_active_secs: number;
  /** Mejor segundo del histórico (daño concentrado en 1 s). */
  combat_peak_dps: number;
  combat_done_series: DayVal[];
  combat_taken_series: DayVal[];
  /** Segundos con daño por día (denominador del DPS: Σdaño / Σsegundos). */
  combat_secs_series: DayVal[];
  top_rats: RatDmg[];
  /** Fase D — dónde ocurrió cada cosa, sacado del canal Local. `*_covered` = el total ATRIBUIDO: las
   *  sesiones sin chatlog gemelo cuentan en los totales generales, pero no aquí. */
  sys_bounty: SysIsk[];
  sys_bounty_covered: number;
  sys_mining: SysUnits[];
  sys_mining_covered: number;
  sys_combat: SysDmg[];
  sys_combat_covered: number;
};
export type RatDmg = { rat: string; dmg: number };
export type SysIsk = { system: string; isk: number; pays: number };
export type SysUnits = { system: string; units: number };
export type SysDmg = { system: string; dmg_done: number; dmg_taken: number };
// Un piloto del histórico de logi (a quién curaste / de quién recibiste).
export type LogiPilot = {
  pilot: string;
  hp: number;
  reps: number;
  ship: string;
  module: string;
  hp_shield: number;
  hp_armor: number;
  hp_hull: number;
  char_id: number;
};
export type PersonalProject = {
  id: number;
  name: string;
  metric: string;
  target: number;
  current: number;
  param_kind: string; // ""|ship|ore|system
  param_ids: string; // CSV de type/system IDs (multi-selección)
  param_name: string;
  mode: string; // solo mineria: ""|value|units|volume|reproceso
  completed_at: string; // RFC3339 al completar; "" = activo
};
// Trabajos por libre (Freelance Jobs, sucesor de Opportunities) en los que participa el personaje.
export type FreelanceJob = {
  id: string;
  name: string;
  state: string;
  career: string;
  description: string;
  expires: string;
  progress_current: number;
  progress_desired: number;
  reward_remaining: number;
  // Ampliado 2026-09-22 (detalle público + participación personal). Ver commands.rs.
  reward_initial: number;
  reward_per_contribution: number;
  method: string;
  creator_name: string;
  creator_corp: string;
  created: string;
  contributed: number | null;
  participation: string | null;
};
// Proyecto de corporación (Corporation Projects; scope de corp read_projects). Parse best-effort.
export type CorpProject = {
  id: string;
  name: string;
  state: string;
  description: string;
  career: string;
  method: string;
  groups: string[];
  location: string;
  icon_type_id: number | null; // tipo del ítem a entregar → icono EVE
  progress_current: number;
  progress_desired: number;
  contributed: number;
  reward_remaining: number;
};
// Lealtad: LP por corporación NPC (recompensa de misiones, scope read_loyalty).
export type LoyaltyCorp = { corporation_id: number; corporation_name: string | null; loyalty_points: number };
// Medalla in-game (condecoración de corp) para el medallero mixto de la Bitácora (scope read_medals).
export type Medal = {
  medal_id: number;
  title: string;
  description: string;
  corporation_id: number;
  corporation_name: string | null;
  date: string;
  reason: string;
  status: string;
  /** Capas del dibujo real (part 1=cinta, 2=medallón; graphic → textura del cliente; color ARGB). */
  graphics: MedalGraphic[];
};
export type MedalGraphic = { part: number; layer: number; graphic: string; color: number | null };

/// Datos vivos del ticker del dock (comando get_ticker, solo BD local).
export type TickerData = {
  kills_week: number;
  kills_prev_week: number;
  isk_destroyed_week: number;
  networth: number | null;
  networth_prev: number | null;
  month_net: number | null;
  prev_month_net: number | null;
  plex_price: number | null;
  /** Exploración del mes (sitios completados y botín). */
  explo_month: number;
  explo_loot_month: number | null;
  /** Runs abisales + CRAB del mes, y tu MEJOR ISK/hora histórico (marca personal). */
  runs_month: number;
  runs_best_iskh: number | null;
  /** Minería del mes (unidades del gamelog, base + crítico). */
  mining_month: number | null;
};

export type ServerStatus = {
  players: number;
  server_version: string;
  start_time: string | null;
  vip: boolean;
};
export type Incursion = {
  constellation_id: number;
  faction_id: number;
  has_boss: boolean;
  infested_solar_systems: number[];
  influence: number;
  staging_solar_system_id: number;
  state: string | null;
  kind: string | null;
};

/** Posición fresca de un personaje (comando `poll_positions`, cada 30 s).
 *  Hermano ligero de `CharacterCard`: solo lo que se mueve, sin corp ni alianza. */
export type PositionUpdate = {
  character_id: number;
  system_id: number | null;
  system_name: string | null;
  ship_type_id: number | null;
  ship_type_name: string | null;
  online: boolean | null;
  /** `true` si en este sondeo abrió visita nueva, o sea: se ha movido. */
  moved: boolean;
  /** N2: notas que han saltado por llegar aquí. Viajan con la posición, no por evento aparte. */
  fired_notes: Note[];
  /** ¿Se supo algo cierto de él en este sondeo? Ver `src/posiciones.ts`. */
  confirmado: boolean;
  /** Por qué no, si tiene permiso de posición: `sin_token` · `sin_respuesta_posicion`. */
  motivo: string | null;
};

/** Una carpeta de logs que el buscador ha encontrado Y que tiene ficheros dentro. */
export type LogDirCandidate = { path: string; files: number; source: string };

/** Lo que Koru encontró al mirar la carpeta de chatlogs. Un cero en `entries` no significa lo mismo
 *  que 300 ficheros sin ninguno válido, y el usuario veía los dos casos como el mismo cartel. */
export type IntelFolderScan = {
  channels: string[];
  entries: number;
  txt: number;
  sample: string | null;
};

/** Un tramo del recorrido propio: «vi a este piloto en este sistema entre estos dos instantes».
 *  El tiempo allí es `seen_ms - entered_ms`; el hueco hasta el siguiente tramo es ceguera. */
/** Un VIAJE deducido de `location_track`. No existe tabla: el Rust lo recalcula al pedirlo, así que
 *  cambiar un umbral reescribe también el pasado. Ver `get_trips` en commands.rs. */
export type TripLeg = {
  system_id: number;
  ship_type_id: number | null;
  entered_ms: number;
  seen_ms: number;
  /** Ceguera arrastrada del tramo anterior (ms). 0 = continuidad observada, no un salto. */
  blind_before_ms: number;
};

export type TripEvent = {
  kind: "intel" | "kill" | "loss";
  system_id: number;
  ts_ms: number;
  who: string | null;
  isk: number | null;
  /** Cuánto ANTES de que entraras se cantó. 0 = ocurrió estando tú dentro. */
  lead_ms: number;
  during: boolean;
};

export type Trip = {
  character_id: number;
  name: string;
  from_system: number;
  to_system: number;
  started_ms: number;
  ended_ms: number;
  jumps: number;
  blind_ms: number;
  legs: TripLeg[];
  events: TripEvent[];
};

export type RouteStop = {
  character_id: number;
  name: string;
  system_id: number;
  ship_type_id: number | null;
  entered_ms: number;
  seen_ms: number;
};

// Config + callbacks de la capa de Intel en vivo (props de MapView, compartida con useIntel).
/** Un sistema silenciado: no dispara alarma, pero SIGUE saliendo en el feed y en el mapa.
 *  `until_ms` nulo = indefinido; con valor, caduca solo (se compara con el reloj, nadie limpia). */
export type MutedSystem = { system_id: number; until_ms: number | null };

export type IntelConfig = {
  lines: IntelLine[];
  availChannels: string[];
  /** Lo que se vio al mirar la carpeta, para poder explicar por qué no hay canales. */
  scan?: IntelFolderScan | null;
  /** Motivo de que no se pudieran leer los canales. `null` = la carpeta se leyó bien y de verdad
   *  no hay ninguno. Ver `intel_channels` en commands.rs. */
  channelsError?: string | null;
  channels: string[];
  folder: string;
  recency: number;
  alertJumps: number;
  sound: boolean;
  anchors: number[];
  /** El ancla al revés: sistemas cuya alarma se calla. Ver `MutedSystem`. */
  muted: MutedSystem[];
  onlyRange: boolean;
  /** Minutos que vive un avistamiento en el rastro del mapa. 0 = sin caducidad. */
  trailMin: number;
  soundChoice: string;
  soundFile: string;
  /** El INTERRUPTOR del usuario. NO es prueba de que el vigilante esté leyendo: para eso, `status`. */
  live: boolean;
  /** Lo que el hilo de Rust dice que está haciendo de verdad. */
  status?: IntelStatus | null;
  onToggleLive?: () => void;
  onIntelAlert?: (text: string) => void;
  onClearAlert?: () => void;
  onConfig: (patch: {
    channels?: string[];
    recency?: number;
    alertJumps?: number;
    sound?: boolean;
    folder?: string;
    anchors?: number[];
    muted?: MutedSystem[];
    onlyRange?: boolean;
    trailMin?: number;
    soundChoice?: string;
    soundFile?: string;
  }) => void;
  onPickFolder: () => void;
  /** Fija la carpeta directamente (la usa el buscador automático). */
  onSetFolder?: (dir: string) => void;
  onPickSound: () => void;
};

/** Una ancla de nota: a qué cosa del juego está pegada. */
export type NoteAnchor = {
  /** `system` | `type` | `location` | `character` */
  kind: string;
  id: number;
};

/** ★ N4: una PARTE de una nota. La nota deja de ser una frase y pasa a ser un proyecto con
 *  progreso — «3 de 7» —, y cada parte puede cerrarla Koru en vez de la mano. */
export type NoteStep = {
  id: number;
  note_id: number;
  body: string;
  pos: number;
  done_at: string | null;
  /** Quién la cerró: `mano`, o el disparador que saltó. */
  done_by: string;
  trigger_kind: string;
  trigger_id: number;
  /** Cuántas unidades pide. 0 = con que aparezca una, vale. */
  qty: number;
};

/** EL MOTOR HUMANO (N1). Ver documentacion/SPEC_MOTOR_HUMANO.md. */
export type Note = {
  id: number;
  /** 0 = del JUGADOR: se ve desde cualquier personaje. */
  subject_id: number;
  body: string;
  created_at: string;
  /** null = abierta. Cerrar no borra. */
  done_at: string | null;
  pinned: boolean;
  /** `arrive` si avisa al llegar a un sistema; vacío si no dispara. */
  trigger_kind: string;
  /** El sistema al que llegar. */
  trigger_id: number;
  /** `true` = avisa una vez y se cierra sola; `false` = avisa en cada visita. */
  trigger_once: boolean;
  /** ★ N4: progreso del proyecto. 0 partes = es una nota normal, no un proyecto. */
  steps_total: number;
  steps_done: number;
  anchors: NoteAnchor[];
};
