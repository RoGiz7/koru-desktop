//! Inicialización y acceso a SQLite. Una conexión protegida por Mutex (suficiente para
//! una app de escritorio de un solo usuario; si crece, pasar a un pool).

pub mod bitacora;
pub mod plan;

use crate::error::{AppError, AppResult};
use rusqlite::Connection;
use rusqlite::OptionalExtension; // social_file_fresh: query_row().optional()
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::OnceLock;

/// El saneo del wallet del arranque (ver su comentario en `Db::open`). En una constante para que el
/// test `saneo_del_wallet_usa_su_indice` mire la MISMA sentencia que corre, no una copia.
/// 🚨 Su expresión de fecha tiene que ser idéntica a la de `idx_wj_saneo` en schema.sql.
const SANEO_WALLET: &str = "DELETE FROM wallet_journal WHERE id < 0 AND EXISTS (
                 SELECT 1 FROM wallet_journal r
                  WHERE r.id > 0
                    AND r.character_id = wallet_journal.character_id
                    AND r.ref_type = wallet_journal.ref_type
                    AND substr(r.date, 1, 19) = substr(wallet_journal.date, 1, 19)
                    AND ROUND(r.amount, 2) = ROUND(wallet_journal.amount, 2)
             )";

/// El relleno de la víctima de los killmails, en cada arranque (ver `Db::open`). En una constante
/// para que el test mire la MISMA sentencia que corre. Su `WHERE` implica el del índice parcial
/// `idx_km_sin_victima`: si se cambia, el planificador puede dejar de usarlo (lo vigila un test).
const RELLENO_KILLMAILS: &str = "UPDATE killmails SET
                 victim_character_id = json_extract(raw, '$.victim.character_id'),
                 victim_corporation_id = json_extract(raw, '$.victim.corporation_id')
             WHERE victim_corporation_id IS NULL AND raw IS NOT NULL AND raw <> ''";

pub struct Db {
    /// El candado de la BD. Mismo `lock()` que un `Mutex`; con `KORU_MEDIR_ARRANQUE=1` mide además
    /// cuánto se espera (ver `medir_arranque.rs`). Apagado, es un `Mutex` y nada más.
    pub conn: crate::medir_arranque::CandadoBd,
}

/// Fila cruda de un fiteo guardado (modules en JSON). El comando la convierte a la vista del frontend.
#[derive(Debug, Clone)]
pub struct FitRow {
    pub id: i64,
    pub name: String,
    pub ship_type_id: i64,
    pub ship_name: String,
    pub eft: String,
    pub modules: String,
    pub created_at: String,
}

impl Db {
    /// Abre (o crea) la BD en `path` y aplica el esquema.
    pub fn open(path: PathBuf) -> AppResult<Self> {
        if let Some(parent) = path.parent() {
            std::fs::create_dir_all(parent).ok();
        }
        // Los tramos de abajo solo se apuntan con la medición del arranque encendida.
        let t0 = std::time::Instant::now();
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        conn.pragma_update(None, "foreign_keys", "ON")?;
        crate::medir_arranque::tramo("Db::open · abrir y pragmas", t0);
        let t0 = std::time::Instant::now();
        conn.execute_batch(include_str!("schema.sql"))?;
        crate::medir_arranque::tramo("Db::open · esquema (schema.sql)", t0);
        let t_alter = std::time::Instant::now();
        // Micro-migración defensiva: si la BD se creó antes de añadir `solo`, la añadimos.
        // Ignoramos el error "duplicate column name" si ya existe.
        let _ = conn.execute(
            "ALTER TABLE killmails ADD COLUMN solo INTEGER NOT NULL DEFAULT 0",
            [],
        );
        // El NOMBRE de una ubicación, junto a su sistema. Ver `location_name_put`: una estructura
        // de jugador deja de responder cuando pierdes acceso, y sin esto su nombre desaparecía de
        // todo tu histórico.
        let _ = conn.execute("ALTER TABLE location_system ADD COLUMN name TEXT", []);
        // Cuántas páginas tiene ese endpoint (cabecera X-Pages). Ver `CacheEntry::pages`: sin
        // guardarlo, sondeábamos páginas hasta provocar un 404 — que ahora cuesta 5 fichas.
        let _ = conn.execute("ALTER TABLE esi_cache ADD COLUMN pages INTEGER", []);
        // «Cerrar sesión» en dos pasos (2026-09-02): el personaje sigue existiendo con su
        // histórico, pero deja de sincronizar. DEFAULT 0 = todos los que ya había tienen acceso,
        // que es justo lo que son.
        let _ = conn.execute(
            "ALTER TABLE characters ADD COLUMN sin_acceso INTEGER NOT NULL DEFAULT 0",
            [],
        );
        let _ = conn.execute(
            "ALTER TABLE killmails ADD COLUMN victim_ship_type_id INTEGER",
            [],
        );
        let _ = conn.execute("ALTER TABLE killmails ADD COLUMN char_damage INTEGER", []);
        let _ = conn.execute(
            "ALTER TABLE killmails ADD COLUMN final_blow INTEGER NOT NULL DEFAULT 0",
            [],
        );
        let _ = conn.execute(
            "ALTER TABLE killmails ADD COLUMN top_damage INTEGER NOT NULL DEFAULT 0",
            [],
        );
        // Víctima (personaje/corp) para la caza selectiva de proyectos personales (0.18.4).
        let _ = conn.execute("ALTER TABLE killmails ADD COLUMN victim_character_id INTEGER", []);
        let _ = conn.execute("ALTER TABLE killmails ADD COLUMN victim_corporation_id INTEGER", []);
        // ★ Para el relleno de abajo, que corre en CADA arranque: los killmails nuevos entran sin
        //   víctima (el INSERT no la pone) y es este relleno el que se la pone. Sin el índice repasaba
        //   la tabla entera para no encontrar nada (~75 ms medidos el 28-11 en una base real); con él,
        //   solo mira las filas que faltan.
        //   ⚠️ AQUÍ y no en schema.sql: la columna la añade el ALTER de justo encima, y en una base de
        //   antes de esa columna el CREATE INDEX de schema.sql tumbaría `Db::open`. Si falla, se sigue
        //   como el resto: sin índice, el relleno tarda lo de antes y hace lo mismo.
        let _ = conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_km_sin_victima ON killmails(killmail_id) WHERE victim_corporation_id IS NULL",
            [],
        );
        // Backfill desde el JSON crudo del killmail (solo filas sin rellenar). json_extract = JSON1.
        let _ = conn.execute(RELLENO_KILLMAILS, []);
        // Journal: campos de detalle para histórico de rateo (sistema vía ESS, etc.).
        let _ = conn.execute("ALTER TABLE wallet_journal ADD COLUMN reason TEXT", []);
        let _ = conn.execute("ALTER TABLE wallet_journal ADD COLUMN context_id INTEGER", []);
        let _ = conn.execute("ALTER TABLE wallet_journal ADD COLUMN context_id_type TEXT", []);
        let _ = conn.execute("ALTER TABLE wallet_journal ADD COLUMN first_party_id INTEGER", []);
        let _ = conn.execute("ALTER TABLE wallet_journal ADD COLUMN second_party_id INTEGER", []);
        // Saneo: quita las filas del CSV (id<0) cuya transacción ya llegó por ESI (id>0). Se hace al
        // arrancar porque cada sync de ESI puede traer una gemela de algo que el CSV ya importó, y el
        // id sintético no colisiona a propósito → se contaba DOBLE. Idempotente y barato.
        // ⚠️ «Barato» solo con `idx_wj_saneo` (schema.sql): sin él tardaba ~7 s en cada arranque.
        let _ = conn.execute(SANEO_WALLET, []);
        // facility.tax pasa de `NOT NULL DEFAULT 0` a ANULABLE (F1c): hay que poder distinguir
        // «declaré que no cobra nada» de «no lo he rellenado». SQLite no sabe quitar un NOT NULL con
        // ALTER → toca reconstruir la tabla, y por eso va guardado: solo corre si la columna sigue
        // siendo NOT NULL, así que es idempotente y no se ejecuta en instalaciones nuevas.
        // Los 0 que hay ahora son TODOS «sin declarar»: hasta hoy el upsert estaba roto y nadie pudo
        // declarar un 0 a conciencia → NULLIF(tax,0). Cualquier valor no nulo se conserva tal cual.
        let tax_not_null = conn
            .prepare("SELECT \"notnull\" FROM pragma_table_info('facility') WHERE name = 'tax'")
            .and_then(|mut s| s.query_row([], |r| r.get::<_, i64>(0)))
            .map(|v| v != 0)
            .unwrap_or(false);
        if tax_not_null {
            let _ = conn.execute_batch(
                "BEGIN;
                 CREATE TABLE facility_mig (
                     id           INTEGER PRIMARY KEY AUTOINCREMENT,
                     structure_id INTEGER,
                     name         TEXT NOT NULL,
                     system_id    INTEGER NOT NULL,
                     type_id      INTEGER,
                     has_mfg      INTEGER NOT NULL DEFAULT 1,
                     rigs         TEXT NOT NULL DEFAULT '[]',
                     tax          REAL,
                     eligible     INTEGER NOT NULL DEFAULT 1,
                     source       TEXT NOT NULL DEFAULT 'manual',
                     notes        TEXT,
                     updated_at   TEXT
                 );
                 INSERT INTO facility_mig
                     SELECT id, structure_id, name, system_id, type_id, has_mfg, rigs,
                            NULLIF(tax, 0), eligible, source, notes, updated_at
                     FROM facility;
                 DROP TABLE facility;
                 ALTER TABLE facility_mig RENAME TO facility;
                 CREATE UNIQUE INDEX IF NOT EXISTS facility_structure ON facility(structure_id)
                     WHERE structure_id IS NOT NULL;
                 COMMIT;",
            );
        }
        // facility: F2 invención — ¿tiene laboratorio (invención/copia/ME/TE)? Igual que has_mfg:
        // lo declara quien lo sabe. ALTER idempotente, sin tocar LOGI_DATA_VERSION.
        let _ = conn.execute(
            "ALTER TABLE facility ADD COLUMN has_lab INTEGER NOT NULL DEFAULT 0",
            [],
        );
        // facility: F-REACCIONES — ¿tiene reactor? Las refinerías (Athanor/Tatara) NO fabrican, así
        // que reusar has_mfg habría ofrecido rigs de reacción en estructuras que no los admiten.
        let _ = conn.execute(
            "ALTER TABLE facility ADD COLUMN has_reactor INTEGER NOT NULL DEFAULT 0",
            [],
        );
        // facility: impuesto POR ACTIVIDAD (JSON, opcional). Descubierto en los tooltips del juego:
        // el dueño de una Upwell configura un impuesto DISTINTO por actividad — un laboratorio
        // que usa RoGiz7 cobra 1% en invención y 0% en ME/TE, y una Tatara lista TRES impuestos de reacción
        // por separado (compuestas / bioquímicas / híbridas). Nuestro `tax` es un solo número.
        //
        // Vacío o NULL = se usa el `tax` de siempre, así que las fichas existentes siguen igual y
        // nadie tiene que tocar nada. Sin subir LOGI_DATA_VERSION: es un ALTER, no un reparse.
        let _ = conn.execute(
            "ALTER TABLE facility ADD COLUMN tax_by_activity TEXT NOT NULL DEFAULT ''",
            [],
        );
        // MÓDULOS DE SERVICIO instalados (JSON con typeIDs de los Standup). Vacío = no declarados,
        // que es como han vivido todas las fichas hasta hoy: las tres casillas siguen mandando en
        // los cálculos y esto solo sirve para DERIVARLAS y para avisar de imposibles.
        //
        // Existe porque declarar módulos es declarar lo que VES en el juego, mientras que las
        // casillas obligan a traducir. Y porque el dato del SDE distingue cosas que la ficha funde:
        // «Invention Lab» e «Research Lab» son módulos distintos y hoy los dos caen en `has_lab`.
        let _ = conn.execute(
            "ALTER TABLE facility ADD COLUMN services TEXT NOT NULL DEFAULT ''",
            [],
        );
        // Coste de ENTRADA de la run: lo que costó el filamento o la baliza. Sin esto el P&L era
        // optimista — una baliza CRAB ronda los 68M y no se restaba en ninguna parte.
        //
        // Lo paga SIEMPRE quien lanza, y es UNA sola unidad por run en las dos actividades: una
        // baliza en CRAB, un filamento en abisales — también en el cooperativo, donde entran hasta
        // 3 fragatas o 2 destructores con el filamento del que activa.
        //
        // NULL = no declarado. Las runs viejas se quedan así a propósito: valorarlas hoy sería
        // inventar un dato que nadie dio, y el mercado de entonces no es el de ahora.
        let _ = conn.execute("ALTER TABLE activity_runs ADD COLUMN entry_cost REAL", []);
        // Cuántas unidades entraron en ese coste (2026-08-13). Sin esto, «−196 M» no distingue un
        // filamento caro de tres normales — y en el abismo cooperativo se gasta UNO POR NAVE.
        // NULL en las runs viejas: no se inventa un 1 que sería mentira en las cooperativas.
        let _ = conn.execute("ALTER TABLE activity_runs ADD COLUMN entry_units INTEGER", []);
        // ★ FABRICADOR (2026-09-19): las dos cifras que definen una run del Rampant Drone Fabricator
        // y que ninguna otra actividad tiene — hasta qué OLEADA se llegó (el sitio va de 1 a 100 y
        // la recompensa crece con ellas) y con qué RAMPANCY se entró (la suma de las naves, que
        // decide el nivel de amenaza). NULL en las demás actividades y en las runs viejas.
        let _ = conn.execute("ALTER TABLE activity_runs ADD COLUMN waves INTEGER", []);
        let _ = conn.execute("ALTER TABLE activity_runs ADD COLUMN rampancy INTEGER", []);
        // RECORRIDO PROPIO: por dónde han pasado TUS personajes y cuándo.
        //
        // Por qué existe: hasta ahora la posición era una foto que se pedía al arrancar la app y
        // nunca más. El principio de la casa es «ESI da una foto, Koru guarda la película», y este
        // era el único sitio donde ni siquiera se refrescaba la foto.
        //
        // UNA FILA POR VISITA, NO POR SONDEO. Sondeando cada 30 s serían 2.880 filas al día por
        // personaje (26.000 con nueve) para no decir nada: casi todas iguales. Se escribe solo
        // cuando el sistema CAMBIA, y mientras no cambie se extiende `seen_ms`. Mismo truco que el
        // de la PI del backlog.
        //
        // NO HAY COLUMNA `left_ms` A PROPÓSITO. Cuándo se fue de un sistema es INCOGNOSCIBLE: si
        // Koru está cerrado no vemos nada. Lo único cierto es «lo vi aquí entre `entered_ms` y
        // `seen_ms`», así que el tiempo en sistema es `seen_ms - entered_ms` (observado) y jamás
        // `ahora - entered_ms`, que daría un número enorme y creíble tras una noche con la app
        // cerrada. El hueco entre el `seen_ms` de una fila y el `entered_ms` de la siguiente es
        // exactamente la ceguera, y la vista lo declara en vez de dibujar una línea continua.
        //
        // Idempotente, sin tocar LOGI_DATA_VERSION: es una tabla nueva, no un reparse.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS location_track (
                 id           INTEGER PRIMARY KEY AUTOINCREMENT,
                 character_id INTEGER NOT NULL,
                 system_id    INTEGER NOT NULL,
                 ship_type_id INTEGER,
                 entered_ms   INTEGER NOT NULL,   -- primer sondeo que lo vio AQUI
                 seen_ms      INTEGER NOT NULL    -- ultimo sondeo que lo confirmo AQUI
             );
             CREATE INDEX IF NOT EXISTS location_track_char
                 ON location_track(character_id, entered_ms);",
        );
        // TRABAJOS DE INDUSTRIA: la segunda excepción al principio de la casa, junto con la PI.
        //
        // ESI devuelve los completados de los ULTIMOS 90 DIAS y ni un día más. Todo lo que no
        // guardemos hoy se pierde para siempre, y hasta ahora no guardábamos nada: la sección
        // pedía los activos en vivo y los tiraba. Sin esto no hay histórico de producción ni F3
        // («jobs con economía»), porque `cost` solo existe mientras el job está en la respuesta.
        //
        // PK = job_id, que es único en todo EVE. El mismo trabajo pasa de `active` a `ready` y a
        // `delivered`: hay que ACTUALIZAR su fila, no acumular tres. Por eso es un upsert y no un
        // insert, y por eso `first_seen` se conserva (COALESCE) mientras `updated_at` se pisa.
        //
        // `cost`, `successful_runs` y `probability` son lo que hace útil a F3: sin ellos solo
        // sabes que fabricaste algo, no si te salió a cuenta. Nunca se pidieron hasta hoy.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS industry_job (
                 job_id                 INTEGER PRIMARY KEY,
                 character_id           INTEGER NOT NULL,   -- de QUIEN lo sincronizamos
                 installer_id           INTEGER,            -- quien lo instalo (corp: puede no ser el mismo)
                 facility_id            INTEGER,
                 station_id             INTEGER,
                 activity_id            INTEGER NOT NULL DEFAULT 0,
                 blueprint_id           INTEGER,
                 blueprint_type_id      INTEGER NOT NULL DEFAULT 0,
                 blueprint_location_id  INTEGER,
                 output_location_id     INTEGER,
                 product_type_id        INTEGER,
                 runs                   INTEGER NOT NULL DEFAULT 0,
                 licensed_runs          INTEGER,            -- copias: carreras de la BPC resultante
                 successful_runs        INTEGER,            -- invencion: cuantas salieron bien
                 probability            REAL,               -- invencion: la que ESI declaro al instalar
                 cost                   REAL,               -- ISK de instalacion: el dinero de F3
                 status                 TEXT,               -- active|paused|ready|delivered|cancelled|reverted
                 duration               INTEGER,            -- segundos
                 start_date             TEXT,
                 end_date               TEXT,
                 pause_date             TEXT,
                 completed_date         TEXT,
                 completed_character_id INTEGER,
                 first_seen             TEXT NOT NULL,      -- cuando lo vio Koru por primera vez
                 updated_at             TEXT NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_ij_char   ON industry_job(character_id);
             CREATE INDEX IF NOT EXISTS idx_ij_end    ON industry_job(end_date);
             CREATE INDEX IF NOT EXISTS idx_ij_act    ON industry_job(activity_id);
             CREATE INDEX IF NOT EXISTS idx_ij_status ON industry_job(status);",
        );
        // CONTRATOS: el libro de cuentas del transportista (T1 del pilar de transporte).
        //
        // Se guarda ANTES de que exista ninguna pantalla que lo enseñe, y es deliberado. La ventana
        // de ESI para contratos es **aún más corta que la de industria** (del orden de 30 días),
        // así que el panel de estadísticas de T7 nacería vacío y con meses perdidos si esperásemos
        // a construirlo. Misma lección que `industry_job` y la PI, aprendida el día antes.
        //
        // PK = contract_id + upsert: un contrato pasa de `outstanding` a `in_progress` y a
        // `finished`, y lo que importa de él —cuánto tardó— solo se sabe al final. Hay que
        // actualizar la fila, no acumular tres.
        //
        // De aquí salen, sin inventar nada, «a quién transportas más» (issuer/acceptor), el ISK por
        // m³ (reward/volume) y la velocidad de entrega REAL (date_accepted → date_completed), que es
        // la única honesta: la de los viajes propios habrá que deducirla de `location_track` y
        // arrastra ceguera cuando Koru está cerrado.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS contract (
                 contract_id       INTEGER PRIMARY KEY,
                 character_id      INTEGER NOT NULL,   -- de quien lo sincronizamos
                 issuer_id         INTEGER,
                 issuer_corp_id    INTEGER,
                 assignee_id       INTEGER,
                 acceptor_id       INTEGER,
                 start_location_id INTEGER,
                 end_location_id   INTEGER,
                 type              TEXT,               -- courier | item_exchange | auction | loan
                 status            TEXT,               -- outstanding|in_progress|finished|failed|…
                 title             TEXT,
                 for_corporation   INTEGER NOT NULL DEFAULT 0,
                 availability      TEXT,
                 volume            REAL,               -- m3: el denominador del ISK/m3
                 reward            REAL,               -- lo que cobras por llevarlo
                 collateral        REAL,               -- lo que te juegas
                 price             REAL,
                 buyout            REAL,
                 days_to_complete  INTEGER,
                 date_issued       TEXT,
                 date_expired      TEXT,
                 date_accepted     TEXT,               -- con date_completed da la entrega REAL
                 date_completed    TEXT,
                 first_seen        TEXT NOT NULL,
                 updated_at        TEXT NOT NULL
             );
             CREATE INDEX IF NOT EXISTS idx_con_char   ON contract(character_id);
             CREATE INDEX IF NOT EXISTS idx_con_type   ON contract(type);
             CREATE INDEX IF NOT EXISTS idx_con_status ON contract(status);
             CREATE INDEX IF NOT EXISTS idx_con_issued ON contract(date_issued);",
        );
        // PLANETARIA: la PI NO TIENE LOG DE EVENTOS. ESI solo dice cómo está la colonia AHORA, así
        // que la película hay que construirla a base de fotos — y ahí está la trampa: el auto_sync
        // pasa cada pocos minutos y el almacén cambia en cada ciclo, así que guardar cada sondeo
        // serían miles de filas al día para dibujar exactamente la misma curva. Se guarda SOLO EL
        // CAMBIO, y para eso hay dos tablas con dos granularidades distintas:
        //
        // 1) `pi_program` — un programa de extracción es un EVENTO con principio y fin. La PK
        //    (planet_id, pin_id, install_time) hace el dedup sola: sondear mil veces el mismo
        //    programa no añade una fila, y reprogramar el extractor cambia `install_time` → fila
        //    nueva. Tabla diminuta (unas pocas filas por colonia y semana) y es el histórico REAL
        //    de qué extraías, a qué ritmo y durante cuánto.
        // 2) `pi_storage_daily` — las existencias no son un evento sino un nivel, y para dibujar
        //    producción basta una foto AL DÍA. La PK incluye el día → el sondeo de las 23:00 pisa
        //    al de las 09:00 y el tamaño queda acotado por colonias × tipos × días.
        //
        // Ojo al leerlo: como en `location_track`, el hueco con Koru cerrado es CEGUERA. Un día sin
        // fila no significa «almacén vacío», significa «no miré», y las vistas deben decirlo.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS pi_program (
                 planet_id       INTEGER NOT NULL,
                 pin_id          INTEGER NOT NULL,
                 install_time    TEXT NOT NULL,   -- parte de la PK: reprogramar = programa NUEVO
                 character_id    INTEGER NOT NULL,
                 system_id       INTEGER NOT NULL DEFAULT 0,
                 planet_type     TEXT,
                 product_type_id INTEGER,
                 qty_per_cycle   INTEGER,
                 cycle_time      INTEGER,         -- segundos
                 expiry_time     TEXT,
                 seen_at         TEXT NOT NULL,   -- cuando lo vio Koru (no cuando ocurrio)
                 PRIMARY KEY (planet_id, pin_id, install_time)
             );
             CREATE INDEX IF NOT EXISTS idx_pip_char    ON pi_program(character_id);
             CREATE INDEX IF NOT EXISTS idx_pip_install ON pi_program(install_time);
             CREATE TABLE IF NOT EXISTS pi_storage_daily (
                 character_id INTEGER NOT NULL,
                 planet_id    INTEGER NOT NULL,
                 day          TEXT NOT NULL,      -- YYYY-MM-DD: una foto al dia, no por sondeo
                 type_id      INTEGER NOT NULL,
                 quantity     INTEGER NOT NULL DEFAULT 0,
                 PRIMARY KEY (character_id, planet_id, day, type_id)
             );
             CREATE INDEX IF NOT EXISTS idx_pisd_day  ON pi_storage_daily(day);
             CREATE INDEX IF NOT EXISTS idx_pisd_char ON pi_storage_daily(character_id);",
        );
        // INVENTARIO (I1 de documentacion/SPEC_INVENTARIO.md). Los assets eran el ÚLTIMO gran «foto»
        // que quedaba: killmails, wallet, minería, contratos e industria ya los leen las vistas de
        // la BD; los assets seguían pidiéndose a ESI en vivo y tirándose. Con esto se termina la
        // arquitectura que ya existía, y se puede cruzar con un JOIN lo que hoy vive en dos mundos
        // (assets en ESI, minería en SQLite).
        //
        // Dos tablas con DOS GRANOS DISTINTOS, y la diferencia entre ellos es la decisión de diseño
        // que sostiene todo lo demás:
        //
        // 1) `asset_stack` — el ESTADO, fino y acotado. Una fila por sitio EXACTO donde está algo:
        //    ubicación raíz + contenedor + slot. Se reemplaza entero cada pasada, así que no crece
        //    con el tiempo, solo con lo que tengas (~2.500-3.500 filas). Es lo que contesta «¿qué
        //    tengo y dónde?» sin pedirle nada a ESI, y lo que permite dibujar el fit de una nave.
        //
        // 2) `asset_event` — la PELÍCULA, y va agregada por UBICACIÓN RAÍZ a propósito (sin
        //    contenedor, sin slot). Mover 200 pilas del hangar a un contenedor de la MISMA estación
        //    deja el neto del sitio en cero y no escribe NADA. Sin esa agregación, una tarde
        //    ordenando el hangar metería cientos de filas que no cambian ninguna decisión, y
        //    ahogarían las que sí importan. Solo engorda cuando de verdad entra o sale algo.
        //
        // ★ REGLA QUE NO SE PUEDE ROMPER (SPEC §2.1): «se movió» es una HIPÓTESIS. ESI no da
        //   eventos. Si desaparecen 1.000 de tritanio en A y aparecen 1.000 en B, es IMPOSIBLE
        //   saber si viajaron o si se vendieron allí y se compraron aquí. Aquí se guardan HECHOS
        //   —apareció (delta>0) y desapareció (delta<0), cada uno con su sitio y su fecha— y
        //   «movido» se calcula al MOSTRAR (I2), emparejando los dos y presentándolo como
        //   sugerencia. Nunca hay una columna «moved_from»: el día que Koru afirme un viaje que no
        //   ocurrió, el histórico entero deja de servir justo cuando más te fías de él.
        //
        // `unit_price` guarda el precio medio del tipo EN EL INSTANTE del cambio. Cuesta una
        // columna y un `prices_map` que el auto_sync ya tiene cargado; sin él, valorar dentro de
        // ocho meses un evento de hoy usaría el precio de entonces — que sería mentira. Mismo
        // criterio que `paper_snapshots`, que ya guarda su `value`.
        //
        // Como en `location_track` y en `pi_storage_daily`: el hueco con Koru cerrado es CEGUERA.
        // Un día sin eventos NO significa «no se movió nada», significa «no miré».
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS asset_stack (
                 character_id INTEGER NOT NULL,
                 location_id  INTEGER NOT NULL,   -- ubicacion RAIZ (estacion/estructura/sistema)
                 container_id INTEGER NOT NULL,   -- item_id del contenedor/nave, 0 = suelto
                 type_id      INTEGER NOT NULL,
                 assembled    INTEGER NOT NULL,   -- is_singleton: montado != empaquetado (v0.42.0)
                 slot         TEXT NOT NULL,      -- HiSlot0, Cargo, DroneBay... '' si esta suelto
                 quantity     INTEGER NOT NULL,
                 seen_at      TEXT NOT NULL,      -- cuando lo vio Koru
                 PRIMARY KEY (character_id, location_id, container_id, type_id, assembled, slot)
             );
             CREATE INDEX IF NOT EXISTS idx_ast_loc  ON asset_stack(location_id);
             CREATE INDEX IF NOT EXISTS idx_ast_type ON asset_stack(type_id);
             CREATE TABLE IF NOT EXISTS asset_event (
                 id           INTEGER PRIMARY KEY AUTOINCREMENT,
                 ts           TEXT NOT NULL,      -- cuando lo VIO Koru, no cuando ocurrio
                 character_id INTEGER NOT NULL,
                 location_id  INTEGER NOT NULL,   -- ubicacion RAIZ: el grano del evento
                 type_id      INTEGER NOT NULL,
                 assembled    INTEGER NOT NULL,
                 delta        INTEGER NOT NULL,   -- >0 aparecio, <0 desaparecio. NUNCA 'movido'
                 unit_price   REAL NOT NULL DEFAULT 0  -- precio medio en ese instante
             );
             CREATE INDEX IF NOT EXISTS idx_aev_ts   ON asset_event(ts);
             CREATE INDEX IF NOT EXISTS idx_aev_char ON asset_event(character_id);
             CREATE INDEX IF NOT EXISTS idx_aev_type ON asset_event(type_id);
             CREATE INDEX IF NOT EXISTS idx_aev_loc  ON asset_event(location_id);",
        );
        // GRABADOR DE FLOTAS. Idea de RoGiz7 (2026-08-19): en vez de deducir con quién vuelas y en
        // qué papel a partir de los killmails, **grabar la flota mientras la mandas**.
        //
        // ★ POR QUÉ ESTO Y NO LOS KILLMAILS: **los logi NO SALEN en los killmails.** Es una
        //   limitación conocida del juego —un piloto que solo repara nunca aparece como atacante—,
        //   así que cualquier ficha de «quién vuela conmigo y en qué papel» construida sobre
        //   killmails se equivoca, y se equivoca justo con el rol más difícil de cubrir: el tío que
        //   lleva dos años aprendiendo a llevar Guardian parecería alguien que dejó de volar en
        //   2024. Grabando el roster, los logi y los ojos están ahí POR CONSTRUCCIÓN.
        //
        // ★ SOLO FUNCIONA SIENDO FC, y hay que decirlo en pantalla: la sonda del 2026-08-19
        //   demostró que `/fleets/{id}/members/` **solo lo lee el boss** (a un miembro le devuelve
        //   404, ni siquiera 403 — le oculta que la flota exista).
        //
        // ★ SE GRABA CON UN BOTÓN, NO SOLO. Decisión suya, y es la correcta: «mejor ser explícitos».
        //   Aquí se guardan las POSICIONES DE OTRAS PERSONAS a lo largo del tiempo, que es el dato
        //   más sensible que Koru va a tener nunca. Empezar a registrarlo porque sí, solo porque la
        //   app estaba abierta, sería otra cosa distinta de una herramienta.
        //
        // ## Las tres tablas y por qué son tres
        // 1) `fleet_op` — la op. Una fila por grabación.
        // 2) `fleet_member_state` — el ESTADO actual de cada miembro (una fila por persona y op).
        //    Existe para poder DIFERENCIAR sin guardar en memoria: si Koru se cierra a mitad de una
        //    op y vuelve, sigue sabiendo cómo estaba cada uno y no reescribe la op entera.
        // 3) `fleet_member_event` — LOS CAMBIOS. **No los sondeos.** Cincuenta pilotos sondeados
        //    cada 30 s durante tres horas son 18.000 filas para dibujar exactamente la misma línea;
        //    guardando solo cuando alguien cambia de nave o de sistema quedan unos cientos. Misma
        //    regla que `pi_storage_daily` y que `asset_event`.
        // 4) `fleet_wing` — los nombres de alas y escuadrones. **Es la mejor fuente de ROL que hay**,
        //    mejor que deducirlo del casco: si el FC llama «Logi» a un escuadrón, eso no es una
        //    inferencia de Koru, es su intención declarada. Renombrar crea fila nueva (va en la PK),
        //    igual que reprogramar un extractor en `pi_program`.
        //
        // Y la regla de siempre: **un hueco es CEGUERA, no quietud.** Si Koru se cerró media hora,
        // esa media hora no es «la flota no se movió»; las vistas deben decirlo.
        let _ = conn.execute_batch(
            // ★★ LOS OBJETOS DE UN CONTRATO — se piden a ESI una vez y se QUEDAN (idea suya).
            //
            // El motivo es el mismo que hizo nacer la tabla `contract`: la ventana de ESI son ~30
            // días, así que un contrato olvidado por EVE se llevaría por delante también su
            // contenido. Pedirlos sin guardarlos habría dejado la ficha vacía justo en los viejos,
            // que son los que ya no puedes mirar en el juego.
            //
            // Y no hace falta refrescarlos nunca: **el contenido de un contrato es inmutable desde
            // que se crea**. Una vez guardados, esta tabla es la fuente y ESI no se vuelve a tocar.
            //
            // `idx` en la clave y no (contract_id, type_id): un mismo tipo puede salir VARIAS veces
            // en el mismo contrato (dos naves montadas iguales son dos objetos distintos).
            "CREATE TABLE IF NOT EXISTS contract_item (
                 contract_id  INTEGER NOT NULL,
                 idx          INTEGER NOT NULL,
                 type_id      INTEGER NOT NULL,
                 quantity     INTEGER NOT NULL DEFAULT 1,
                 -- 1 = te lo dan · 0 = lo pides a cambio. En un intercambio los dos lados vienen
                 -- en la MISMA lista y confundirlos le da la vuelta al sentido del contrato.
                 is_included  INTEGER NOT NULL DEFAULT 1,
                 is_singleton INTEGER NOT NULL DEFAULT 0,
                 raw_quantity INTEGER,   -- negativo = copia de plano (BPC)
                 PRIMARY KEY (contract_id, idx)
             );
             CREATE TABLE IF NOT EXISTS fleet_op (
                 op_id        INTEGER PRIMARY KEY AUTOINCREMENT,
                 fleet_id     INTEGER NOT NULL,
                 boss_id      INTEGER NOT NULL,   -- cual de TUS personajes la mandaba
                 name         TEXT,               -- se lo pones tu; ESI no da nombre de flota
                 started_at   TEXT NOT NULL,
                 ended_at     TEXT,               -- NULL = grabando ahora mismo
                 last_tick    TEXT,               -- ultimo sondeo con exito: delata la ceguera
                 ticks        INTEGER NOT NULL DEFAULT 0
             );
             CREATE INDEX IF NOT EXISTS idx_fop_start ON fleet_op(started_at);
             CREATE TABLE IF NOT EXISTS fleet_member_state (
                 op_id        INTEGER NOT NULL,
                 character_id INTEGER NOT NULL,
                 ship_type_id INTEGER,
                 system_id    INTEGER,
                 station_id   INTEGER,            -- solo si esta atracado
                 wing_id      INTEGER,
                 squad_id     INTEGER,
                 role         TEXT,
                 joined_at    TEXT,               -- join_time de ESI: cuando entro en la flota
                 first_seen   TEXT NOT NULL,      -- cuando lo vio la grabacion
                 last_seen    TEXT NOT NULL,
                 present      INTEGER NOT NULL DEFAULT 1,  -- 0 = ya no esta en la flota
                 PRIMARY KEY (op_id, character_id)
             );
             CREATE TABLE IF NOT EXISTS fleet_member_event (
                 id           INTEGER PRIMARY KEY AUTOINCREMENT,
                 op_id        INTEGER NOT NULL,
                 character_id INTEGER NOT NULL,
                 at           TEXT NOT NULL,      -- cuando lo VIO Koru, no cuando ocurrio
                 kind         TEXT NOT NULL,      -- join | ship | move | dock | undock | leave
                 ship_type_id INTEGER,
                 system_id    INTEGER,
                 station_id   INTEGER,
                 wing_id      INTEGER,
                 squad_id     INTEGER,
                 role         TEXT
             );
             CREATE INDEX IF NOT EXISTS idx_fme_op   ON fleet_member_event(op_id);
             CREATE INDEX IF NOT EXISTS idx_fme_at   ON fleet_member_event(at);
             CREATE INDEX IF NOT EXISTS idx_fme_char ON fleet_member_event(character_id);
             CREATE TABLE IF NOT EXISTS fleet_wing (
                 op_id     INTEGER NOT NULL,
                 wing_id   INTEGER NOT NULL,
                 squad_id  INTEGER NOT NULL,      -- 0 = es el ala, no un escuadron
                 name      TEXT NOT NULL,
                 seen_at   TEXT NOT NULL,
                 PRIMARY KEY (op_id, wing_id, squad_id, name)
             );",
        );
        // SOCIAL — el historial de conversaciones privadas, desde los chatlogs locales (2026-08-22).
        // EVE genera un log por cada chat privado y no deja releerlos desde el juego; Koru sí.
        //
        // ★ EL HALLAZGO QUE SOSTIENE EL DISEÑO, medido contra el corpus real (49.372 chatlogs,
        //   2020→2026) ANTES de escribir esto: el `Channel ID` de un privado (`private_{uuid}`) es
        //   EL MISMO EN LOS DOS LADOS. Si dos personajes tuyos hablan entre sí (multibox), los dos
        //   logs espejo llevan el mismo UUID → la identidad de una conversación es el UUID, y el
        //   dedupe es una clave exacta, no una heurística temporal. En el corpus: 56 espejos, y la
        //   única asimetría es que quien abre la ventana guarda 1 mensaje que al otro aún no se le
        //   registró — por eso se ingiere la UNIÓN de los dos lados y la PK de social_message mata
        //   los duplicados exactos (72 de 5.584 en la validación).
        //
        // ⚠️ LO QUE NO VALE, aprendido midiendo (no suponer otra vez):
        //   · El nombre de fichero NO identifica: los 1:1 se llaman «Private Chat (N)» / «Chat
        //     privado (N)» — LOCALIZADO y con N = número de ventana. Detectar por nombre rompería
        //     con el idioma del cliente.
        //   · El prefijo `player_` del Channel ID NO significa privado: canales públicos viejos
        //     llevan `player_{entero}` y nuevos `player_{uuid}` — refleja CUÁNDO se creó el canal.
        //   · El interlocutor SOLO sale del cuerpo (el autor que no eres tú). En 85 sesiones del
        //     corpus solo hablas tú → interlocutor NULL, cubo «sin identificar»: no se adivina.
        //
        // `social_file` registra TODO fichero examinado (privado o no) con su mtime: así el
        // re-escaneo solo decodifica lo nuevo o cambiado, no 49.000 cabeceras cada vez.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS social_file (
                 file        TEXT PRIMARY KEY,
                 mtime       INTEGER NOT NULL,
                 private     INTEGER NOT NULL DEFAULT 0,
                 ingested_at TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS social_session (
                 channel_uuid TEXT NOT NULL,     -- private_{uuid}: identidad real de la conversacion
                 file         TEXT NOT NULL,
                 listener     TEXT NOT NULL,     -- cual de TUS personajes escribio este log
                 listener_id  INTEGER,           -- charID del nombre de fichero (los viejos no lo llevan)
                 started_at   INTEGER NOT NULL,  -- epoch del arranque de sesion (nombre de fichero)
                 PRIMARY KEY (channel_uuid, file)
             );
             CREATE INDEX IF NOT EXISTS idx_ss_uuid ON social_session(channel_uuid);
             CREATE TABLE IF NOT EXISTS fleet_op_balance (
                 -- El balance E1 de una op TERMINADA, congelado en su primer vistazo. Nació de
                 -- una pregunta de RoGiz7 sobre backups: el balance se calcula releyendo los
                 -- gamelogs bajo demanda, y si esos ficheros se borran, la op quedaba muda.
                 -- Congelado aquí, sobrevive a limpiezas, backups y PCs nuevos. JSON del OpStats
                 -- entero: el esquema de las estadisticas aun evoluciona y una columna por campo
                 -- obligaria a migrar en cada iteracion.
                 op_id       INTEGER PRIMARY KEY,
                 json        TEXT NOT NULL,
                 computed_at TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS social_message (
                 channel_uuid TEXT NOT NULL,
                 ts           INTEGER NOT NULL,
                 author       TEXT NOT NULL,
                 text         TEXT NOT NULL,
                 PRIMARY KEY (channel_uuid, ts, author, text)
             ) WITHOUT ROWID;
             CREATE INDEX IF NOT EXISTS idx_sm_ts ON social_message(channel_uuid, ts);",
        );
        // EL MOTOR HUMANO (N1 de documentacion/SPEC_MOTOR_HUMANO.md). Todo lo demás que guarda Koru
        // lo genera el juego; esto lo escribe el jugador, y es lo único que ESI no puede contradecir.
        //
        // ★ LA IDEA, y sale de una pregunta que dejó abierta RoGiz7 —«¿qué pasa cuando una tarea no
        //   se puede medir sola?»—: **la trampa está en «medir»**. Una tarea que Koru no puede medir
        //   no necesita medirse, necesita APARECER EN EL MOMENTO CORRECTO. Koru no sabe si hablaste
        //   con el FC, pero sabe que acabas de atracar en Jita (`location_track`), que tu trabajo
        //   terminó (`industry_job`) o que han llegado 2.000 Quake M a Jita (`asset_event`).
        //   **El valor no está en el check, está en el disparador** — y por eso las columnas
        //   `trigger_*` nacen aquí aunque N1 las deje vacías: el hueco es la mitad del diseño.
        //
        // ★ ESTO ABSORBE EL `asset_note` DE I3, que estaba diseñado y sin construir. Una nota
        //   pegada a un tipo EN una ubicación («este Tritanio es del proyecto de los Ishtar») es un
        //   caso particular de una nota pegada a cosas. Construir el motor genérico ahora evita
        //   levantar `asset_note` para tirarlo en tres semanas.
        //
        // `subject_id = 0` es del JUGADOR, no de un personaje: «reservado para el proyecto X» no es
        // de nadie en concreto y tiene que verse desde cualquier alt. Las de un personaje solo se
        // ven desde él (o desde Global).
        //
        // ⚠️ `note_anchor` es tabla HIJA y no dos columnas fijas, por dos motivos: (1) las preguntas
        // interesantes son POR ANCLA —«¿qué tengo apuntado sobre Jita?», «¿qué sé del Tritanio?»— y
        // así cada una es un índice, igual que se razonó en `activity_run_chars`; (2) el caso de
        // `asset_note` necesita DOS anclas a la vez (tipo + ubicación), y con columnas fijas habría
        // que decidir hoy cuántas caben. Una nota SIN ninguna ancla es válida: es la lista de la
        // compra.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS note (
                 id           INTEGER PRIMARY KEY AUTOINCREMENT,
                 subject_id   INTEGER NOT NULL DEFAULT 0,  -- 0 = del jugador, no de un personaje
                 body         TEXT NOT NULL,
                 created_at   TEXT NOT NULL,
                 updated_at   TEXT NOT NULL,
                 done_at      TEXT,                        -- NULL = abierta
                 pinned       INTEGER NOT NULL DEFAULT 0,
                 -- El hueco del disparador (N2). Vacío en N1, pero el modelo ya lo contempla.
                 trigger_kind TEXT NOT NULL DEFAULT '',     -- arrive | undock | job_done | asset...
                 trigger_id   INTEGER NOT NULL DEFAULT 0,   -- sistema, tipo, lo que pida el kind
                 trigger_at   TEXT,                         -- para las alarmas de puro tiempo (N3)
                 fired_at     TEXT,                         -- ya saltó: no repetir sin querer
                 trigger_once INTEGER NOT NULL DEFAULT 1    -- 1 = avisa una vez y se cierra sola
             );
             CREATE INDEX IF NOT EXISTS idx_note_subject ON note(subject_id);
             CREATE INDEX IF NOT EXISTS idx_note_done    ON note(done_at);
             CREATE INDEX IF NOT EXISTS idx_note_trigger ON note(trigger_kind, trigger_id);
             CREATE TABLE IF NOT EXISTS note_anchor (
                 note_id INTEGER NOT NULL REFERENCES note(id) ON DELETE CASCADE,
                 kind    TEXT NOT NULL,   -- system | type | location | character
                 id      INTEGER NOT NULL,
                 PRIMARY KEY (note_id, kind, id)
             );
             CREATE INDEX IF NOT EXISTS idx_nanchor_target ON note_anchor(kind, id);

             -- ★ N4: LAS PARTES DE UNA NOTA (idea de RoGiz7, 2026-08-31).
             -- Una nota deja de ser una frase y pasa a ser un PROYECTO: «los siete objetos que me
             -- faltan para X», «los cinco láseres que presté». El progreso (3/7) es lo que
             -- convierte apuntar algo en planificar algo.
             --
             -- Tabla HIJA y no un texto con saltos de línea, por la misma razón que note_anchor:
             -- cada parte se cierra SOLA cuando su disparador salta, y para eso tiene que ser una
             -- fila con estado propio, no una línea dentro de un párrafo.
             --
             -- Nace CON el hueco del disparador aunque la fase 1 no lo use — igual que hizo `note`
             -- en N1 y por lo mismo: cuando llegue, no hay migración que inventar.
             CREATE TABLE IF NOT EXISTS note_step (
                 id           INTEGER PRIMARY KEY AUTOINCREMENT,
                 note_id      INTEGER NOT NULL REFERENCES note(id) ON DELETE CASCADE,
                 body         TEXT NOT NULL,
                 pos          INTEGER NOT NULL DEFAULT 0,   -- el orden lo pone quien la escribe
                 done_at      TEXT,                          -- NULL = pendiente
                 -- Quién la cerró: 'mano' o el disparador que saltó. Sin esto, dentro de un mes no
                 -- se sabe si aquello llegó de verdad o si alguien lo dio por bueno.
                 done_by      TEXT NOT NULL DEFAULT '',
                 trigger_kind TEXT NOT NULL DEFAULT '',      -- asset | contract | …
                 trigger_id   INTEGER NOT NULL DEFAULT 0,    -- el tipo que se espera
                 -- CUÁNTOS hacen falta. 0 = «con que aparezca uno, vale». Con 5 aquí, la tarea no
                 -- se tacha hasta que HAY cinco: se mira el hangar, no la llegada — así vale igual
                 -- si vienen de un viaje o de tres, y sigue valiendo tras reiniciar Koru.
                 qty          INTEGER NOT NULL DEFAULT 0,
                 trigger_at   TEXT
             );
             CREATE INDEX IF NOT EXISTS idx_nstep_note ON note_step(note_id);",
        );
        // Runs MULTICUENTA (multibox): participantes de una run de abisal/CRAB. Tabla hija y no un
        // CSV en una columna, porque todas las preguntas interesantes son POR personaje («¿cuál
        // muere más?», «¿con cuál gano?») y un CSV no se consulta ni se indexa.
        //
        // SIN migración a propósito: una run sin filas aquí se comporta exactamente como hasta hoy
        // (su `character_id` es el único participante). Rellenar el histórico viejo sería inventar
        // un dato que nadie declaró. Idempotente, sin tocar LOGI_DATA_VERSION.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS activity_run_chars (
                 run_id       INTEGER NOT NULL REFERENCES activity_runs(id) ON DELETE CASCADE,
                 character_id INTEGER NOT NULL,
                 outcome      TEXT NOT NULL DEFAULT 'ok',   -- ok | dead | bail
                 ship_type_id INTEGER,
                 lost_value   REAL NOT NULL DEFAULT 0,
                 PRIMARY KEY (run_id, character_id)
             );
             CREATE INDEX IF NOT EXISTS idx_arc_char ON activity_run_chars(character_id);",
        );
        // ★ PLANES DE ESTUDIO GUARDADOS (2026-09-01). Hasta hoy el plan pegado vivía en un
        // `useState` y se evaporaba al cambiar de pestaña: calculabas 484 días y los perdías.
        //
        // DOS TABLAS, y la separación es la decisión de RoGiz7: **el plan es GLOBAL y se ancla
        // DESPUÉS** (un mismo plan puede acabar en varios pilotos). De ahí se deduce lo demás:
        //
        //  · El BODY se guarda CRUDO, tal y como el juego lo copia —con sus `<localized hint>`—.
        //    Guardar las líneas ya parseadas petrificaría el parser de HOY, y el `hint` trae de
        //    regalo el nombre en el idioma del cliente, que es el plan B cuando alguien lo pega
        //    desde un cliente no inglés.
        //
        //  · UN plan, TODOS los pilotos. El plan no se repite por personaje: al guardarlo se le
        //    hace una FOTO A CADA UNO (`skill_plan_target`), y al abrirlo se ve la fila de cada
        //    piloto con lo que le queda HOY y cuánto ha avanzado desde aquella foto.
        //    Por eso la foto se toma AL GUARDAR y no al anclar: si esperase al anclaje, un plan
        //    que nadie ancló no podría decir de nadie si avanza — que es justo la pregunta.
        //    ⚠️ La foto NO es una segunda verdad sobre lo que tienes —eso lo sigue mandando ESI en
        //    vivo, como los assets—: es el registro de dónde estabas. El progreso se calcula
        //    siempre contra ESI y se compara contra la foto; jamás al revés.
        //
        //  · `assigned` es OTRA cosa y por eso es una columna aparte: «a este piloto se lo he
        //    puesto de verdad». Marca la decisión, no habilita el progreso. Un plan puede acabar
        //    asignado a varios; ninguno deja de verse por no estar asignado.
        //
        //  · `rate_sp_min` NULL = al retratar no estaba entrenando nada, así que aquel cálculo fue
        //    modelo puro sin calibrar. Sin esta columna, meses después nadie sabría si la foto era
        //    comparable. Misma regla que `files=0` en las ops: la ceguera se guarda, no se rellena.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS skill_plan (
                 plan_id    INTEGER PRIMARY KEY AUTOINCREMENT,
                 name       TEXT NOT NULL,
                 body       TEXT NOT NULL,   -- el pegado CRUDO, sin parsear
                 created_at TEXT NOT NULL,
                 updated_at TEXT NOT NULL
             );
             CREATE TABLE IF NOT EXISTS skill_plan_target (
                 plan_id      INTEGER NOT NULL REFERENCES skill_plan(plan_id) ON DELETE CASCADE,
                 character_id INTEGER NOT NULL,
                 based_at     TEXT NOT NULL,
                 sp_left      INTEGER NOT NULL,   -- la foto: SP que le faltaban ese día
                 -- Minutos y ritmo van NULL cuando ese día no entrenaba nada. Un 0 aquí sería
                 -- rellenar la ceguera con un número, y el avance en tiempo saldría inventado.
                 -- El avance de verdad se mide en SP, que es una resta y siempre es cierta.
                 min_left     REAL,
                 rate_sp_min  REAL,
                 assigned     INTEGER NOT NULL DEFAULT 0,  -- 1 = se lo has puesto a él
                 PRIMARY KEY (plan_id, character_id)
             );
             CREATE INDEX IF NOT EXISTS idx_spt_char ON skill_plan_target(character_id);",
        );
        // ★★ EL OBSERVADOR DE ESTUDIOS (2026-09-01). Sin esto no puede existir el dominio de
        // Estudios en la Bitácora, porque la Bitácora FECHA cada escalón y de estudios no hay
        // ni una fecha en ningún sitio.
        //
        // Las tres vías para recuperar el pasado están cerradas y verificadas: el wallet dice qué
        // compraste, no qué estudiaste; **ESI no tiene historial de habilidades** (el cliente lo
        // enseña, pero lo resuelve él); y el gamelog no registra el fin de un entrenamiento.
        // Así que solo cabe que Koru MIRE, desde el día que se construya. Igual que el inventario:
        // el histórico empieza el día de la siembra y eso se dice en pantalla.
        //
        // ⚠️ SE GUARDAN CAMBIOS, NO FOTOS COMPLETAS. Una foto de ~400 skills × 9 personajes en
        // cada sync engordaría la base sin decir nada nuevo: el 99 % de las filas serían idénticas
        // a las de hace una hora.
        //   · `skill_seen`    = lo último que vimos de cada skill (se pisa; una fila por skill).
        //   · `skill_learned` = un nivel ganado. ESTO es lo que las medallas van a contar.
        //   · `skill_promise` = lo que la COLA prometía. La cola trae `finish_date`, así que si
        //     Koru vio la promesa antes de que se cumpliera, el nivel se fecha EXACTO.
        //   · `skill_watch`   = el día que empezamos a mirar a ese piloto.
        let _ = conn.execute_batch(
            "CREATE TABLE IF NOT EXISTS skill_seen (
                 character_id INTEGER NOT NULL,
                 skill_id     INTEGER NOT NULL,
                 level        INTEGER NOT NULL,
                 sp           INTEGER NOT NULL,
                 seen_at      TEXT NOT NULL,
                 PRIMARY KEY (character_id, skill_id)
             );
             CREATE TABLE IF NOT EXISTS skill_learned (
                 id           INTEGER PRIMARY KEY AUTOINCREMENT,
                 character_id INTEGER NOT NULL,
                 skill_id     INTEGER NOT NULL,
                 level        INTEGER NOT NULL,
                 -- La fecha que se ATRIBUYE. Con promesa cumplida es la del servidor; sin ella,
                 -- el extremo SUPERIOR de la ventana: nunca se afirma que algo pasó antes de lo
                 -- que se puede sostener.
                 at           TEXT NOT NULL,
                 exact        INTEGER NOT NULL DEFAULT 0,
                 -- Los bordes reales cuando NO es exacta. Guardarlos es lo que permite que la
                 -- pantalla diga «entre el 3 y el 12» en vez de fingir un día concreto.
                 desde        TEXT,
                 hasta        TEXT,
                 UNIQUE (character_id, skill_id, level)
             );
             CREATE INDEX IF NOT EXISTS idx_slearn_at ON skill_learned(at);
             CREATE INDEX IF NOT EXISTS idx_slearn_char ON skill_learned(character_id);
             CREATE TABLE IF NOT EXISTS skill_promise (
                 character_id   INTEGER NOT NULL,
                 skill_id       INTEGER NOT NULL,
                 finished_level INTEGER NOT NULL,
                 finish_date    TEXT NOT NULL,
                 seen_at        TEXT NOT NULL,
                 PRIMARY KEY (character_id, skill_id, finished_level)
             );
             CREATE TABLE IF NOT EXISTS skill_watch (
                 character_id INTEGER PRIMARY KEY,
                 seeded_at    TEXT NOT NULL
             );",
        );
        // ⚠️ MIGRACIÓN de un esquema que NUNCA se publicó (2026-09-01, mismo día).
        //
        // Durante el desarrollo hubo una versión intermedia con `anchored_at` en vez de `based_at`,
        // sin `assigned` y con `min_left NOT NULL`. Quien tuviera la app en marcha mientras se
        // editaba el Rust se quedó con ESA tabla, y `CREATE TABLE IF NOT EXISTS` no la arregla:
        // no toca las tablas que ya existen. El síntoma era `no such column: t.based_at`.
        //
        // Se reconstruye COPIANDO las filas, no borrando: aunque esta tabla no puede tener nada
        // valioso (el esquema vivió minutos), la regla es la regla — una migración no tira datos
        // porque el que la escribe crea que no hay ninguno.
        // `min_left` pasa a admitir NULL, que es el motivo de fondo: con seis personajes sin
        // entrenar, insertar NULL contra la tabla vieja habría petado en cada guardado.
        let vieja: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM pragma_table_info('skill_plan_target') WHERE name = 'anchored_at'",
                [],
                |r| r.get(0),
            )
            .unwrap_or(0);
        if vieja > 0 {
            let _ = conn.execute_batch(
                "ALTER TABLE skill_plan_target RENAME TO skill_plan_target_old;
                 CREATE TABLE skill_plan_target (
                     plan_id      INTEGER NOT NULL REFERENCES skill_plan(plan_id) ON DELETE CASCADE,
                     character_id INTEGER NOT NULL,
                     based_at     TEXT NOT NULL,
                     sp_left      INTEGER NOT NULL,
                     min_left     REAL,
                     rate_sp_min  REAL,
                     assigned     INTEGER NOT NULL DEFAULT 0,
                     PRIMARY KEY (plan_id, character_id)
                 );
                 INSERT INTO skill_plan_target
                     (plan_id, character_id, based_at, sp_left, min_left, rate_sp_min, assigned)
                 SELECT plan_id, character_id, anchored_at, sp_left, min_left, rate_sp_min, 0
                   FROM skill_plan_target_old;
                 DROP TABLE skill_plan_target_old;
                 CREATE INDEX IF NOT EXISTS idx_spt_char ON skill_plan_target(character_id);",
            );
        }
        // note: N2 del motor humano. `trigger_once` decide si el aviso salta UNA vez o CADA visita.
        //
        // Es la decisión de RoGiz7 (2026-08-11) contra mi propuesta, y gana por algo que yo no había
        // visto: con el flag explícito, una nota de «una vez» **se cierra sola al saltar**. La tarea
        // se avisa y se archiva sin que nadie toque nada. Con mi idea —«abierta = sigue saltando»—
        // eso era imposible, porque estar abierta era justo lo que la mantenía viva.
        //
        // Por defecto 1 (una vez): es lo que más se parece a una tarea, y equivocarse hacia el
        // silencio molesta menos que equivocarse hacia el ruido.
        let _ = conn.execute(
            "ALTER TABLE note ADD COLUMN trigger_once INTEGER NOT NULL DEFAULT 1",
            [],
        );
        // name_cache: columna añadida en fase 3b (último sistema reportado del piloto).
        let _ = conn.execute("ALTER TABLE name_cache ADD COLUMN last_system_id INTEGER", []);
        // personal_projects: filtro opcional (nave/mineral/sistema) añadido en 0.18.4.
        let _ = conn.execute("ALTER TABLE personal_projects ADD COLUMN param_kind TEXT NOT NULL DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE personal_projects ADD COLUMN param_id INTEGER NOT NULL DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE personal_projects ADD COLUMN param_ids TEXT NOT NULL DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE personal_projects ADD COLUMN param_name TEXT NOT NULL DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE personal_projects ADD COLUMN mode TEXT NOT NULL DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE personal_projects ADD COLUMN completed_at TEXT NOT NULL DEFAULT ''", []);
        // gamelog_parsed: builds tempranos de la Fase B crearon la columna `offset` (palabra reservada)
        // y CREATE IF NOT EXISTS no la recrea → añadir `read_offset`. Idempotente.
        let _ = conn.execute("ALTER TABLE gamelog_parsed ADD COLUMN read_offset INTEGER NOT NULL DEFAULT 0", []);
        // Si hubo escaneos fallidos (logi_ledger con residuo pero nada trackeado), limpiar de una vez.
        let tracked: i64 = conn
            .query_row("SELECT COUNT(*) FROM gamelog_parsed", [], |r| r.get(0))
            .unwrap_or(0);
        if tracked == 0 {
            let _ = conn.execute("DELETE FROM logi_ledger", []);
        }
        // Fósiles de un ingestor antiguo: filas de mining_ledger con type_id -1 (mena perdida para
        // siempre — la ventana de ESI de esa época pasó). El código actual no puede crearlas (ESI
        // exige type_id; el gamelog usa 0 para lo irresoluble) y esa era ya la cubre el gamelog
        // CON la mena real, así que solo estorban: cajón "#-1" en desgloses y riesgo de doble
        // conteo en el empalme. Idempotente y barato: tras la primera pasada borra 0 filas.
        let _ = conn.execute("DELETE FROM mining_ledger WHERE type_id < 0", []);
        // logi_pilots: columnas añadidas en 0.20.0 (nave, módulo y HP por tipo).
        let _ = conn.execute("ALTER TABLE logi_pilots ADD COLUMN ship TEXT NOT NULL DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE logi_pilots ADD COLUMN module TEXT NOT NULL DEFAULT ''", []);
        let _ = conn.execute("ALTER TABLE logi_pilots ADD COLUMN hp_shield REAL NOT NULL DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE logi_pilots ADD COLUMN hp_armor REAL NOT NULL DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE logi_pilots ADD COLUMN hp_hull REAL NOT NULL DEFAULT 0", []);
        // signatures: enlace suave a exploration_log (marcar firma "hecha" sin borrarla → permite
        // deshacer). NULL = pendiente. Migración estructural NO destructiva (no toca datos ni exige
        // reparse de gamelog): en BD nuevas ya viene en schema.sql, en las viejas la añade este ALTER.
        let _ = conn.execute("ALTER TABLE signatures ADD COLUMN done_log_id INTEGER", []);
        // signatures/exploration_log: entrada al sitio ("estoy en ella") → con done_at da la duración.
        // Estructural NO destructiva, igual que done_log_id: nuevas BD lo traen en schema.sql.
        let _ = conn.execute("ALTER TABLE signatures ADD COLUMN entered_at TEXT", []);
        let _ = conn.execute("ALTER TABLE exploration_log ADD COLUMN entered_at TEXT", []);
        // Versionado de DATOS de logi (agregados reconstruidos del gamelog), separado del esquema.
        // Historial de versiones: v1 pilotos; v2 nombre "="; v3 nave "="; v4 solo personajes reales +
        // módulo + HP por tipo; v5 logi_daily (desglose por día); v6 fix is_char (excluir drones/NPC/
        // estructuras de la tabla de pilotos); v7 totales fieles a jugadores (tampoco en logi_ledger).
        //
        // PRODUCCIÓN — reprocesado NO destructivo y perezoso: al arrancar NO borramos nada. Si la
        // versión de datos guardada es anterior a la actual, solo dejamos una marca "reparse pendiente".
        // El borrado + parse limpio ocurre en el PRÓXIMO escaneo y SOLO si hay logs (ver scan_gamelogs
        // + logi_reset_for_reparse). Así, borrar o mover la carpeta de logs jamás destruye el histórico
        // ya volcado en la BD: en el peor caso el usuario conserva los datos previos hasta poder reescanear.
        // gamelog_mining: columna `crit` (bonus de extracción crítica de Equinox) añadida en v11.
        let _ = conn.execute("ALTER TABLE gamelog_mining ADD COLUMN crit INTEGER NOT NULL DEFAULT 0", []);
        // gamelog_combat: columnas de DPS (segundos activos y pico por segundo) añadidas en v15.
        let _ = conn.execute("ALTER TABLE gamelog_combat ADD COLUMN active_secs INTEGER NOT NULL DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE gamelog_combat ADD COLUMN peak_dps INTEGER NOT NULL DEFAULT 0", []);
        // v18: fallos (dados = puntería, recibidos = evasión) y desperdicio atribuido a su mena.
        let _ = conn.execute("ALTER TABLE gamelog_combat ADD COLUMN misses_done INTEGER NOT NULL DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE gamelog_combat ADD COLUMN misses_taken INTEGER NOT NULL DEFAULT 0", []);
        let _ = conn.execute("ALTER TABLE gamelog_mining ADD COLUMN waste INTEGER NOT NULL DEFAULT 0", []);
        // N4: cuántas unidades pide una tarea. Las que ya existían piden 0 = «con una vale», que es
        // exactamente como se comportaban antes de haber columna.
        let _ = conn.execute("ALTER TABLE note_step ADD COLUMN qty INTEGER NOT NULL DEFAULT 0", []);
        // Plan, fase 3a: la forma de viajar. La tabla `plan` no ha salido en ninguna release, pero
        // las BD de desarrollo ya la tienen sin esta columna. NULL = a puertas, como antes.
        let _ = conn.execute("ALTER TABLE plan ADD COLUMN forma_id INTEGER REFERENCES forma_viaje(id)", []);
        // Plan, fase 3b: el salto intermedio aceptado por el piloto. NULL = ninguno, como antes.
        let _ = conn.execute("ALTER TABLE plan_stop ADD COLUMN via_system_id INTEGER", []);
        // Plan, 28-11: el tipo de cyno del salto. NULL = a mano, que es como se leen las de antes.
        let _ = conn.execute("ALTER TABLE forma_viaje ADD COLUMN tipo_cyno TEXT", []);
        // v8: Fase C — el scan también puebla gamelog_mining/bounty/jumps → reparse una vez.
        // v9: + desperdicio de minería (gamelog_mining_waste) → reparse una vez.
        // v10: reparse LIMPIO para deshacer un doble conteo de gamelog_mining/bounty/jumps que quedó
        //      rancio de builds intermedios (el reset actual ya borra todas las tablas juntas).
        // v11: + crítico de minería (columna crit); base+crit = total ESI → reparse limpio.
        // v12: + combate (gamelog_combat: daño hecho/recibido, golpes, wrecking) → reparse una vez.
        // v13: combate agregado EN MEMORIA por día/rata antes de escribir (v12 hacía 1 escritura por
        //      golpe → el escaneo se arrastraba en ficheros de rateo). Reparse limpio con el código rápido.
        // v14: normaliza el nombre de mena (corta el sufijo Equinox " con un residuo perdido de X
        //      unidades." que fragmentaba la misma mena en varias filas) → reparse.
        // v15: nombres de rata canónicos (quita sufijo "*") + tabla gamelog_rat_alias (ES→EN sacada
        //      del propio log) para unificar los años con el cliente en español → reparse.
        // v16: parsers BILINGÜES (EN+ES). Los gamelogs en inglés (años enteros) no casaban con ningún
        //      patrón y eran invisibles. + sufijo de residuo en inglés al limpiar el nombre de mena.
        // v17: fix del bounty ×100 en los logs viejos, que escriben decimales ("1.104.375,00 ISK").
        //      El parser bilingüe de v16 filtraba TODOS los dígitos y se comía la coma decimal.
        // v18: PvP del gamelog (#45): tabla gamelog_pvp (daño/golpes/fallos contra jugadores,
        //      drones y estructuras, con piloto/ticker/nave). De paso arregla DOS venenos: los
        //      golpes a estructuras registraban el SISTEMA como rata ("N3-QRS"), y los fallos
        //      recibidos de jugador se contaban como fallos propios.
        // v19: fix de la era 2026: el "preferir hint" de v18 se comía el `)` tras la nave
        //      localizada y TODO el PvP de 2026 caía como rata ("Hoeybye[UKMF](Scimitar").
        //      Entidad/fallos/boosts vuelven al texto VISIBLE plano (el hint cambia de idioma
        //      según la era); `*` suelto limpiado en nombre/nave/módulo.
        const LOGI_DATA_VERSION: i64 = 19;
        let uv: i64 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap_or(0);
        // Semilla al introducir `meta`: la versión de datos heredada = la última user_version que forzó
        // un reparse en el build anterior (comparten numerado). Así, quien ya reprocesó a v7 NO queda
        // marcado como pendiente; quien venga de una versión vieja (o BD nueva) sí.
        let _ = conn.execute(
            "INSERT OR IGNORE INTO meta (key, value) VALUES ('logi_data_version', ?1)",
            rusqlite::params![uv.to_string()],
        );
        let ldv: i64 = conn
            .query_row("SELECT value FROM meta WHERE key='logi_data_version'", [], |r| r.get::<_, String>(0))
            .ok()
            .and_then(|s| s.parse().ok())
            .unwrap_or(0);
        if ldv < LOGI_DATA_VERSION {
            let _ = conn.execute(
                "INSERT INTO meta (key, value) VALUES ('logi_reparse_pending', ?1) \
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                rusqlite::params![LOGI_DATA_VERSION.to_string()],
            );
        }
        // user_version queda como versión de ESQUEMA (migraciones estructurales, no destructivas).
        if uv < 7 {
            let _ = conn.pragma_update(None, "user_version", 7);
        }

        // Al cambiar la fecha de compatibilidad de ESI, las respuestas ya cacheadas pueden tener un
        // ESQUEMA viejo (p. ej. faltarían campos nuevos como achievement_score/character_title_id).
        // Invalidamos la caché ESI UNA vez al detectar el cambio: se repuebla perezosamente al usar
        // cada vista, respetando el ritmo/rate-limit. (esi_cache es solo caché, no dato de verdad.)
        let stored_compat: String = conn
            .query_row("SELECT value FROM meta WHERE key='esi_compat_date'", [], |r| r.get(0))
            .unwrap_or_default();
        if stored_compat != crate::config::ESI_COMPATIBILITY_DATE {
            let _ = conn.execute("DELETE FROM esi_cache", []);
            let _ = conn.execute(
                "INSERT INTO meta (key, value) VALUES ('esi_compat_date', ?1) \
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                rusqlite::params![crate::config::ESI_COMPATIBILITY_DATE],
            );
        }
        // El gamelog escribe a veces `Veldspar*` (asterisco cosmético del nombre visible). Hasta ahora
        // `clean_ore` no lo quitaba y esa mena vivía como una fila aparte que no resolvía a ningún
        // typeID. Ya está arreglado en el parser, pero fundimos las filas viejas aquí para no obligar a
        // otro reescaneo de 6,6 GB. Una sola vez, marcado en `meta`.
        let star_done: String = conn
            .query_row("SELECT value FROM meta WHERE key='ore_star_merged'", [], |r| r.get(0))
            .unwrap_or_default();
        if star_done.is_empty() {
            let _ = conn.execute_batch(
                "BEGIN; \
                 INSERT INTO gamelog_mining (character_id, date, ore, units, crit, cycles, waste) \
                   SELECT character_id, date, rtrim(ore,'*'), units, crit, cycles, waste \
                   FROM gamelog_mining WHERE ore LIKE '%*' \
                 ON CONFLICT(character_id,date,ore) DO UPDATE SET \
                   units = units + excluded.units, crit = crit + excluded.crit, \
                   cycles = cycles + excluded.cycles, waste = waste + excluded.waste; \
                 DELETE FROM gamelog_mining WHERE ore LIKE '%*'; \
                 INSERT INTO gamelog_mining_sys (character_id, date, system, ore, units, crit) \
                   SELECT character_id, date, system, rtrim(ore,'*'), units, crit \
                   FROM gamelog_mining_sys WHERE ore LIKE '%*' \
                 ON CONFLICT(character_id,date,system,ore) DO UPDATE SET \
                   units = units + excluded.units, crit = crit + excluded.crit; \
                 DELETE FROM gamelog_mining_sys WHERE ore LIKE '%*'; \
                 COMMIT;",
            );
            let _ = conn.execute(
                "INSERT INTO meta (key, value) VALUES ('ore_star_merged','1') \
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                [],
            );
        }

        // ★ Las correcciones de intel de una persona pasan al modelo de lista (2026-09-19). Copia,
        // no mueve: `intel_alias` se queda intacta para que una versión anterior siga leyéndola.
        // Ver el comentario de `intel_alias_linea` en schema.sql.
        let alias_v2: String = conn
            .query_row("SELECT value FROM meta WHERE key='intel_alias_v2'", [], |r| r.get(0))
            .unwrap_or_default();
        if alias_v2.is_empty() {
            let _ = conn.execute_batch(
                "BEGIN; \
                 INSERT OR IGNORE INTO intel_alias_linea (texto, created_at) \
                   SELECT texto, created_at FROM intel_alias; \
                 INSERT OR IGNORE INTO intel_alias_item (texto, tipo, entity_id, display_name) \
                   SELECT texto, 'piloto', character_id, display_name FROM intel_alias; \
                 COMMIT;",
            );
            let _ = conn.execute(
                "INSERT INTO meta (key, value) VALUES ('intel_alias_v2','1') \
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                [],
            );
        }

        crate::medir_arranque::tramo("Db::open · ALTER, migraciones y limpiezas", t_alter);
        let db = Db {
            conn: crate::medir_arranque::CandadoBd::new(conn),
        };
        // Diccionario ES→EN de ratas desde el SDE. Es catálogo, no dato del usuario: sembrarlo aquí
        // canoniza retroactivamente los años con el cliente en español SIN reescanear nada.
        let t0 = std::time::Instant::now();
        let _ = db.seed_rat_alias();
        crate::medir_arranque::tramo("Db::open · diccionario de ratas", t0);
        Ok(db)
    }
}

/// Registro de personaje para la UI.
#[derive(Debug, Clone, serde::Serialize)]
pub struct CharacterRow {
    pub character_id: i64,
    pub name: String,
    pub scopes: Vec<String>,
    pub last_sync: Option<String>,
    /// Token retirado: sigue su histórico, pero ya no habla con EVE. Ver `character_revoke`.
    pub sin_acceso: bool,
}

impl Db {
    /// Inserta o actualiza un personaje tras un login.
    pub fn upsert_character(
        &self,
        character_id: i64,
        name: &str,
        scopes: &[String],
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let scopes_str = scopes.join(" ");
        conn.execute(
            "INSERT INTO characters (character_id, name, scopes, added_at)
             VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(character_id) DO UPDATE SET
                name = excluded.name,
                scopes = excluded.scopes,
                -- ★ VOLVER A ENTRAR DEVUELVE EL ACCESO (2026-09-02). Sin esta línea, un personaje
                -- desconectado que volvía a conceder acceso se quedaba marcado para siempre: el
                -- login iba bien, el token estaba, y `auto_sync` lo seguía saltando en silencio.
                -- El fallo de fondo era tener DOS verdades sobre lo mismo — un token válido y una
                -- marca que decía lo contrario. Manda el hecho: si acabas de iniciar sesión,
                -- tienes acceso, y la marca se apaga sola.
                sin_acceso = 0",
            rusqlite::params![character_id, name, scopes_str, now],
        )?;
        Ok(())
    }

    pub fn list_characters(&self) -> AppResult<Vec<CharacterRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT character_id, name, scopes, last_sync, \
                    COALESCE(sin_acceso, 0) FROM characters ORDER BY name",
        )?;
        let rows = stmt
            .query_map([], |r| {
                let scopes: String = r.get::<_, Option<String>>(2)?.unwrap_or_default();
                Ok(CharacterRow {
                    character_id: r.get(0)?,
                    name: r.get(1)?,
                    scopes: scopes.split_whitespace().map(|s| s.to_string()).collect(),
                    last_sync: r.get(3)?,
                    sin_acceso: r.get::<_, i64>(4)? != 0,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// PASO 1 de cerrar sesión: marca al personaje SIN ACCESO. No borra ni una fila.
    ///
    /// El token se retira aparte (keyring). Esto es lo que hace que el personaje siga existiendo
    /// —con todo su histórico visible— pero deje de sincronizar: es lo que permite que el borrado
    /// sea una segunda decisión, tomada con calma, y no un efecto colateral de querer desconectar.
    pub fn character_revoke(&self, character_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE characters SET sin_acceso = 1 WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        Ok(())
    }

    /// ★★ PASO 2: BORRADO DE VERDAD, por BARRIDO DEL ESQUEMA EN EJECUCIÓN.
    ///
    /// La lista de tablas NO se escribe a mano, y no es manía: se intentó dos veces y las dos se
    /// quedaron tablas fuera. Un barrido del código fuente tampoco vale —lo probamos: las tablas
    /// viven repartidas entre `schema.sql` y el Rust, y el recuento salía distinto según dónde
    /// mirases—. **Solo la base de datos en marcha sabe qué tablas hay.** Con la lista a mano,
    /// cada tabla nueva se quedaba fuera EN SILENCIO: datos que el usuario cree borrados y siguen
    /// ahí. Medido el 2026-09-02: 44 tablas con `character_id` y solo 10 se limpiaban.
    ///
    /// ⚠️ EXCEPCIONES, y son necesarias porque `character_id` NO siempre significa «esto es tuyo»:
    ///   · `name_cache` — ahí es el id de la persona NOMBRADA. Es el diccionario global de nombres
    ///     de New Eden, no datos de tu piloto.
    ///   · `intel_sightings` — es el id del piloto AVISTADO. Borrar por ahí no quita datos suyos:
    ///     borra tu histórico de intel.
    ///   · `intel_alias` — es el id del HOSTIL que tú declaraste. Es la misma familia que las dos de
    ///     arriba y **se me pasó el día que creé la tabla**: la trampa está escrita cuatro líneas más
    ///     arriba y aun así hubo que cazarla en el repaso previo a la release. ➡️ **Cada tabla nueva
    ///     con `character_id` se lee preguntando de QUIÉN es ese id, no si la columna existe.**
    /// Cualquier tabla nueva entra al barrido por defecto: es preferible a dejarse datos que el
    /// usuario ha pedido borrar. Lo que evita que eso sea peligroso es el INFORME que devuelve —
    /// tabla a tabla y con filas—, porque un borrado que no dice qué borró es exactamente el
    /// problema que estamos arreglando.
    ///
    /// ★★ Y LA MISMA IDEA ESTÁ ESCRITA CON DOS NOMBRES (2026-09-09, salió al preparar la primera
    /// ejecución real de esto sobre su BD). El barrido preguntaba solo por `character_id`, pero
    /// `achievements_unlocked` y `personal_projects` llaman a ese campo **`subject_id`** — así que
    /// las medallas y los proyectos del personaje borrado se quedaban, en silencio. Es la MISMA
    /// forma del problema que obliga a borrar `skill_watch`: si lo vuelves a añadir, aparece con
    /// medallas ya desbloqueadas y fechadas de antes de existir.
    /// En las dos, `subject_id = 0` significa **global** (la vista de todos), y un `character_id`
    /// nunca es 0 — por eso barrer por ahí no puede llevarse lo global. Aun así hay una guarda
    /// explícita abajo: en una operación destructiva, «no puede pasar» no es una defensa.
    ///
    /// ⚠️ `note` va a las EXCEPCIONES aunque tenga `subject_id`: una nota es del JUGADOR, y eso
    /// está prometido en la interfaz antes de borrar. Y ojo con la forma de la lista, que es lo que
    /// la hace distinta de la lista a mano que falló: esto enumera lo que se SALVA, no lo que se
    /// borra. Una tabla nueva entra al barrido sola; el fallo silencioso de antes era al revés.
    /// `fleet_op.boss_id` y `social_session.listener_id` NO se barren, también a propósito y
    /// también dicho en pantalla.
    pub fn character_purge(&self, character_id: i64) -> AppResult<Vec<(String, usize)>> {
        const EXCEPCIONES: [&str; 4] = ["name_cache", "intel_sightings", "note", "intel_alias"];
        const COLUMNAS: [&str; 2] = ["character_id", "subject_id"];
        // Un 0 aquí barrería TODO lo global (`subject_id = 0`). No debería llegar nunca, y por eso
        // mismo se planta: lo destructivo no se protege con una suposición.
        if character_id <= 0 {
            return Err(AppError::Other(
                "character_purge: id inválido; no se borra nada".into(),
            ));
        }
        let conn = self.conn.lock().unwrap();
        let tablas: Vec<String> = {
            let mut stmt = conn.prepare(
                "SELECT name FROM sqlite_master \
                 WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
            )?;
            let v = stmt
                .query_map([], |r| r.get::<_, String>(0))?
                .collect::<Result<Vec<_>, _>>()?;
            v
        };
        let tx = conn.unchecked_transaction()?;
        let mut informe: Vec<(String, usize)> = Vec::new();
        for t in tablas {
            if EXCEPCIONES.contains(&t.as_str()) || t == "characters" {
                continue; // `characters` va la última, ver abajo
            }
            // ¿Qué columnas tiene? Se le pregunta a la BD, no al código.
            // ⚠️ El `let v = …; v` NO es de adorno: si el `collect` es la última expresión del
            // bloque, el temporal que aún tiene prestado a `stmt` vive hasta el final del bloque y
            // `stmt` muere antes (E0597). Es el mismo patrón que la consulta de tablas de arriba.
            let cols: Vec<String> = {
                let mut stmt = tx.prepare(&format!("PRAGMA table_info({t})"))?;
                let v = stmt
                    .query_map([], |r| r.get::<_, String>(1))?
                    .collect::<Result<Vec<_>, _>>()?;
                v
            };
            // Una tabla puede llamarlo de una forma o de otra, nunca de las dos: se para en la
            // primera que exista para no borrar dos veces ni contar la misma fila dos veces.
            let Some(col) = COLUMNAS.iter().find(|c| cols.iter().any(|x| x == *c)) else {
                continue;
            };
            let n = tx.execute(
                &format!("DELETE FROM {t} WHERE {col} = ?1"),
                rusqlite::params![character_id],
            )?;
            if n > 0 {
                // El informe dice POR QUÉ COLUMNA se borró cuando no es la de siempre: si algún día
                // esto se lleva algo que no debía, el informe tiene que permitir verlo sin leer
                // el código.
                let etiqueta = if *col == "character_id" {
                    t
                } else {
                    format!("{t} ({col})")
                };
                informe.push((etiqueta, n));
            }
        }
        // ⚠️ `run_loot` NO tiene `character_id` ni `subject_id`, así que el barrido genérico de
        // arriba **no la ve**: se va en cascada con su run (`ON DELETE CASCADE`). Eso funciona y
        // está medido… pero depende de que `PRAGMA foreign_keys` siga en ON. Aquí se limpia lo que
        // haya quedado suelto, que no es una tabla más en la lista a mano: es una limpieza de
        // HUÉRFANOS —filas que apuntan a una run que ya no existe—, así que no puede llevarse nada
        // de nadie. Si el pragma está donde debe, borra 0 filas y no aparece en el informe.
        let n = tx.execute(
            "DELETE FROM run_loot WHERE run_id NOT IN (SELECT id FROM activity_runs)",
            [],
        )?;
        if n > 0 {
            informe.push(("run_loot (huérfanos)".to_string(), n));
        }
        // Y su gemela de exploración, por lo mismo y con la misma medida detrás: con el pragma en
        // ON este DELETE borra 0; con el pragma apagado, medido en SQLite, dejaría una huérfana por
        // cada sitio del personaje borrado.
        let n = tx.execute(
            "DELETE FROM exploration_loot WHERE log_id NOT IN (SELECT id FROM exploration_log)",
            [],
        )?;
        if n > 0 {
            informe.push(("exploration_loot (huérfanos)".to_string(), n));
        }
        // La fila del personaje, al final: si algo fallara antes, la transacción lo deshace entero
        // y el personaje sigue ahí. Al revés —borrarlo primero— dejaría huérfano todo lo demás.
        let n = tx.execute(
            "DELETE FROM characters WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        if n > 0 {
            informe.push(("characters".to_string(), n));
        }
        tx.commit()?;
        informe.sort_by(|a, b| b.1.cmp(&a.1)); // lo más gordo arriba
        Ok(informe)
    }

    /// ⚠️ OBSOLETA Y SIN USAR desde el 2026-09-02 — **NO VOLVER A LLAMARLA**. Es el borrado a mano
    /// que se dejaba 34 de las 44 tablas con `character_id`: prometía borrar tus datos y borraba
    /// una cuarta parte. Se conserva solo como recordatorio de por qué el barrido de
    /// `character_purge` se hace preguntándole a la base de datos y no escribiendo una lista.
    pub fn delete_character(&self, character_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM characters WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        conn.execute(
            "DELETE FROM killmails WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        conn.execute(
            "DELETE FROM esi_cache WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        conn.execute(
            "DELETE FROM wallet_journal WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        conn.execute(
            "DELETE FROM mining_ledger WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        // ★ ESTUDIOS (2026-09-01). `skill_watch` es el que hace esto OBLIGATORIO y no una
        // cuestión de limpieza: si se queda, quitar un personaje y volver a añadirlo dejaría al
        // observador comparando los niveles de HOY contra los de hace meses, y escribiría una
        // ráfaga de aprendizajes falsos fechados hoy. Sin error y sin síntoma — y contaminando
        // justo el dato que van a contar las medallas.
        // Se borra el personaje, no el plan: `skill_plan` es global y sobrevive; lo que se va es
        // su foto contra él, que sin el piloto no significa nada.
        for t in [
            "skill_seen",
            "skill_learned",
            "skill_promise",
            "skill_watch",
            "skill_plan_target",
        ] {
            conn.execute(
                &format!("DELETE FROM {t} WHERE character_id = ?1"),
                rusqlite::params![character_id],
            )?;
        }
        Ok(())
    }

    pub fn touch_last_sync(&self, character_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE characters SET last_sync = ?2 WHERE character_id = ?1",
            rusqlite::params![character_id, now],
        )?;
        Ok(())
    }
}

// --- Caché de respuestas ESI (ETag / Expires) ---

#[derive(Debug, Clone)]
pub struct CacheEntry {
    pub etag: Option<String>,
    pub expires: Option<String>, // RFC3339
    pub payload: String,         // JSON crudo
    /// ★ `X-Pages` de la respuesta. Se GUARDA porque si no, una respuesta servida desde caché (o
    /// un 304) no sabría cuántas páginas hay — y volveríamos a sondear a ciegas, que es justo lo
    /// que estamos quitando.
    pub pages: Option<i64>,
}

impl Db {
    pub fn get_cache(&self, character_id: i64, endpoint: &str) -> AppResult<Option<CacheEntry>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT etag, expires, payload, pages FROM esi_cache
              WHERE character_id = ?1 AND endpoint = ?2",
        )?;
        let mut rows = stmt.query(rusqlite::params![character_id, endpoint])?;
        if let Some(r) = rows.next()? {
            Ok(Some(CacheEntry {
                etag: r.get(0)?,
                expires: r.get(1)?,
                payload: r.get(2)?,
                pages: r.get(3).ok().flatten(),
            }))
        } else {
            Ok(None)
        }
    }

    /// Borra una entrada de caché concreta: fuerza que la próxima petición sea un GET
    /// fresco sin If-None-Match (para el "sincronizar AHORA" manual).
    pub fn delete_cache(&self, character_id: i64, endpoint: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM esi_cache WHERE character_id = ?1 AND endpoint = ?2",
            rusqlite::params![character_id, endpoint],
        )?;
        Ok(())
    }

    pub fn put_cache(
        &self,
        character_id: i64,
        endpoint: &str,
        etag: Option<&str>,
        expires: Option<&str>,
        payload: &str,
        pages: Option<i64>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO esi_cache (character_id, endpoint, etag, expires, payload, pages)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(character_id, endpoint) DO UPDATE SET
                etag = excluded.etag,
                expires = excluded.expires,
                payload = excluded.payload,
                -- Un 304 no siempre repite X-Pages: si viene vacío, se conserva el que había.
                pages = COALESCE(excluded.pages, esi_cache.pages)",
            rusqlite::params![character_id, endpoint, etag, expires, payload, pages],
        )?;
        Ok(())
    }
}

// --- Mining ledger acumulado ---

impl Db {
    pub fn upsert_mining(
        &self,
        character_id: i64,
        date: &str,
        system_id: i64,
        type_id: i64,
        quantity: i64,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO mining_ledger (character_id, date, system_id, type_id, quantity)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(character_id, date, system_id, type_id)
             DO UPDATE SET quantity = excluded.quantity",
            rusqlite::params![character_id, date, system_id, type_id, quantity],
        )?;
        Ok(())
    }

    fn mining_where(character_id: Option<i64>) -> String {
        match character_id {
            Some(cid) => format!("WHERE character_id = {cid}"),
            None => String::new(),
        }
    }

    /// (total_units, entries) del ledger acumulado.
    pub fn mining_totals(&self, character_id: Option<i64>) -> AppResult<(i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let r = conn.query_row(
            &format!("SELECT COALESCE(SUM(quantity),0), COUNT(*) FROM mining_ledger {w}"),
            [],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)),
        )?;
        Ok(r)
    }

    /// Top minerales por cantidad (type_id, sum).
    pub fn mining_by_type(
        &self,
        character_id: Option<i64>,
        limit: i64,
    ) -> AppResult<Vec<(i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let mut stmt = conn.prepare(&format!(
            "SELECT type_id, SUM(quantity) q FROM mining_ledger {w} GROUP BY type_id ORDER BY q DESC LIMIT ?1"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![limit], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Cantidad minada por sistema (para el mapa).
    pub fn mining_by_system(&self, character_id: Option<i64>) -> AppResult<Vec<(i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let mut stmt = conn.prepare(&format!(
            "SELECT system_id, SUM(quantity) q FROM mining_ledger {w} GROUP BY system_id"
        ))?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Entradas recientes (date, system_id, type_id, quantity).
    pub fn mining_recent(
        &self,
        character_id: Option<i64>,
        limit: i64,
    ) -> AppResult<Vec<(String, i64, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let mut stmt = conn.prepare(&format!(
            "SELECT date, system_id, type_id, quantity FROM mining_ledger {w}
             ORDER BY date DESC LIMIT ?1"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![limit], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Todas las filas de minería (date, system, type, quantity, character) para series temporales.
    pub fn mining_rows_full(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(Option<String>, i64, i64, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, system_id, type_id, quantity, character_id FROM mining_ledger
             WHERE (?1 IS NULL OR character_id = ?1) AND date IS NOT NULL",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok((
                    r.get::<_, Option<String>>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Periodos (YYYY-MM) con minería (desc).
    pub fn mining_periods(&self, character_id: Option<i64>) -> AppResult<Vec<String>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let join = if w.is_empty() { "WHERE" } else { "AND" };
        let mut stmt = conn.prepare(&format!(
            "SELECT DISTINCT substr(date,1,7) ym FROM mining_ledger {w} {join} date IS NOT NULL ORDER BY ym DESC"
        ))?;
        let out = stmt
            .query_map([], |r| r.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(out)
    }

    /// (type_id, unidades) minados en un mes (YYYY-MM).
    pub fn mining_by_type_period(
        &self,
        character_id: Option<i64>,
        period: &str,
    ) -> AppResult<Vec<(i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let join = if w.is_empty() { "WHERE" } else { "AND" };
        let mut stmt = conn.prepare(&format!(
            "SELECT type_id, SUM(quantity) q FROM mining_ledger {w} {join} substr(date,1,7) = ?1
             GROUP BY type_id ORDER BY q DESC"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![period], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// (system_id, unidades) minados en un mes (YYYY-MM).
    pub fn mining_by_system_period(
        &self,
        character_id: Option<i64>,
        period: &str,
    ) -> AppResult<Vec<(i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let join = if w.is_empty() { "WHERE" } else { "AND" };
        let mut stmt = conn.prepare(&format!(
            "SELECT system_id, SUM(quantity) q FROM mining_ledger {w} {join} substr(date,1,7) = ?1
             GROUP BY system_id ORDER BY q DESC"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![period], |r| Ok((r.get(0)?, r.get(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// (mes YYYY-MM, type_id, unidades) de todo el histórico, para la tendencia.
    pub fn mining_monthly_by_type(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(String, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let w = Self::mining_where(character_id);
        let join = if w.is_empty() { "WHERE" } else { "AND" };
        let mut stmt = conn.prepare(&format!(
            "SELECT substr(date,1,7) ym, type_id, SUM(quantity) q FROM mining_ledger {w} {join} date IS NOT NULL
             GROUP BY ym, type_id ORDER BY ym ASC"
        ))?;
        let rows = stmt
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }
}

/// Estado de un miembro dentro de una op grabada. Lo comparte `db` con los comandos para poder
/// DIFERENCIAR: lo que se guarda es el cambio, no el sondeo.
#[derive(Debug, Clone, PartialEq, serde::Serialize)]
pub struct FleetMemberState {
    pub ship_type_id: Option<i64>,
    pub system_id: Option<i64>,
    pub station_id: Option<i64>,
    pub wing_id: Option<i64>,
    pub squad_id: Option<i64>,
    pub role: Option<String>,
    pub present: bool,
}

// --- Trabajos de industria acumulados (ver el porqué del esquema en `open`) ---

/// Una fila de `industry_job` tal cual, para que los comandos la vistan con nombres.
#[derive(Debug, Clone, serde::Serialize)]
pub struct IndustryJobRow {
    pub job_id: i64,
    pub character_id: i64,
    pub activity_id: i64,
    pub blueprint_type_id: i64,
    pub product_type_id: Option<i64>,
    pub runs: i64,
    pub successful_runs: Option<i64>,
    pub probability: Option<f64>,
    pub cost: Option<f64>,
    pub status: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub completed_date: Option<String>,
}

impl Db {
    /// Guarda (o actualiza) un trabajo de industria. Los campos van sueltos a propósito: `db` no
    /// conoce los tipos de `esi`, y así el upsert vale igual para jobs de personaje y de corp.
    ///
    /// `first_seen` se CONSERVA con COALESCE sobre el valor ya guardado: es la primera vez que Koru
    /// vio el trabajo, no la última. Pisarlo convertiría el histórico en «todo pasó hoy».
    #[allow(clippy::too_many_arguments)]
    pub fn upsert_industry_job(
        &self,
        character_id: i64,
        job_id: i64,
        installer_id: Option<i64>,
        facility_id: Option<i64>,
        station_id: Option<i64>,
        activity_id: i64,
        blueprint_id: Option<i64>,
        blueprint_type_id: i64,
        blueprint_location_id: Option<i64>,
        output_location_id: Option<i64>,
        product_type_id: Option<i64>,
        runs: i64,
        licensed_runs: Option<i64>,
        successful_runs: Option<i64>,
        probability: Option<f64>,
        cost: Option<f64>,
        status: Option<&str>,
        duration: Option<i64>,
        start_date: Option<&str>,
        end_date: Option<&str>,
        pause_date: Option<&str>,
        completed_date: Option<&str>,
        completed_character_id: Option<i64>,
    ) -> AppResult<()> {
        let now = chrono::Utc::now().to_rfc3339();
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO industry_job (
                 job_id, character_id, installer_id, facility_id, station_id, activity_id,
                 blueprint_id, blueprint_type_id, blueprint_location_id, output_location_id,
                 product_type_id, runs, licensed_runs, successful_runs, probability, cost,
                 status, duration, start_date, end_date, pause_date, completed_date,
                 completed_character_id, first_seen, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
                     ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?24)
             ON CONFLICT(job_id) DO UPDATE SET
                 character_id           = excluded.character_id,
                 installer_id           = excluded.installer_id,
                 facility_id            = excluded.facility_id,
                 station_id             = excluded.station_id,
                 activity_id            = excluded.activity_id,
                 blueprint_id           = excluded.blueprint_id,
                 blueprint_type_id      = excluded.blueprint_type_id,
                 blueprint_location_id  = excluded.blueprint_location_id,
                 output_location_id     = excluded.output_location_id,
                 product_type_id        = excluded.product_type_id,
                 runs                   = excluded.runs,
                 licensed_runs          = excluded.licensed_runs,
                 successful_runs        = excluded.successful_runs,
                 probability            = excluded.probability,
                 cost                   = excluded.cost,
                 status                 = excluded.status,
                 duration               = excluded.duration,
                 start_date             = excluded.start_date,
                 end_date               = excluded.end_date,
                 pause_date             = excluded.pause_date,
                 completed_date         = excluded.completed_date,
                 completed_character_id = excluded.completed_character_id,
                 first_seen             = COALESCE(industry_job.first_seen, excluded.first_seen),
                 updated_at             = excluded.updated_at",
            rusqlite::params![
                job_id,
                character_id,
                installer_id,
                facility_id,
                station_id,
                activity_id,
                blueprint_id,
                blueprint_type_id,
                blueprint_location_id,
                output_location_id,
                product_type_id,
                runs,
                licensed_runs,
                successful_runs,
                probability,
                cost,
                status,
                duration,
                start_date,
                end_date,
                pause_date,
                completed_date,
                completed_character_id,
                now,
            ],
        )?;
        Ok(())
    }

    /// Trabajos guardados, del más reciente al más viejo. `character_id` None = todos.
    /// `only_open` deja fuera lo terminado (`delivered`/`cancelled`/`reverted`), que es la vista
    /// «qué tengo en el horno» de siempre; con `false` sale el histórico completo.
    pub fn industry_jobs(
        &self,
        character_id: Option<i64>,
        only_open: bool,
        limit: i64,
    ) -> AppResult<Vec<IndustryJobRow>> {
        let conn = self.conn.lock().unwrap();
        let open_filter = if only_open {
            "AND (status IS NULL OR status NOT IN ('delivered','cancelled','reverted'))"
        } else {
            ""
        };
        let mut stmt = conn.prepare(&format!(
            "SELECT job_id, character_id, activity_id, blueprint_type_id, product_type_id, runs,
                    successful_runs, probability, cost, status, start_date, end_date, completed_date
               FROM industry_job
              WHERE (?1 IS NULL OR character_id = ?1) {open_filter}
              ORDER BY COALESCE(end_date, start_date) DESC
              LIMIT ?2"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![character_id, limit], |r| {
                Ok(IndustryJobRow {
                    job_id: r.get(0)?,
                    character_id: r.get(1)?,
                    activity_id: r.get(2)?,
                    blueprint_type_id: r.get(3)?,
                    product_type_id: r.get(4)?,
                    runs: r.get(5)?,
                    successful_runs: r.get(6)?,
                    probability: r.get(7)?,
                    cost: r.get(8)?,
                    status: r.get(9)?,
                    start_date: r.get(10)?,
                    end_date: r.get(11)?,
                    completed_date: r.get(12)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// (nº de trabajos guardados, fecha del más antiguo). La fecha es lo que permite escribir
    /// «histórico desde el 6 de agosto» en vez de dibujar una gráfica que insinúa que antes no
    /// fabricabas nada: antes de esa fecha no es que no hubiera trabajos, es que no mirábamos.
    pub fn industry_history_span(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<(i64, Option<String>)> {
        let conn = self.conn.lock().unwrap();
        let r = conn.query_row(
            "SELECT COUNT(*), MIN(COALESCE(start_date, first_seen)) FROM industry_job
              WHERE (?1 IS NULL OR character_id = ?1)",
            rusqlite::params![character_id],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, Option<String>>(1)?)),
        )?;
        Ok(r)
    }
}

// --- Contratos: el libro de viajes del transportista ---

/// Una fila de `contract` lista para que el comando la vista con nombres.
#[derive(Debug, Clone, serde::Serialize)]
pub struct ContractRow {
    pub contract_id: i64,
    pub character_id: i64,
    pub issuer_id: Option<i64>,
    pub acceptor_id: Option<i64>,
    pub start_location_id: Option<i64>,
    pub end_location_id: Option<i64>,
    pub kind: Option<String>,
    pub status: Option<String>,
    pub title: Option<String>,
    pub volume: Option<f64>,
    pub reward: Option<f64>,
    pub collateral: Option<f64>,
    pub date_issued: Option<String>,
    pub date_accepted: Option<String>,
    pub date_completed: Option<String>,
    /// El dinero de un INTERCAMBIO. Faltaba, y por eso el libro salía sin una sola cifra cuando no
    /// eran courier: en un courier el dinero es la recompensa, en un intercambio es el precio.
    pub price: Option<f64>,
    /// Cuándo caduca si nadie lo acepta. Es lo que separa «vivo» de «histórico».
    pub date_expired: Option<String>,
    pub assignee_id: Option<i64>,
    pub for_corporation: bool,
    pub availability: Option<String>,
    /// Cuándo lo vio Koru por primera vez. De aquí sale el aviso de «nuevos desde tu última visita»
    /// — la fecha de emisión no vale: un contrato viejo puede aparecer hoy en tu ventana.
    pub first_seen: Option<String>,
}

/// Un objeto guardado de un contrato, ya con su nombre resuelto para la ficha.
#[derive(Debug, Clone, serde::Serialize)]
pub struct ContractItemRow {
    pub type_id: i64,
    pub quantity: i64,
    pub is_included: bool,
    pub is_singleton: bool,
    /// Negativo = es una COPIA de plano, no el original. Se dice, porque el valor cambia por mil.
    pub raw_quantity: Option<i64>,
}

impl Db {
    /// Guarda (o actualiza) un contrato. Toma el tipo de `esi` porque son 20 campos y pasarlos
    /// sueltos haría la firma ilegible — aquí el acoplamiento sale más barato que la pureza.
    pub fn upsert_contract(
        &self,
        character_id: i64,
        c: &crate::esi::contracts::ContractRaw,
    ) -> AppResult<()> {
        let now = chrono::Utc::now().to_rfc3339();
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO contract (
                 contract_id, character_id, issuer_id, issuer_corp_id, assignee_id, acceptor_id,
                 start_location_id, end_location_id, type, status, title, for_corporation,
                 availability, volume, reward, collateral, price, buyout, days_to_complete,
                 date_issued, date_expired, date_accepted, date_completed, first_seen, updated_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16,
                     ?17, ?18, ?19, ?20, ?21, ?22, ?23, ?24, ?24)
             ON CONFLICT(contract_id) DO UPDATE SET
                 character_id      = excluded.character_id,
                 issuer_id         = excluded.issuer_id,
                 issuer_corp_id    = excluded.issuer_corp_id,
                 assignee_id       = excluded.assignee_id,
                 acceptor_id       = excluded.acceptor_id,
                 start_location_id = excluded.start_location_id,
                 end_location_id   = excluded.end_location_id,
                 type              = excluded.type,
                 status            = excluded.status,
                 title             = excluded.title,
                 for_corporation   = excluded.for_corporation,
                 availability      = excluded.availability,
                 volume            = excluded.volume,
                 reward            = excluded.reward,
                 collateral        = excluded.collateral,
                 price             = excluded.price,
                 buyout            = excluded.buyout,
                 days_to_complete  = excluded.days_to_complete,
                 date_issued       = excluded.date_issued,
                 date_expired      = excluded.date_expired,
                 date_accepted     = excluded.date_accepted,
                 date_completed    = excluded.date_completed,
                 first_seen        = COALESCE(contract.first_seen, excluded.first_seen),
                 updated_at        = excluded.updated_at",
            rusqlite::params![
                c.contract_id,
                character_id,
                c.issuer_id,
                c.issuer_corporation_id,
                c.assignee_id,
                c.acceptor_id,
                c.start_location_id,
                c.end_location_id,
                c.kind,
                c.status,
                c.title,
                c.for_corporation as i64,
                c.availability,
                c.volume,
                c.reward,
                c.collateral,
                c.price,
                c.buyout,
                c.days_to_complete,
                c.date_issued,
                c.date_expired,
                c.date_accepted,
                c.date_completed,
                now,
            ],
        )?;
        Ok(())
    }

    /// Contratos guardados, del más reciente al más viejo. `only_courier` deja fuera los de
    /// intercambio y subasta: para el pilar de transporte, un item_exchange no es un viaje.
    pub fn contracts(
        &self,
        character_id: Option<i64>,
        only_courier: bool,
        limit: i64,
    ) -> AppResult<Vec<ContractRow>> {
        let conn = self.conn.lock().unwrap();
        let filtro = if only_courier { "AND type = 'courier'" } else { "" };
        let mut stmt = conn.prepare(&format!(
            "SELECT contract_id, character_id, issuer_id, acceptor_id, start_location_id,
                    end_location_id, type, status, title, volume, reward, collateral,
                    date_issued, date_accepted, date_completed, price,
                    date_expired, assignee_id, for_corporation, availability, first_seen
               FROM contract
              WHERE (?1 IS NULL OR character_id = ?1) {filtro}
              ORDER BY COALESCE(date_completed, date_accepted, date_issued) DESC
              LIMIT ?2"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![character_id, limit], |r| {
                Ok(ContractRow {
                    contract_id: r.get(0)?,
                    character_id: r.get(1)?,
                    issuer_id: r.get(2)?,
                    acceptor_id: r.get(3)?,
                    start_location_id: r.get(4)?,
                    end_location_id: r.get(5)?,
                    kind: r.get(6)?,
                    status: r.get(7)?,
                    title: r.get(8)?,
                    volume: r.get(9)?,
                    reward: r.get(10)?,
                    collateral: r.get(11)?,
                    date_issued: r.get(12)?,
                    date_accepted: r.get(13)?,
                    date_completed: r.get(14)?,
                    price: r.get(15)?,
                    date_expired: r.get(16)?,
                    assignee_id: r.get(17)?,
                    for_corporation: r.get::<_, i64>(18)? != 0,
                    availability: r.get(19)?,
                    first_seen: r.get(20)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Los objetos guardados de un contrato. Vacío = todavía no se han pedido nunca.
    pub fn contract_items(&self, contract_id: i64) -> AppResult<Vec<ContractItemRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT type_id, quantity, is_included, is_singleton, raw_quantity
               FROM contract_item WHERE contract_id = ?1 ORDER BY idx",
        )?;
        let rows = stmt
            .query_map([contract_id], |r| {
                Ok(ContractItemRow {
                    type_id: r.get(0)?,
                    quantity: r.get(1)?,
                    is_included: r.get::<_, i64>(2)? != 0,
                    is_singleton: r.get::<_, i64>(3)? != 0,
                    raw_quantity: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Guarda los objetos de un contrato. Se borra y se reinserta entero dentro de una transacción:
    /// media lista sería peor que ninguna, porque no habría forma de saber que está a medias.
    pub fn contract_items_put(
        &self,
        contract_id: i64,
        items: &[crate::esi::contracts::ContractItemRaw],
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let tx = conn.unchecked_transaction()?;
        tx.execute("DELETE FROM contract_item WHERE contract_id = ?1", [contract_id])?;
        for (i, it) in items.iter().enumerate() {
            tx.execute(
                "INSERT INTO contract_item
                   (contract_id, idx, type_id, quantity, is_included, is_singleton, raw_quantity)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
                rusqlite::params![
                    contract_id,
                    i as i64,
                    it.type_id,
                    it.quantity,
                    it.is_included as i64,
                    it.is_singleton as i64,
                    it.raw_quantity
                ],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// (nº guardados, fecha del más antiguo). Igual que en industria: lo que permite escribir
    /// «histórico desde el 7 de agosto» en vez de dibujar una gráfica que insinúa que antes no
    /// movías nada. La ventana de ESI son ~30 días; todo lo anterior es CEGUERA, no un cero.
    pub fn contracts_span(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<(i64, Option<String>)> {
        let conn = self.conn.lock().unwrap();
        let r = conn.query_row(
            "SELECT COUNT(*), MIN(COALESCE(date_issued, first_seen)) FROM contract
              WHERE (?1 IS NULL OR character_id = ?1)",
            rusqlite::params![character_id],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, Option<String>>(1)?)),
        )?;
        Ok(r)
    }
}

// --- Planetaria acumulada: programas de extracción + existencias diarias ---

/// Un programa de extracción tal como se guardó (un evento, no un sondeo).
#[derive(Debug, Clone, serde::Serialize)]
pub struct PiProgramRow {
    pub character_id: i64,
    pub planet_id: i64,
    pub system_id: i64,
    pub planet_type: Option<String>,
    pub product_type_id: Option<i64>,
    pub qty_per_cycle: Option<i64>,
    pub cycle_time: Option<i64>,
    pub install_time: String,
    pub expiry_time: Option<String>,
}

impl Db {
    /// Registra un programa de extracción. INSERT OR IGNORE a propósito: la PK
    /// (planet_id, pin_id, install_time) ya hace el dedup, así que sondear el mismo programa
    /// mil veces no escribe nada. Devuelve true solo si la fila es NUEVA (sirve para contar
    /// «programas nuevos» en el resultado del sync sin volver a consultar).
    #[allow(clippy::too_many_arguments)]
    pub fn insert_pi_program(
        &self,
        character_id: i64,
        planet_id: i64,
        pin_id: i64,
        system_id: i64,
        planet_type: Option<&str>,
        product_type_id: Option<i64>,
        qty_per_cycle: Option<i64>,
        cycle_time: Option<i64>,
        install_time: &str,
        expiry_time: Option<&str>,
    ) -> AppResult<bool> {
        let now = chrono::Utc::now().to_rfc3339();
        let conn = self.conn.lock().unwrap();
        let n = conn.execute(
            "INSERT OR IGNORE INTO pi_program (
                 planet_id, pin_id, install_time, character_id, system_id, planet_type,
                 product_type_id, qty_per_cycle, cycle_time, expiry_time, seen_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
            rusqlite::params![
                planet_id,
                pin_id,
                install_time,
                character_id,
                system_id,
                planet_type,
                product_type_id,
                qty_per_cycle,
                cycle_time,
                expiry_time,
                now,
            ],
        )?;
        Ok(n > 0)
    }

    /// Foto de existencias de una colonia para un día. El upsert PISA el valor del día: nos
    /// quedamos con la última lectura de la jornada, no con la suma de todas (sumar sondeos
    /// contaría el mismo mineral una vez por sondeo).
    pub fn upsert_pi_storage(
        &self,
        character_id: i64,
        planet_id: i64,
        day: &str,
        type_id: i64,
        quantity: i64,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO pi_storage_daily (character_id, planet_id, day, type_id, quantity)
             VALUES (?1, ?2, ?3, ?4, ?5)
             ON CONFLICT(character_id, planet_id, day, type_id)
             DO UPDATE SET quantity = excluded.quantity",
            rusqlite::params![character_id, planet_id, day, type_id, quantity],
        )?;
        Ok(())
    }

    /// Programas de extracción guardados, del más reciente al más viejo.
    pub fn pi_programs(
        &self,
        character_id: Option<i64>,
        limit: i64,
    ) -> AppResult<Vec<PiProgramRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT character_id, planet_id, system_id, planet_type, product_type_id,
                    qty_per_cycle, cycle_time, install_time, expiry_time
               FROM pi_program
              WHERE (?1 IS NULL OR character_id = ?1)
              ORDER BY install_time DESC
              LIMIT ?2",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id, limit], |r| {
                Ok(PiProgramRow {
                    character_id: r.get(0)?,
                    planet_id: r.get(1)?,
                    system_id: r.get(2)?,
                    planet_type: r.get(3)?,
                    product_type_id: r.get(4)?,
                    qty_per_cycle: r.get(5)?,
                    cycle_time: r.get(6)?,
                    install_time: r.get(7)?,
                    expiry_time: r.get(8)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// (día, type_id, unidades) de existencias, para la curva de producción.
    pub fn pi_storage_series(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(String, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT day, type_id, SUM(quantity) q FROM pi_storage_daily
              WHERE (?1 IS NULL OR character_id = ?1)
              GROUP BY day, type_id ORDER BY day ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// (nº de programas, día más antiguo con existencias). Mismo papel que
    /// `industry_history_span`: declarar desde cuándo hay datos en vez de fingir un cero.
    pub fn pi_history_span(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<(i64, Option<String>)> {
        let conn = self.conn.lock().unwrap();
        let programs = conn.query_row(
            "SELECT COUNT(*) FROM pi_program WHERE (?1 IS NULL OR character_id = ?1)",
            rusqlite::params![character_id],
            |r| r.get::<_, i64>(0),
        )?;
        let since = conn.query_row(
            "SELECT MIN(d) FROM (
                 SELECT MIN(day) d FROM pi_storage_daily WHERE (?1 IS NULL OR character_id = ?1)
                 UNION ALL
                 SELECT MIN(substr(install_time,1,10)) d FROM pi_program
                  WHERE (?1 IS NULL OR character_id = ?1)
             )",
            rusqlite::params![character_id],
            |r| r.get::<_, Option<String>>(0),
        )?;
        Ok((programs, since))
    }
}

// --- Killmails ---

#[derive(Debug, Clone, serde::Serialize)]
pub struct RattingPoint {
    pub date: String,
    pub isk: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RattingSummary {
    pub total: f64,
    pub entries: i64,
    pub trend: Vec<RattingPoint>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RattingSystem {
    pub system_id: i64,
    pub isk: f64,
    pub bounty: f64,
    pub ess: f64,
    pub rats: i64,
    pub active_hours: i64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RattingDay {
    pub date: String, // YYYY-MM-DD
    pub bounty: f64,
    pub ess: f64,
    pub rats: i64,
    /// Bounty BRUTO: lo que valían las ratas antes del ESS y del impuesto. Σ(cantidad × valor) del
    /// `reason`. 0 donde no hay desglose (ESI fuera de ventana). NO es una estimación: es el precio.
    pub gross: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RatSysDay {
    pub system_id: i64,
    pub date: String, // YYYY-MM-DD
    pub isk: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RatCharDay {
    pub character_id: i64,
    pub date: String, // YYYY-MM-DD
    pub isk: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RattingDetail {
    pub total_bounty: f64,
    pub total_ess: f64,
    /// Σ del precio de todas las ratas. `total_bounty + total_ess` frente a esto = lo que te llegó.
    pub total_gross: f64,
    pub rats_killed: i64,
    pub entries: i64,
    pub active_hours: i64,
    pub by_system: Vec<RattingSystem>,
    pub daily: Vec<RattingDay>,
    pub daily_by_system: Vec<RatSysDay>,
    pub daily_by_char: Vec<RatCharDay>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct CategorySum {
    pub category: String,
    pub isk: f64,
    pub prev_isk: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct FinancialSummary {
    pub income_total: f64,
    pub expense_total: f64, // magnitud positiva
    pub net: f64,
    pub prev_income_total: f64,
    pub prev_expense_total: f64,
    pub prev_net: f64,
    pub income_by_category: Vec<CategorySum>,
    pub expense_by_category: Vec<CategorySum>,
}

/// Categoría amistosa para un ingreso (amount > 0) según su ref_type ESI.
fn categorize_income(rt: &str) -> &'static str {
    match rt {
        "bounty_prizes" | "ess_escrow_transfer" => "Bounties y ESS",
        "agent_mission_reward" | "agent_mission_time_bonus_reward" | "agent_mission_collateral_refunded"
        | "project_discovery_reward" | "daily_goal_payouts" | "milestone_reward_payment" => "Recompensas",
        "player_donation" | "corporation_account_withdrawal" | "corporation_dividend_payment"
        | "player_trading" => "Movimientos de Wallet",
        "market_transaction" | "market_escrow" => "Mercado",
        "insurance" => "Seguros",
        "contract_price" | "contract_reward" | "contract_collateral_refund" | "contract_deposit_refund" => "Contratos",
        "industry_job_tax" => "Industria",
        _ => "Otros",
    }
}

/// Categoría amistosa para un gasto (amount < 0) según su ref_type ESI.
fn categorize_expense(rt: &str) -> &'static str {
    match rt {
        "player_donation" => "Donaciones",
        "contract_price" | "contract_brokers_fee" | "contract_deposit" | "contract_reward"
        | "contract_sales_tax" => "Contratos",
        "market_transaction" | "brokers_fee" | "transaction_tax" | "market_provider_tax" => "Mercado",
        "skill_purchase" => "Skills",
        "insurance" => "Seguros",
        "asset_safety" => "Asset Safety",
        "manufacturing" | "reprocessing_tax" | "researching_technology"
        | "researching_time_productivity" | "researching_material_productivity" | "reaction" => "Industria",
        "office_rental_fee" | "structure_gate_jump" | "jump_clone_installation_fee"
        | "jump_clone_activation_fee" | "clone_activation" | "clone_transfer" | "docking_fee" => "Servicios",
        "bounty_prize_corporation_tax" | "corporation_account_withdrawal" => "Impuestos",
        _ => "Otros",
    }
}

/// Categoría amistosa de un movimiento según ref_type y signo (ingreso/gasto).
pub fn category_of(ref_type: &str, amount: f64) -> &'static str {
    if amount >= 0.0 {
        categorize_income(ref_type)
    } else {
        categorize_expense(ref_type)
    }
}

/// Recompensa BASE de cada NPC: atributo `entityKillBounty` (481) del SDE, 2.856 tipos. Permite
/// calcular el bounty bruto a partir del `reason` de ESI, que solo trae `typeID: cantidad`.
/// OJO: es la base. Donde el Dynamic Bounty System del sistema no sea 1,0 no coincidirá con lo
/// realmente generado — y ese cociente es, precisamente, el DBS medido.
fn npc_bounty() -> &'static HashMap<i64, i64> {
    static B: OnceLock<HashMap<i64, i64>> = OnceLock::new();
    B.get_or_init(|| {
        let raw: HashMap<String, i64> =
            serde_json::from_str(include_str!("../../npc_bounty.json")).unwrap_or_default();
        raw.into_iter()
            .filter_map(|(k, v)| k.parse::<i64>().ok().map(|id| (id, v)))
            .collect()
    })
}

/// Una rata del desglose de un pago de bounty: cuántas, y cuánto valía cada una.
#[derive(Debug, Clone)]
pub struct RatLine {
    pub type_id: Option<i64>, // solo en el formato de ESI
    pub name: Option<String>, // solo en el texto de corptools
    pub count: i64,
    pub unit_isk: i64,
}

/// Una línea del texto de corptools: `"3x Gist Seraphim @ 1,300,000 ISK"`.
fn parse_reason_text_line(l: &str) -> Option<RatLine> {
    let l = l.trim();
    let xi = l.find('x')?;
    let count: i64 = l[..xi].trim().parse().ok()?;
    let at = l.find('@')?;
    if at < xi || count <= 0 {
        return None;
    }
    let name = l[xi + 1..at].trim().to_string();
    let rest = &l[at + 1..];
    let end = rest.find("ISK").unwrap_or(rest.len());
    let digits: String = rest[..end].chars().filter(|c| c.is_ascii_digit()).collect();
    let unit_isk: i64 = digits.parse().ok()?;
    if name.is_empty() {
        return None;
    }
    Some(RatLine { type_id: None, name: Some(name), count, unit_isk })
}

/// Desglosa el `reason` de un `bounty_prizes`. Hay DOS formatos y confundirlos destroza el dato:
///  · ESI      → `"24129: 1,24130: 6"` (typeID: cantidad). El valor sale del SDE.
///  · corptools→ `"3x Gist Seraphim @ 1,300,000 ISK\n1x …"` (nombre y valor incluidos).
/// El texto de corptools lleva COMAS dentro de los números, así que partir por ',' como hace el
/// formato de ESI lo haría trizas. Distinguimos por la presencia de '@'.
pub fn parse_reason(reason: &str) -> Vec<RatLine> {
    let r = reason.trim();
    if r.is_empty() {
        return Vec::new();
    }
    if r.contains('@') {
        return r.lines().filter_map(parse_reason_text_line).collect();
    }
    r.split(',')
        .filter_map(|p| {
            let (a, b) = p.split_once(':')?;
            let tid: i64 = a.trim().parse().ok()?;
            let count: i64 = b.trim().parse().ok()?;
            if count <= 0 {
                return None;
            }
            let unit_isk = npc_bounty().get(&tid).copied().unwrap_or(0);
            Some(RatLine { type_id: Some(tid), name: None, count, unit_isk })
        })
        .collect()
}

/// Nº de ratas del `reason` (cualquiera de los dos formatos).
fn parse_rat_count(reason: &str) -> i64 {
    parse_reason(reason).iter().map(|r| r.count).sum()
}

/// Bounty BRUTO del `reason`: Σ(cantidad × valor unitario). 0 si no se puede saber.
fn parse_rat_gross(reason: &str) -> i64 {
    parse_reason(reason).iter().map(|r| r.count * r.unit_isk).sum()
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct PvpTrendPoint {
    pub date: String, // primer día de la semana del bucket (YYYY-MM-DD)
    pub kills: i64,
    pub losses: i64,
    pub isk_destroyed: f64,
    pub isk_lost: f64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct DayKL {
    pub date: String, // YYYY-MM-DD
    pub kills: i64,
    pub losses: i64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct HourKL {
    pub hour: i64, // 0..23 (UTC EVE)
    pub kills: i64,
    pub losses: i64,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct PvpActivity {
    pub kills: i64,
    pub losses: i64,
    pub isk_destroyed: f64,
    pub isk_lost: f64,
    pub efficiency: f64,
    pub daily: Vec<DayKL>,
    pub hourly: Vec<HourKL>, // 24 entradas, 0..23
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct PvpStats {
    pub kills: i64,
    pub losses: i64,
    pub isk_destroyed: f64,
    pub isk_lost: f64,
    pub solo_kills: i64,
    pub final_blows: i64,
    pub top_damage_kills: i64,
    /// Eficacia ISK = isk_destroyed / (isk_destroyed + isk_lost) * 100.
    pub efficiency: f64,
    pub top_ships: Vec<NameCount>,
    pub top_systems: Vec<NameCount>,
    /// Top kills más caros (la nave/víctima la rellena el comando desde la caché).
    pub top_expensive: Vec<TopKill>,
    pub recent: Vec<KillmailRow>,
}

/// Fila del ranking de "hostiles habituales" (intel). `character_id` puede ser NULL si aún no se
/// ha resuelto por ESI (visto pero por debajo del umbral, o resolución pendiente).
#[derive(Debug, Clone, serde::Serialize)]
pub struct HabitualHostile {
    pub name_lower: String,
    pub character_id: Option<i64>,
    pub name: String,
    /// MENCIONES (`name_cache.seen_count`). ⚠️ Es un DISPARADOR INTERNO, no una cifra de usuario:
    /// decide cuándo vale la pena preguntarle a ESI por un nombre. Ver `name_cache_habitual`.
    pub seen_count: i64,
    /// AVISTAMIENTOS (`intel_sightings`): las veces que se le ha situado con sitio y hora. **Esta
    /// es la cifra que manda en pantalla** — ver el porqué en `name_cache_habitual`.
    pub sightings: i64,
    pub last_seen: Option<String>,
    pub last_system_id: Option<i64>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct NameCount {
    pub id: i64,
    pub count: i64,
    #[serde(default)]
    pub name: Option<String>,
    /// Solo para sistemas: la región a la que pertenece (lo rellena el comando).
    #[serde(default)]
    pub region: Option<String>,
}

/// Un kill caro para el ranking "naves más caras destruidas".
#[derive(Debug, Clone, serde::Serialize)]
pub struct TopKill {
    pub killmail_id: i64,
    #[serde(skip)]
    pub hash: String,
    pub isk_value: Option<f64>,
    pub system_id: Option<i64>,
    pub system_name: Option<String>,
    pub victim_ship_id: Option<i64>,
    pub victim_ship_name: Option<String>,
    pub killed_at: Option<String>,
}

/// ★★ EL NIVEL DE COMPATIBILIDAD DE LA BASE DE DATOS. **Se sube A MANO, y casi nunca.**
///
/// # Por qué no es «versión mínima de Koru» (idea suya, 2026-09-07, afinada)
///
/// Él propuso marcar en la BD «la versión mínima de Koru necesaria para leerla». La idea es buena,
/// pero tal cual sería **una promesa sobre el futuro**: cuando la 0.51 escribe la base de datos no
/// puede saber si la 0.60 romperá algo. Estaría estampando una suposición con aspecto de dato.
///
/// Lo que sí es un hecho es esto: **un número que subimos NOSOTROS el día que hacemos, a
/// sabiendas, un cambio que una versión anterior ya no puede leer bien.** Mientras las migraciones
/// sigan siendo aditivas (`ALTER TABLE ... ADD COLUMN`, que un binario viejo simplemente ignora),
/// este número NO se toca.
///
/// ⚠️ **Subirlo es declarar una rotura.** Si se sube por costumbre al cambiar el esquema, en dos
/// versiones nadie se fía del número y deja de servir para lo único que sirve.
pub const ESQUEMA: i64 = 1;

/// Lo que la base de datos dice de sí misma. Ver `Db::sello`.
#[derive(Debug, Clone, serde::Serialize)]
pub struct Sello {
    /// Versión de Koru que la abrió por última vez. `None` en una BD anterior a esto.
    pub escrito_por: Option<String>,
    /// Nivel de compatibilidad grabado. `None` = anterior al sello → se asume compatible.
    pub esquema: Option<i64>,
    /// `true` si esta BD viene de un Koru que declara una rotura que este binario no entiende.
    pub mas_nueva_que_yo: bool,
}

/// ★★ UNA ESCALACIÓN. Ver el comentario de la tabla en `schema.sql` para el porqué de las dos
/// modalidades y de por qué el reloj significa cosas distintas en cada una.
#[derive(Debug, Clone, serde::Serialize)]
pub struct Escalacion {
    pub id: i64,
    pub character_id: Option<i64>,
    pub titulo: String,
    /// 1..10. `None` = **sin rating**, y eso NO es un hueco del catálogo: las escalaciones de
    /// anomalía y las expediciones de cuatro partes no tienen valoración DED.
    pub ded: Option<i64>,
    pub faccion_id: Option<i64>,
    pub system_id: Option<i64>,
    pub system_name: String,
    pub cadena_id: Option<i64>,
    pub parte: i64,
    pub modo: String,
    pub estado: String,
    pub abierta_at: String,
    pub caduca_at: String,
    pub cerrada_at: Option<String>,
    pub run_id: Option<i64>,
    pub nota: Option<String>,
    pub comprador: Option<String>,
    pub precio: Option<f64>,
    pub lista_acceso: Option<String>,
    pub cobrada_at: Option<String>,
    pub entregada_at: Option<String>,
    pub acceso_retirado_at: Option<String>,
    /// Minutos que quedan. **Negativo = ya caducó.** Se calcula en SQL y no en el frontend para que
    /// la lista y el vigilante que avisa usen exactamente el mismo número: si cada uno lo calculara
    /// por su cuenta, podrían discrepar y el aviso saldría cuando en pantalla aún hay tiempo.
    pub quedan_min: i64,
}

/// Lo que Koru quiere avisarte. Cada variante es una condición distinta — ver `escalaciones_avisar`.
#[derive(Debug, Clone, serde::Serialize)]
pub struct AvisoEscalacion {
    pub id: i64,
    /// `caduca` · `entrega` · `acceso`
    pub tipo: String,
    pub titulo: String,
    pub system_name: String,
    pub quedan_min: i64,
    pub comprador: Option<String>,
    pub lista_acceso: Option<String>,
}

/// Una entrada contada de la ficha del hostil: `id` es un type_id de nave o un character_id,
/// según la lista en la que viaje. Gemela de `CountItem` en commands.rs, pero vive aquí porque
/// `db` no debe depender de `commands`.
#[derive(Debug, Clone, serde::Serialize, Default)]
pub struct VsItem {
    pub id: i64,
    pub count: i64,
}

/// El cara a cara con un hostil. Ver `Db::pilot_vs_you` para el alcance —que hay que repetir en
/// pantalla— y para por qué `mediana_atacantes` es `Option` y no un 0.
#[derive(Debug, Clone, serde::Serialize, Default)]
pub struct PilotVs {
    /// Veces que apareció como atacante en una pérdida TUYA.
    pub te_mato: i64,
    /// Veces que fue la víctima en un kill TUYO.
    pub le_mataste: i64,
    /// Killmails tuyos en los que él aparece atacando. Es de donde salen `mediana_atacantes` y
    /// `max_atacantes`: una cifra de tamaño por cada una de estas peleas.
    pub peleas: i64,
    /// Daño que te hizo a ti, sumado solo en tus pérdidas.
    pub dano_recibido: i64,
    /// ★ MEDIANA de atacantes con nombre en esas peleas, no la media — y la diferencia no es
    /// cosmética. Visto en pantalla el 2026-09-07: la media daba **153,9 por pelea** sobre 20
    /// encuentros, o sea «viene con 154 tíos», cuando lo que había eran dieciocho peleas normales
    /// y un par de batallas de bloque de varios cientos. En null una sola pelea grande arrastra la
    /// media hasta un número que no describe ninguna de las peleas que hubo.
    /// `None` = no hay ninguna pelea, que NO es «viene solo».
    pub mediana_atacantes: Option<i64>,
    /// La pelea más grande en la que le has visto. Va JUNTO a la mediana a propósito: la mediana
    /// sola escondería que este tío aparece en batallas de bloque, que es media respuesta.
    pub max_atacantes: Option<i64>,
    /// Las naves que LE HAS VISTO usar (type_id), no «sus naves».
    pub naves: Vec<VsItem>,
    /// Con quién aparece, tus personajes fuera (character_id).
    pub acompanantes: Vec<VsItem>,
    /// `killed_at` (RFC3339) del encuentro más reciente entre vosotros.
    pub ultima: Option<String>,
}

/// Datos "vivos" para el ticker del dock. TODO sale de la BD local (cero ESI):
/// deltas de la semana, patrimonio vs snapshot anterior, balance del mes y PLEX.
#[derive(Debug, serde::Serialize)]
pub struct TickerData {
    pub kills_week: i64,
    pub kills_prev_week: i64,
    pub isk_destroyed_week: f64,
    pub networth: Option<f64>,
    pub networth_prev: Option<f64>,
    pub month_net: Option<f64>,
    pub prev_month_net: Option<f64>,
    pub plex_price: Option<f64>,
    // ---- Ampliación 2026-08-05: la franja se había quedado en PvP + patrimonio mientras la app
    // crecía por todas partes. Todo lo de abajo sale de tablas que YA existen; ningún ESI nuevo.
    /// Sitios de exploración completados este mes y su botín.
    pub explo_month: i64,
    pub explo_loot_month: Option<f64>,
    /// Runs (abisales + CRAB) cerradas este mes y tu mejor ISK/hora histórico.
    pub runs_month: i64,
    pub runs_best_iskh: Option<f64>,
    /// Minería del mes (unidades del gamelog, base + crítico).
    pub mining_month: Option<f64>,
    //
    // NO están aquí los trabajos de industria ni los extractores de PI, y no es un olvido: esos
    // datos NO se persisten —se piden a ESI en vivo cada vez— así que una consulta local no puede
    // darlos. Para meterlos en la franja habría que guardarlos en cada sync primero. Anotado.
}

/// Punto de serie semanal por entidad (nave/sistema) para las líneas de "tops" de PvP.
#[derive(Debug, serde::Serialize)]
pub struct TopSeriesPoint {
    pub week: String,
    pub date: String,
    pub id: i64,
    pub count: i64,
    /// Nombre resuelto (lo rellena el comando vía /universe/names, cacheado).
    pub name: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct KillmailRow {
    pub killmail_id: i64,
    pub is_loss: bool,
    pub ship_type_id: Option<i64>,
    /// Nave de la VÍCTIMA (lo que se destruyó) — para mostrar en kills, como zKill.
    pub victim_ship_id: Option<i64>,
    pub system_id: Option<i64>,
    pub isk_value: Option<f64>,
    pub killed_at: Option<String>,
    pub solo: bool,
    pub char_damage: Option<i64>,
    pub final_blow: bool,
    pub top_damage: bool,
    #[serde(default)]
    pub ship_name: Option<String>,
    #[serde(default)]
    pub victim_ship_name: Option<String>,
    #[serde(default)]
    pub system_name: Option<String>,
}

/// Actividad PvP agregada por sistema (para el mapa).
#[derive(Debug, Clone, serde::Serialize)]
pub struct SystemActivity {
    pub system_id: i64,
    pub kills: i64,
    pub losses: i64,
    pub isk: f64,
}

/// Datos para insertar un killmail.
pub struct KmInsert<'a> {
    pub killmail_id: i64,
    pub hash: &'a str,
    pub character_id: i64,
    pub is_loss: bool,
    pub ship_type_id: Option<i64>,
    pub victim_ship_type_id: Option<i64>,
    pub system_id: Option<i64>,
    pub isk_value: Option<f64>,
    pub killed_at: Option<&'a str>,
    pub solo: bool,
    pub char_damage: Option<i64>,
    pub final_blow: bool,
    pub top_damage: bool,
    pub raw: &'a str,
}

impl Db {
    /// Devuelve los killmail_id ya almacenados para un personaje (para no re-bajar detalle).
    pub fn existing_killmail_ids(
        &self,
        character_id: i64,
    ) -> AppResult<std::collections::HashSet<i64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT killmail_id FROM killmails WHERE character_id = ?1")?;
        let ids = stmt
            .query_map(rusqlite::params![character_id], |r| r.get::<_, i64>(0))?
            .collect::<Result<std::collections::HashSet<_>, _>>()?;
        Ok(ids)
    }

    pub fn insert_killmail(&self, k: &KmInsert) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO killmails
                (killmail_id, hash, character_id, is_loss, ship_type_id, victim_ship_type_id,
                 system_id, isk_value, killed_at, solo, char_damage, final_blow, top_damage, raw)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14)
             ON CONFLICT(killmail_id) DO UPDATE SET
                isk_value = COALESCE(excluded.isk_value, killmails.isk_value)",
            rusqlite::params![
                k.killmail_id,
                k.hash,
                k.character_id,
                k.is_loss as i64,
                k.ship_type_id,
                k.victim_ship_type_id,
                k.system_id,
                k.isk_value,
                k.killed_at,
                k.solo as i64,
                k.char_damage,
                k.final_blow as i64,
                k.top_damage as i64,
                k.raw
            ],
        )?;
        Ok(())
    }

    /// Lista (killmail_id, hash, character_id) de todos los killmails, para reproceso.
    pub fn all_killmail_refs(&self) -> AppResult<Vec<(i64, String, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT killmail_id, hash, character_id FROM killmails")?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                    r.get::<_, i64>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Actualiza los campos derivados de un killmail (reproceso). También rellena `raw`
    /// (JSON completo del killmail) si se pasa, para habilitar análisis de rivales/batallas.
    pub fn update_killmail_derived(
        &self,
        killmail_id: i64,
        victim_ship_type_id: Option<i64>,
        char_damage: Option<i64>,
        final_blow: bool,
        top_damage: bool,
        raw: Option<&str>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE killmails SET victim_ship_type_id = ?2, char_damage = ?3,
                final_blow = ?4, top_damage = ?5,
                raw = COALESCE(?6, raw)
             WHERE killmail_id = ?1",
            rusqlite::params![
                killmail_id,
                victim_ship_type_id,
                char_damage,
                final_blow as i64,
                top_damage as i64,
                raw
            ],
        )?;
        Ok(())
    }

    pub fn pvp_stats(&self, character_id: i64) -> AppResult<PvpStats> {
        let conn = self.conn.lock().unwrap();

        let (kills, losses, isk_destroyed, isk_lost, solo_kills, final_blows, top_damage_kills): (
            i64,
            i64,
            f64,
            f64,
            i64,
            i64,
            i64,
        ) = conn.query_row(
            "SELECT
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN isk_value ELSE 0.0 END), 0.0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN isk_value ELSE 0.0 END), 0.0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 AND solo = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 AND final_blow = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 AND top_damage = 1 THEN 1 ELSE 0 END), 0)
                 FROM killmails WHERE character_id = ?1",
            rusqlite::params![character_id],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                ))
            },
        )?;

        let top_ships = Self::top_counts(
            &conn,
            "SELECT ship_type_id, COUNT(*) c FROM killmails
             WHERE character_id = ?1 AND is_loss = 0 AND ship_type_id IS NOT NULL
             GROUP BY ship_type_id ORDER BY c DESC LIMIT 10",
            character_id,
        )?;
        let top_systems = Self::top_counts(
            &conn,
            "SELECT system_id, COUNT(*) c FROM killmails
             WHERE character_id = ?1 AND system_id IS NOT NULL
             GROUP BY system_id ORDER BY c DESC LIMIT 10",
            character_id,
        )?;

        let mut stmt = conn.prepare(
            "SELECT killmail_id, is_loss, ship_type_id, system_id, isk_value, killed_at, solo,
                    char_damage, final_blow, top_damage, victim_ship_type_id
             FROM killmails WHERE character_id = ?1
             ORDER BY killed_at DESC LIMIT 50",
        )?;
        let recent = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(KillmailRow {
                    killmail_id: r.get(0)?,
                    is_loss: r.get::<_, i64>(1)? != 0,
                    ship_type_id: r.get(2)?,
                    system_id: r.get(3)?,
                    isk_value: r.get(4)?,
                    killed_at: r.get(5)?,
                    solo: r.get::<_, i64>(6)? != 0,
                    char_damage: r.get(7)?,
                    final_blow: r.get::<_, i64>(8)? != 0,
                    top_damage: r.get::<_, i64>(9)? != 0,
                    victim_ship_id: r.get(10)?,
                    ship_name: None,
                    victim_ship_name: None,
                    system_name: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(PvpStats {
            kills,
            losses,
            isk_destroyed,
            isk_lost,
            solo_kills,
            final_blows,
            top_damage_kills,
            efficiency: if isk_destroyed + isk_lost > 0.0 {
                isk_destroyed / (isk_destroyed + isk_lost) * 100.0
            } else {
                0.0
            },
            top_ships,
            top_systems,
            top_expensive: Vec::new(),
            recent,
        })
    }

    fn top_counts(conn: &Connection, sql: &str, character_id: i64) -> AppResult<Vec<NameCount>> {
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(NameCount {
                    id: r.get(0)?,
                    count: r.get(1)?,
                    name: None,
                    region: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Top kills más caros (is_loss=0), con hash para resolver la nave víctima desde caché.
    pub fn top_kills(&self, character_id: i64, limit: i64) -> AppResult<Vec<TopKill>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT killmail_id, hash, isk_value, system_id, killed_at
             FROM killmails
             WHERE character_id = ?1 AND is_loss = 0 AND isk_value IS NOT NULL
             ORDER BY isk_value DESC LIMIT ?2",
        )?;
        Self::map_top_kills(&mut stmt, rusqlite::params![character_id, limit])
    }

    pub fn top_kills_global(&self, limit: i64) -> AppResult<Vec<TopKill>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT killmail_id, hash, isk_value, system_id, killed_at
             FROM killmails
             WHERE is_loss = 0 AND isk_value IS NOT NULL
             ORDER BY isk_value DESC LIMIT ?1",
        )?;
        Self::map_top_kills(&mut stmt, rusqlite::params![limit])
    }

    fn map_top_kills(
        stmt: &mut rusqlite::Statement,
        params: impl rusqlite::Params,
    ) -> AppResult<Vec<TopKill>> {
        let rows = stmt
            .query_map(params, |r| {
                Ok(TopKill {
                    killmail_id: r.get(0)?,
                    hash: r.get::<_, Option<String>>(1)?.unwrap_or_default(),
                    isk_value: r.get(2)?,
                    system_id: r.get(3)?,
                    system_name: None,
                    victim_ship_id: None,
                    victim_ship_name: None,
                    killed_at: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Resumen de rateo (bounties + ESS) desde el wallet journal. None = global (todos los pj).
    pub fn ratting_summary(&self, character_id: Option<i64>) -> AppResult<RattingSummary> {
        let conn = self.conn.lock().unwrap();
        let (total, entries): (f64, i64) = conn.query_row(
            "SELECT COALESCE(SUM(amount), 0.0), COUNT(*) FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1)
               AND ref_type IN ('bounty_prizes', 'ess_escrow_transfer') AND amount > 0",
            rusqlite::params![character_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        let mut stmt = conn.prepare(
            "SELECT MIN(substr(date, 1, 10)) AS d, COALESCE(SUM(amount), 0.0)
             FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1)
               AND ref_type IN ('bounty_prizes', 'ess_escrow_transfer') AND amount > 0 AND date IS NOT NULL
             GROUP BY strftime('%Y-%W', date)
             ORDER BY d ASC",
        )?;
        let trend = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(RattingPoint {
                    date: r.get(0)?,
                    isk: r.get(1)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(RattingSummary {
            total,
            entries,
            trend,
        })
    }

    /// Detalle de rateo: ISK por sistema (context_id), ratas (reason) y buckets diarios.
    pub fn ratting_detail(&self, character_id: Option<i64>) -> AppResult<RattingDetail> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, ref_type, amount, context_id, reason, character_id
             FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1)
               AND ref_type IN ('bounty_prizes', 'ess_escrow_transfer')
               AND amount > 0",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok((
                    r.get::<_, Option<String>>(0)?, // date
                    r.get::<_, Option<String>>(1)?, // ref_type
                    r.get::<_, f64>(2)?,             // amount
                    r.get::<_, Option<i64>>(3)?,     // context_id (system)
                    r.get::<_, Option<String>>(4)?,  // reason
                    r.get::<_, i64>(5)?,             // character_id
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        use std::collections::{HashMap, HashSet};
        let mut total_bounty = 0.0f64;
        let mut total_ess = 0.0f64;
        let mut rats_killed = 0i64;
        let mut entries = 0i64;
        let mut sys: HashMap<i64, (f64, f64, i64)> = HashMap::new(); // system -> (bounty, ess, rats)
        let mut sys_hours: HashMap<i64, HashSet<String>> = HashMap::new(); // system -> horas con bounty
        // day -> (bounty cobrado, ess cobrado, ratas, bounty BRUTO). El bruto sale del desglose del
        // `reason`: Σ(cantidad × valor de la rata). Es lo que valían los bichos ANTES del corte del
        // ESS y del impuesto de corp. 0 en las filas sin reason (ESI fuera de ventana, ESS, etc.).
        let mut days: HashMap<String, (f64, f64, i64, i64)> = HashMap::new();
        let mut total_gross = 0i64;
        let mut sys_day: HashMap<(i64, String), f64> = HashMap::new(); // (system, día) -> isk
        let mut char_day: HashMap<(i64, String), f64> = HashMap::new(); // (personaje, día) -> isk
        let mut active: HashSet<String> = HashSet::new(); // horas distintas con bounty

        for (date, ref_type, amount, context_id, reason, char_id) in rows {
            entries += 1;
            let is_bounty = ref_type.as_deref() == Some("bounty_prizes");
            let (rats, gross) = if is_bounty {
                match reason.as_deref() {
                    Some(r) => (parse_rat_count(r), parse_rat_gross(r)),
                    None => (0, 0),
                }
            } else {
                (0, 0)
            };
            if is_bounty {
                total_bounty += amount;
                rats_killed += rats;
                total_gross += gross;
            } else {
                total_ess += amount;
            }
            if let Some(sid) = context_id {
                let e = sys.entry(sid).or_insert((0.0, 0.0, 0));
                if is_bounty {
                    e.0 += amount;
                    e.2 += rats;
                } else {
                    e.1 += amount;
                }
                if let Some(d) = date.as_deref() {
                    let day = d.get(0..10).unwrap_or(d).to_string();
                    *sys_day.entry((sid, day)).or_insert(0.0) += amount;
                    if is_bounty {
                        if let Some(h) = d.get(0..13) {
                            sys_hours.entry(sid).or_default().insert(h.to_string());
                        }
                    }
                }
            }
            if let Some(d) = date.as_deref() {
                let day = d.get(0..10).unwrap_or(d).to_string();
                *char_day.entry((char_id, day.clone())).or_insert(0.0) += amount;
                let e = days.entry(day).or_insert((0.0, 0.0, 0, 0));
                if is_bounty {
                    e.0 += amount;
                    e.2 += rats;
                    e.3 += gross;
                } else {
                    e.1 += amount;
                }
                if is_bounty {
                    if let Some(h) = d.get(0..13) {
                        active.insert(h.to_string());
                    }
                }
            }
        }

        let mut by_system: Vec<RattingSystem> = sys
            .into_iter()
            .map(|(system_id, (bounty, ess, rats))| RattingSystem {
                system_id,
                isk: bounty + ess,
                bounty,
                ess,
                rats,
                active_hours: sys_hours.get(&system_id).map(|h| h.len() as i64).unwrap_or(0),
            })
            .collect();
        by_system.sort_by(|a, b| b.isk.partial_cmp(&a.isk).unwrap_or(std::cmp::Ordering::Equal));

        let mut daily: Vec<RattingDay> = days
            .into_iter()
            .map(|(date, (bounty, ess, rats, gross))| RattingDay {
                date,
                bounty,
                ess,
                rats,
                gross: gross as f64,
            })
            .collect();
        daily.sort_by(|a, b| a.date.cmp(&b.date));

        let mut daily_by_system: Vec<RatSysDay> = sys_day
            .into_iter()
            .map(|((system_id, date), isk)| RatSysDay {
                system_id,
                date,
                isk,
            })
            .collect();
        daily_by_system.sort_by(|a, b| a.date.cmp(&b.date));

        let mut daily_by_char: Vec<RatCharDay> = char_day
            .into_iter()
            .map(|((character_id, date), isk)| RatCharDay {
                character_id,
                date,
                isk,
            })
            .collect();
        daily_by_char.sort_by(|a, b| a.date.cmp(&b.date));

        Ok(RattingDetail {
            total_bounty,
            total_ess,
            total_gross: total_gross as f64,
            rats_killed,
            entries,
            active_hours: active.len() as i64,
            by_system,
            daily,
            daily_by_system,
            daily_by_char,
        })
    }

    /// Lista de periodos "YYYY-MM" con movimientos en el journal (desc).
    pub fn summary_periods(&self, character_id: Option<i64>) -> AppResult<Vec<String>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT DISTINCT substr(date, 1, 7) AS ym
             FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1) AND date IS NOT NULL
             ORDER BY ym DESC",
        )?;
        let out = stmt
            .query_map(rusqlite::params![character_id], |r| r.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(out)
    }

    /// Resumen financiero del mes `cur` (YYYY-MM) con comparativa contra `prev`.
    pub fn financial_summary(
        &self,
        character_id: Option<i64>,
        cur: &str,
        prev: &str,
    ) -> AppResult<FinancialSummary> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT substr(date, 1, 7) AS ym, ref_type, amount
             FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1)
               AND date IS NOT NULL
               AND substr(date, 1, 7) IN (?2, ?3)",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id, cur, prev], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, Option<String>>(1)?,
                    r.get::<_, f64>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        use std::collections::HashMap;
        // (periodo) -> categoría -> isk
        let mut income: HashMap<String, HashMap<&'static str, f64>> = HashMap::new();
        let mut expense: HashMap<String, HashMap<&'static str, f64>> = HashMap::new();
        let mut inc_total: HashMap<String, f64> = HashMap::new();
        let mut exp_total: HashMap<String, f64> = HashMap::new();

        for (ym, ref_type, amount) in rows {
            let rt = ref_type.unwrap_or_default();
            if amount >= 0.0 {
                let cat = categorize_income(&rt);
                *income.entry(ym.clone()).or_default().entry(cat).or_insert(0.0) += amount;
                *inc_total.entry(ym).or_insert(0.0) += amount;
            } else {
                let mag = -amount;
                let cat = categorize_expense(&rt);
                *expense.entry(ym.clone()).or_default().entry(cat).or_insert(0.0) += mag;
                *exp_total.entry(ym).or_insert(0.0) += mag;
            }
        }

        // Construye la lista de categorías del mes actual con su valor del mes anterior.
        let build = |cur_map: Option<&HashMap<&'static str, f64>>,
                     prev_map: Option<&HashMap<&'static str, f64>>|
         -> Vec<CategorySum> {
            let mut v: Vec<CategorySum> = cur_map
                .map(|m| {
                    m.iter()
                        .map(|(cat, isk)| CategorySum {
                            category: cat.to_string(),
                            isk: *isk,
                            prev_isk: prev_map.and_then(|p| p.get(*cat).copied()).unwrap_or(0.0),
                        })
                        .collect()
                })
                .unwrap_or_default();
            v.sort_by(|a, b| b.isk.partial_cmp(&a.isk).unwrap_or(std::cmp::Ordering::Equal));
            v
        };

        let income_by_category = build(income.get(cur), income.get(prev));
        let expense_by_category = build(expense.get(cur), expense.get(prev));
        let income_total = *inc_total.get(cur).unwrap_or(&0.0);
        let expense_total = *exp_total.get(cur).unwrap_or(&0.0);
        let prev_income_total = *inc_total.get(prev).unwrap_or(&0.0);
        let prev_expense_total = *exp_total.get(prev).unwrap_or(&0.0);

        Ok(FinancialSummary {
            income_total,
            expense_total,
            net: income_total - expense_total,
            prev_income_total,
            prev_expense_total,
            prev_net: prev_income_total - prev_expense_total,
            income_by_category,
            expense_by_category,
        })
    }

    /// Tendencia temporal: kills/losses/ISK agrupados por semana. Para el gráfico de líneas.
    /// Datos del ticker: consultas ligeras SOLO sobre la BD local (sin ESI).
    /// `character_id` None = global (suma de todos los personajes).
    pub fn ticker(&self, character_id: Option<i64>) -> AppResult<TickerData> {
        let conn = self.conn.lock().unwrap();
        let who = character_id
            .map(|c| format!("AND character_id = {c}"))
            .unwrap_or_default();

        let count = |sql: &str| -> i64 {
            conn.query_row(sql, [], |r| r.get(0)).unwrap_or(0)
        };
        let fsum = |sql: &str| -> Option<f64> {
            conn.query_row(sql, [], |r| r.get::<_, Option<f64>>(0)).ok().flatten()
        };

        // Kills de esta semana vs la anterior (fecha por substr: killed_at es RFC3339).
        let kills_week = count(&format!(
            "SELECT COUNT(*) FROM killmails
             WHERE is_loss = 0 AND substr(killed_at,1,10) >= date('now','-7 day') {who}"
        ));
        let kills_prev_week = count(&format!(
            "SELECT COUNT(*) FROM killmails
             WHERE is_loss = 0 AND substr(killed_at,1,10) >= date('now','-14 day')
               AND substr(killed_at,1,10) < date('now','-7 day') {who}"
        ));
        let isk_destroyed_week = fsum(&format!(
            "SELECT SUM(isk_value) FROM killmails
             WHERE is_loss = 0 AND substr(killed_at,1,10) >= date('now','-7 day') {who}"
        ))
        .unwrap_or(0.0);

        // Patrimonio: últimos 2 días con snapshot (global = suma por día).
        let mut networth = None;
        let mut networth_prev = None;
        {
            let sql = format!(
                "SELECT SUM(total) FROM networth_snapshots WHERE 1=1 {who}
                 GROUP BY date ORDER BY date DESC LIMIT 2"
            );
            if let Ok(mut stmt) = conn.prepare(&sql) {
                if let Ok(rows) = stmt.query_map([], |r| r.get::<_, f64>(0)) {
                    let vals: Vec<f64> = rows.flatten().collect();
                    networth = vals.first().copied();
                    networth_prev = vals.get(1).copied();
                }
            }
        }

        // Balance neto del mes actual vs el anterior (journal acumulado en local).
        let month_net = fsum(&format!(
            "SELECT SUM(amount) FROM wallet_journal
             WHERE substr(date,1,7) = strftime('%Y-%m','now') {who}"
        ));
        let prev_month_net = fsum(&format!(
            "SELECT SUM(amount) FROM wallet_journal
             WHERE substr(date,1,7) = strftime('%Y-%m', date('now','start of month','-1 day')) {who}"
        ));

        // PLEX (type 44992) a precio medio de mercado (tabla local, sync ~1h).
        let plex_price = fsum(
            "SELECT average_price FROM market_prices WHERE type_id = 44992",
        );

        // ---- Exploración del mes (Histórico propio) ----
        let explo_month = count(&format!(
            "SELECT COUNT(*) FROM exploration_log
             WHERE substr(done_at,1,7) = strftime('%Y-%m','now') {who}"
        ));
        let explo_loot_month = fsum(&format!(
            "SELECT SUM(loot_isk) FROM exploration_log
             WHERE substr(done_at,1,7) = strftime('%Y-%m','now') {who}"
        ));

        // ---- Runs abisales + CRAB ----
        // Las abortadas no cuentan (no son una carrera hecha), igual que en las estadísticas de la
        // sección. El récord de ISK/h es histórico, no del mes: es una marca personal.
        let runs_month = count(&format!(
            "SELECT COUNT(*) FROM activity_runs
             WHERE ended_at IS NOT NULL AND outcome <> 'aborted'
               AND substr(ended_at,1,7) = strftime('%Y-%m','now') {who}"
        ));
        let runs_best_iskh = fsum(&format!(
            "SELECT MAX((COALESCE(loot_isk,0) - COALESCE(ship_loss_isk,0) - COALESCE(entry_cost,0))
                        / MAX((julianday(ended_at)-julianday(started_at))*24, 0.0001))
             FROM activity_runs
             WHERE ended_at IS NOT NULL AND outcome <> 'aborted' {who}"
        ));

        // ---- Minería del mes (gamelog: base + crítico) ----
        let mining_month = fsum(&format!(
            "SELECT SUM(units + crit) FROM gamelog_mining
             WHERE substr(date,1,7) = strftime('%Y-%m','now') {who}"
        ));

        Ok(TickerData {
            kills_week,
            kills_prev_week,
            isk_destroyed_week,
            networth,
            networth_prev,
            month_net,
            prev_month_net,
            plex_price,
            explo_month,
            explo_loot_month,
            runs_month,
            runs_best_iskh,
            mining_month,
        })
    }

    /// Serie semanal por entidad (nave usada o sistema) para los 5 más frecuentes.
    /// Alimenta las gráficas de líneas "Top naves"/"Top sistemas" de PvP.
    /// `week` = clave de agrupación (alinear series), `date` = fecha representativa (etiqueta).
    pub fn pvp_top_series(
        &self,
        character_id: Option<i64>,
        dim: &str,
    ) -> AppResult<Vec<TopSeriesPoint>> {
        // dim se mapea a columnas fijas (nunca texto del usuario).
        let col = match dim {
            "system" => "system_id",
            "victim" => "victim_ship_type_id",
            _ => "ship_type_id",
        };
        let who = character_id
            .map(|c| format!("AND character_id = {c}"))
            .unwrap_or_default();
        let conn = self.conn.lock().unwrap();
        // 12 candidatos (no 5): el frontend rankea DENTRO del rango elegido; si el top-5
        // histórico no tiene actividad reciente, la gráfica de "90 días" saldría vacía.
        let sql = format!(
            "WITH top_ids AS (
                SELECT {col} AS id FROM killmails
                WHERE {col} IS NOT NULL AND killed_at IS NOT NULL {who}
                GROUP BY {col} ORDER BY COUNT(*) DESC LIMIT 12
            )
            SELECT strftime('%Y-%W', killed_at) AS w,
                   MIN(substr(killed_at,1,10)) AS d,
                   {col} AS id,
                   COUNT(*)
             FROM killmails
             WHERE {col} IN (SELECT id FROM top_ids) AND killed_at IS NOT NULL {who}
             GROUP BY w, {col}
             ORDER BY d ASC"
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt
            .query_map([], |r| {
                Ok(TopSeriesPoint {
                    week: r.get(0)?,
                    date: r.get(1)?,
                    id: r.get(2)?,
                    count: r.get(3)?,
                    name: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn pvp_trend(&self, character_id: i64) -> AppResult<Vec<PvpTrendPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT MIN(substr(killed_at,1,10)) AS d,
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN isk_value ELSE 0.0 END), 0.0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN isk_value ELSE 0.0 END), 0.0)
             FROM killmails
             WHERE character_id = ?1 AND killed_at IS NOT NULL
             GROUP BY strftime('%Y-%W', killed_at)
             ORDER BY d ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(PvpTrendPoint {
                    date: r.get(0)?,
                    kills: r.get(1)?,
                    losses: r.get(2)?,
                    isk_destroyed: r.get(3)?,
                    isk_lost: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Tendencia temporal global (todos los personajes), consistente con `pvp_stats_global`.
    pub fn pvp_trend_global(&self) -> AppResult<Vec<PvpTrendPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT MIN(substr(killed_at,1,10)) AS d,
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN isk_value ELSE 0.0 END), 0.0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN isk_value ELSE 0.0 END), 0.0)
             FROM killmails
             WHERE killed_at IS NOT NULL
             GROUP BY strftime('%Y-%W', killed_at)
             ORDER BY d ASC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(PvpTrendPoint {
                    date: r.get(0)?,
                    kills: r.get(1)?,
                    losses: r.get(2)?,
                    isk_destroyed: r.get(3)?,
                    isk_lost: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Periodos (YYYY-MM) con killmails (desc). None = global.
    pub fn pvp_periods(&self, character_id: Option<i64>) -> AppResult<Vec<String>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT DISTINCT substr(killed_at, 1, 7) AS ym
             FROM killmails
             WHERE (?1 IS NULL OR character_id = ?1) AND killed_at IS NOT NULL
             ORDER BY ym DESC",
        )?;
        let out = stmt
            .query_map(rusqlite::params![character_id], |r| r.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(out)
    }

    /// Actividad PvP de un mes (YYYY-MM): totales, por día y por hora (UTC EVE). None = global.
    pub fn pvp_activity(
        &self,
        character_id: Option<i64>,
        period: &str,
    ) -> AppResult<PvpActivity> {
        let conn = self.conn.lock().unwrap();

        let (kills, losses, isk_destroyed, isk_lost): (i64, i64, f64, f64) = conn.query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                COALESCE(SUM(CASE WHEN is_loss = 0 THEN isk_value ELSE 0.0 END), 0.0),
                COALESCE(SUM(CASE WHEN is_loss = 1 THEN isk_value ELSE 0.0 END), 0.0)
             FROM killmails
             WHERE (?1 IS NULL OR character_id = ?1)
               AND killed_at IS NOT NULL AND substr(killed_at, 1, 7) = ?2",
            rusqlite::params![character_id, period],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
        )?;

        let mut daily_stmt = conn.prepare(
            "SELECT substr(killed_at, 1, 10) AS d,
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0)
             FROM killmails
             WHERE (?1 IS NULL OR character_id = ?1)
               AND killed_at IS NOT NULL AND substr(killed_at, 1, 7) = ?2
             GROUP BY d ORDER BY d ASC",
        )?;
        let daily = daily_stmt
            .query_map(rusqlite::params![character_id, period], |r| {
                Ok(DayKL {
                    date: r.get(0)?,
                    kills: r.get(1)?,
                    losses: r.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        let mut hour_stmt = conn.prepare(
            "SELECT CAST(substr(killed_at, 12, 2) AS INTEGER) AS h,
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0)
             FROM killmails
             WHERE (?1 IS NULL OR character_id = ?1)
               AND killed_at IS NOT NULL AND substr(killed_at, 1, 7) = ?2
             GROUP BY h",
        )?;
        let mut hourly: Vec<HourKL> = (0..24)
            .map(|hour| HourKL {
                hour,
                kills: 0,
                losses: 0,
            })
            .collect();
        let rows = hour_stmt.query_map(rusqlite::params![character_id, period], |r| {
            Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?))
        })?;
        for row in rows {
            let (h, k, l) = row?;
            if (0..24).contains(&h) {
                hourly[h as usize].kills = k;
                hourly[h as usize].losses = l;
            }
        }

        let denom = isk_destroyed + isk_lost;
        let efficiency = if denom > 0.0 {
            isk_destroyed / denom * 100.0
        } else {
            0.0
        };

        Ok(PvpActivity {
            kills,
            losses,
            isk_destroyed,
            isk_lost,
            efficiency,
            daily,
            hourly,
        })
    }

    /// (system_id, killed_at, isk, is_loss) para detectar batallas. None = global.
    pub fn killmails_for_battles(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(i64, String, f64, bool)>> {
        let conn = self.conn.lock().unwrap();
        let where_sql = match character_id {
            Some(cid) => format!(
                "WHERE character_id = {cid} AND system_id IS NOT NULL AND killed_at IS NOT NULL"
            ),
            None => "WHERE system_id IS NOT NULL AND killed_at IS NOT NULL".to_string(),
        };
        let mut stmt = conn.prepare(&format!(
            "SELECT system_id, killed_at, COALESCE(isk_value, 0.0), is_loss FROM killmails {where_sql}"
        ))?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, f64>(2)?,
                    r.get::<_, i64>(3)? != 0,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Devuelve (is_loss, raw) de los killmails con raw disponible, para análisis de rivales.
    /// `character_id` None = global.
    pub fn killmails_raw(&self, character_id: Option<i64>) -> AppResult<Vec<(bool, String)>> {
        let conn = self.conn.lock().unwrap();
        let where_sql = match character_id {
            Some(cid) => format!("WHERE character_id = {cid} AND raw IS NOT NULL AND raw != ''"),
            None => "WHERE raw IS NOT NULL AND raw != ''".to_string(),
        };
        let mut stmt = conn.prepare(&format!("SELECT is_loss, raw FROM killmails {where_sql}"))?;
        let rows = stmt
            .query_map([], |r| {
                Ok((r.get::<_, i64>(0)? != 0, r.get::<_, String>(1)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    // ---- Grabador de flotas (ver el porqué del esquema en `open`) ----

    /// Abre una grabación y devuelve su `op_id`.
    pub fn fleet_op_open(&self, fleet_id: i64, boss_id: i64, name: Option<&str>) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let ahora = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO fleet_op (fleet_id, boss_id, name, started_at) VALUES (?1,?2,?3,?4)",
            rusqlite::params![fleet_id, boss_id, name, ahora],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Cierra la grabación. Idempotente: cerrar dos veces no reescribe la hora de la primera.
    pub fn fleet_op_close(&self, op_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE fleet_op SET ended_at = ?2 WHERE op_id = ?1 AND ended_at IS NULL",
            rusqlite::params![op_id, chrono::Utc::now().to_rfc3339()],
        )?;
        Ok(())
    }

    /// La grabación abierta, si la hay. Solo puede haber UNA a la vez: dos grabando en paralelo
    /// duplicarían el sondeo y ninguna de las dos contaría la op entera.
    pub fn fleet_op_abierta(&self) -> AppResult<Option<(i64, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT op_id, fleet_id, boss_id FROM fleet_op WHERE ended_at IS NULL
              ORDER BY op_id DESC LIMIT 1",
        )?;
        let mut rows = stmt.query([])?;
        if let Some(r) = rows.next()? {
            Ok(Some((r.get(0)?, r.get(1)?, r.get(2)?)))
        } else {
            Ok(None)
        }
    }

    /// Estado actual de los miembros de una grabación (para diferenciar en el siguiente sondeo).
    ///
    /// Se lee de la BD y no de memoria a propósito: si Koru se cierra a mitad de una op y vuelve,
    /// la grabación continúa donde estaba en vez de reescribir a todo el mundo como si acabara de
    /// entrar. El hueco queda declarado por `last_tick`, que es lo honesto.
    #[allow(clippy::type_complexity)]
    pub fn fleet_state(&self, op_id: i64) -> AppResult<HashMap<i64, FleetMemberState>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT character_id, ship_type_id, system_id, station_id, wing_id, squad_id, role,
                    present
               FROM fleet_member_state WHERE op_id = ?1",
        )?;
        let rows = stmt.query_map(rusqlite::params![op_id], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                FleetMemberState {
                    ship_type_id: r.get(1)?,
                    system_id: r.get(2)?,
                    station_id: r.get(3)?,
                    wing_id: r.get(4)?,
                    squad_id: r.get(5)?,
                    role: r.get(6)?,
                    present: r.get::<_, i64>(7)? != 0,
                },
            ))
        })?;
        let mut m = HashMap::new();
        for row in rows {
            let (k, v) = row?;
            m.insert(k, v);
        }
        Ok(m)
    }

    /// El balance congelado de una op, si existe (JSON del OpStats).
    pub fn fleet_op_balance_get(&self, op_id: i64) -> AppResult<Option<String>> {
        let conn = self.conn.lock().unwrap();
        let r: Option<String> = conn
            .query_row(
                "SELECT json FROM fleet_op_balance WHERE op_id = ?1",
                rusqlite::params![op_id],
                |r| r.get(0),
            )
            .optional()?;
        Ok(r)
    }

    /// Congela el balance de una op terminada. `INSERT OR IGNORE`: el primer cálculo gana — un
    /// recálculo posterior con menos gamelogs a mano no puede EMPEORAR lo ya congelado.
    pub fn fleet_op_balance_put(&self, op_id: i64, json: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR IGNORE INTO fleet_op_balance (op_id, json, computed_at)
             VALUES (?1, ?2, datetime('now'))",
            rusqlite::params![op_id, json],
        )?;
        Ok(())
    }

    /// Alas y escuadras vistas en una op: (wing_id, squad_id, name); squad_id = 0 es el ala.
    /// Ordenado por seen_at: si un ala cambió de nombre a mitad de op, la ÚLTIMA versión gana en
    /// el mapa que construya el llamante (el histórico completo sigue en la tabla).
    pub fn fleet_wings(&self, op_id: i64) -> AppResult<Vec<(i64, i64, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut st = conn.prepare(
            "SELECT wing_id, squad_id, name FROM fleet_wing WHERE op_id = ?1 ORDER BY seen_at",
        )?;
        let rows = st
            .query_map(rusqlite::params![op_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Las grabaciones, la más reciente primero — la lista del visor de ops. Los agregados van en
    /// subconsultas: habrá decenas de ops como mucho, y así la lista no necesita N+1 llamadas.
    pub fn fleet_ops_list(&self) -> AppResult<Vec<FleetOpSummary>> {
        let conn = self.conn.lock().unwrap();
        let mut st = conn.prepare(
            "SELECT o.op_id, o.fleet_id, o.boss_id, o.name, o.started_at, o.ended_at,
                    o.last_tick, o.ticks,
                    (SELECT COUNT(*) FROM fleet_member_state s WHERE s.op_id = o.op_id),
                    (SELECT COUNT(DISTINCT e.system_id) FROM fleet_member_event e
                      WHERE e.op_id = o.op_id AND e.system_id IS NOT NULL),
                    (SELECT COUNT(*) FROM fleet_member_event e WHERE e.op_id = o.op_id)
               FROM fleet_op o
              ORDER BY o.started_at DESC",
        )?;
        let rows = st
            .query_map([], |r| {
                Ok(FleetOpSummary {
                    op_id: r.get(0)?,
                    fleet_id: r.get(1)?,
                    boss_id: r.get(2)?,
                    name: r.get(3)?,
                    started_at: r.get(4)?,
                    ended_at: r.get(5)?,
                    last_tick: r.get(6)?,
                    ticks: r.get(7)?,
                    members: r.get(8)?,
                    systems: r.get(9)?,
                    events: r.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// La película entera de una op: sus eventos por orden. Cada fila lleva el estado NUEVO tras
    /// el cambio (así «ship» dice a qué nave cambió, «move» a qué sistema saltó).
    pub fn fleet_op_events(&self, op_id: i64) -> AppResult<Vec<FleetEventRow>> {
        let conn = self.conn.lock().unwrap();
        let mut st = conn.prepare(
            "SELECT at, character_id, kind, ship_type_id, system_id, station_id, wing_id, squad_id
               FROM fleet_member_event
              WHERE op_id = ?1
              ORDER BY at, id",
        )?;
        let rows = st
            .query_map(rusqlite::params![op_id], |r| {
                Ok(FleetEventRow {
                    at: r.get(0)?,
                    character_id: r.get(1)?,
                    kind: r.get(2)?,
                    ship_type_id: r.get(3)?,
                    system_id: r.get(4)?,
                    station_id: r.get(5)?,
                    wing_id: r.get(6)?,
                    squad_id: r.get(7)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Escribe un cambio: el evento + el estado nuevo. Los dos juntos porque son la misma verdad
    /// vista de dos formas, y dejarlos separados abriría la puerta a un estado que no cuadra con su
    /// propio histórico.
    #[allow(clippy::too_many_arguments)]
    pub fn fleet_event(
        &self,
        op_id: i64,
        character_id: i64,
        kind: &str,
        s: &FleetMemberState,
        joined_at: Option<&str>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let ahora = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO fleet_member_event
               (op_id, character_id, at, kind, ship_type_id, system_id, station_id, wing_id,
                squad_id, role)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)",
            rusqlite::params![
                op_id,
                character_id,
                ahora,
                kind,
                s.ship_type_id,
                s.system_id,
                s.station_id,
                s.wing_id,
                s.squad_id,
                s.role
            ],
        )?;
        conn.execute(
            "INSERT INTO fleet_member_state
               (op_id, character_id, ship_type_id, system_id, station_id, wing_id, squad_id, role,
                joined_at, first_seen, last_seen, present)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?10,?11)
             ON CONFLICT(op_id, character_id) DO UPDATE SET
                ship_type_id = excluded.ship_type_id,
                system_id    = excluded.system_id,
                station_id   = excluded.station_id,
                wing_id      = excluded.wing_id,
                squad_id     = excluded.squad_id,
                role         = excluded.role,
                joined_at    = COALESCE(fleet_member_state.joined_at, excluded.joined_at),
                last_seen    = excluded.last_seen,
                present      = excluded.present",
            rusqlite::params![
                op_id,
                character_id,
                s.ship_type_id,
                s.system_id,
                s.station_id,
                s.wing_id,
                s.squad_id,
                s.role,
                joined_at,
                ahora,
                if s.present { 1 } else { 0 }
            ],
        )?;
        Ok(())
    }

    /// Solo toca `last_seen`: el miembro sigue igual. No escribe evento — eso es un sondeo, no un
    /// cambio, y guardarlo llenaría la tabla de filas idénticas.
    pub fn fleet_touch(&self, op_id: i64, character_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE fleet_member_state SET last_seen = ?3
              WHERE op_id = ?1 AND character_id = ?2",
            rusqlite::params![op_id, character_id, chrono::Utc::now().to_rfc3339()],
        )?;
        Ok(())
    }

    /// Marca el sondeo con éxito. `ticks` y `last_tick` son los que permiten enseñar la ceguera:
    /// una op de 3 horas con 12 sondeos es una op que se grabó a medias, y hay que poder decirlo.
    pub fn fleet_tick(&self, op_id: i64) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE fleet_op SET last_tick = ?2, ticks = ticks + 1 WHERE op_id = ?1",
            rusqlite::params![op_id, chrono::Utc::now().to_rfc3339()],
        )?;
        let n: i64 = conn.query_row(
            "SELECT ticks FROM fleet_op WHERE op_id = ?1",
            rusqlite::params![op_id],
            |r| r.get(0),
        )?;
        Ok(n)
    }

    /// Nombres de alas y escuadrones. `INSERT OR IGNORE`: la PK lleva el nombre, así que renombrar
    /// un ala a mitad de op crea fila nueva y el histórico conserva los dos — como `pi_program`.
    pub fn fleet_wing_name(
        &self,
        op_id: i64,
        wing_id: i64,
        squad_id: i64,
        name: &str,
    ) -> AppResult<()> {
        if name.trim().is_empty() {
            return Ok(());
        }
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR IGNORE INTO fleet_wing (op_id, wing_id, squad_id, name, seen_at)
             VALUES (?1,?2,?3,?4,?5)",
            rusqlite::params![
                op_id,
                wing_id,
                squad_id,
                name,
                chrono::Utc::now().to_rfc3339()
            ],
        )?;
        Ok(())
    }

    /// Igual que `killmails_raw` pero con la FECHA, y **siempre de todos los personajes**.
    ///
    /// El filtro por `character_id` se hace fuera a propósito, y no es un capricho: `killmails` tiene
    /// **una fila por killmail** (`killmail_id` es la PK), así que cuando varios de tus personajes
    /// están en el mismo kill la fila queda atribuida a UNO solo. Filtrar por esa columna perdería
    /// los kills en los que estuviste pero que se guardaron a nombre de un alt — justo los de
    /// multibox, que son los que más importan aquí. Mirando los ATACANTES del JSON no se pierde
    /// ninguno.
    pub fn killmails_raw_dated(&self) -> AppResult<Vec<(bool, Option<String>, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT is_loss, killed_at, raw FROM killmails
              WHERE raw IS NOT NULL AND raw != ''",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok((
                    r.get::<_, i64>(0)? != 0,
                    r.get::<_, Option<String>>(1)?,
                    r.get::<_, String>(2)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Página de killmails con filtro (kind: "all" | "kill" | "loss") y paginación.
    /// `character_id` None = global (todos los personajes). Devuelve (filas, total).
    pub fn killmails_page(
        &self,
        character_id: Option<i64>,
        kind: &str,
        offset: i64,
        limit: i64,
    ) -> AppResult<(Vec<KillmailRow>, i64)> {
        let conn = self.conn.lock().unwrap();
        // Condiciones (character_id es i64 controlado por nosotros; kind se mapea a literales).
        let mut conds: Vec<String> = Vec::new();
        if let Some(cid) = character_id {
            conds.push(format!("character_id = {cid}"));
        }
        match kind {
            "kill" => conds.push("is_loss = 0".into()),
            "loss" => conds.push("is_loss = 1".into()),
            _ => {}
        }
        let where_sql = if conds.is_empty() {
            String::new()
        } else {
            format!("WHERE {}", conds.join(" AND "))
        };

        let total: i64 = conn.query_row(
            &format!("SELECT COUNT(*) FROM killmails {where_sql}"),
            [],
            |r| r.get(0),
        )?;

        let sql = format!(
            "SELECT killmail_id, is_loss, ship_type_id, system_id, isk_value, killed_at, solo,
                    char_damage, final_blow, top_damage, victim_ship_type_id
             FROM killmails {where_sql}
             ORDER BY killed_at DESC LIMIT ?1 OFFSET ?2"
        );
        let mut stmt = conn.prepare(&sql)?;
        let rows = stmt
            .query_map(rusqlite::params![limit, offset], |r| {
                Ok(KillmailRow {
                    killmail_id: r.get(0)?,
                    is_loss: r.get::<_, i64>(1)? != 0,
                    ship_type_id: r.get(2)?,
                    system_id: r.get(3)?,
                    isk_value: r.get(4)?,
                    killed_at: r.get(5)?,
                    solo: r.get::<_, i64>(6)? != 0,
                    char_damage: r.get(7)?,
                    final_blow: r.get::<_, i64>(8)? != 0,
                    top_damage: r.get::<_, i64>(9)? != 0,
                    victim_ship_id: r.get(10)?,
                    ship_name: None,
                    victim_ship_name: None,
                    system_name: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok((rows, total))
    }

    /// Todas las filas de killmails para export CSV.
    pub fn all_killmails(&self, character_id: i64) -> AppResult<Vec<KillmailRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT killmail_id, is_loss, ship_type_id, system_id, isk_value, killed_at, solo,
                    char_damage, final_blow, top_damage, victim_ship_type_id
             FROM killmails WHERE character_id = ?1 ORDER BY killed_at DESC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(KillmailRow {
                    killmail_id: r.get(0)?,
                    is_loss: r.get::<_, i64>(1)? != 0,
                    ship_type_id: r.get(2)?,
                    system_id: r.get(3)?,
                    isk_value: r.get(4)?,
                    killed_at: r.get(5)?,
                    solo: r.get::<_, i64>(6)? != 0,
                    char_damage: r.get(7)?,
                    final_blow: r.get::<_, i64>(8)? != 0,
                    top_damage: r.get::<_, i64>(9)? != 0,
                    victim_ship_id: r.get(10)?,
                    ship_name: None,
                    victim_ship_name: None,
                    system_name: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }
}

// --- Wallet ---

#[derive(Debug, Clone, serde::Serialize)]
pub struct JournalRow {
    pub id: i64,
    pub date: Option<String>,
    pub ref_type: Option<String>,
    pub amount: Option<f64>,
    pub balance: Option<f64>,
    pub description: Option<String>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct WalletStats {
    pub income: f64,
    pub expense: f64,
    pub net: f64,
    pub entries: i64,
    pub top_income: Vec<RefTypeSum>,
    pub top_expense: Vec<RefTypeSum>,
    pub recent: Vec<JournalRow>,
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct WalletTrendPoint {
    pub month: String, // YYYY-MM
    pub income: f64,
    pub expense: f64, // magnitud positiva
}

#[derive(Debug, Clone, serde::Serialize)]
pub struct RefTypeSum {
    pub ref_type: String,
    pub total: f64,
}

impl Db {
    pub fn existing_journal_ids(
        &self,
        character_id: i64,
    ) -> AppResult<std::collections::HashSet<i64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT id FROM wallet_journal WHERE character_id = ?1")?;
        let ids = stmt
            .query_map(rusqlite::params![character_id], |r| r.get::<_, i64>(0))?
            .collect::<Result<std::collections::HashSet<_>, _>>()?;
        Ok(ids)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn insert_journal(
        &self,
        id: i64,
        character_id: i64,
        date: Option<&str>,
        ref_type: Option<&str>,
        amount: Option<f64>,
        balance: Option<f64>,
        description: Option<&str>,
        reason: Option<&str>,
        context_id: Option<i64>,
        context_id_type: Option<&str>,
        first_party_id: Option<i64>,
        second_party_id: Option<i64>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO wallet_journal
                (id, character_id, date, ref_type, amount, balance, description,
                 reason, context_id, context_id_type, first_party_id, second_party_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)
             ON CONFLICT(id) DO UPDATE SET
                 reason = COALESCE(wallet_journal.reason, excluded.reason),
                 context_id = COALESCE(wallet_journal.context_id, excluded.context_id),
                 context_id_type = COALESCE(wallet_journal.context_id_type, excluded.context_id_type),
                 first_party_id = COALESCE(wallet_journal.first_party_id, excluded.first_party_id),
                 second_party_id = COALESCE(wallet_journal.second_party_id, excluded.second_party_id)",
            rusqlite::params![
                id, character_id, date, ref_type, amount, balance, description,
                reason, context_id, context_id_type, first_party_id, second_party_id
            ],
        )?;
        Ok(())
    }

    /// Borra las filas SINTÉTICAS (id<0, del CSV de corptools) que tienen gemela real de ESI (id>0).
    ///
    /// El id sintético se diseñó para no colisionar con los de ESI, y eso evita duplicar al
    /// reimportar el CSV… pero garantiza que una MISMA transacción presente en ambas fuentes entre
    /// dos veces. Como ESI mantiene una ventana de ~30 días, todo lo que el CSV cubra dentro de esa
    /// ventana se contaba DOBLE (detectado: bounty y ESS de un mes exactamente ×2,00).
    ///
    /// Gana siempre ESI: trae `reason`/`context_id` (sistema, ratas) que el CSV no tiene. Emparejamos
    /// por (personaje, fecha al segundo, tipo, importe) — dos pagos idénticos del mismo tipo al mismo
    /// personaje y en el mismo segundo serían la misma transacción.
    pub fn journal_drop_synthetic_dupes(&self) -> AppResult<usize> {
        let conn = self.conn.lock().unwrap();
        let n = conn.execute(
            "DELETE FROM wallet_journal WHERE id < 0 AND EXISTS (
                 SELECT 1 FROM wallet_journal r
                  WHERE r.id > 0
                    AND r.character_id = wallet_journal.character_id
                    AND r.ref_type = wallet_journal.ref_type
                    AND substr(r.date, 1, 19) = substr(wallet_journal.date, 1, 19)
                    AND ROUND(r.amount, 2) = ROUND(wallet_journal.amount, 2)
             )",
            [],
        )?;
        Ok(n)
    }

    /// Inserta en lote filas de journal importadas (CSV corptools). `INSERT OR IGNORE` por id
    /// sintético (negativo) → reimportar NO duplica y NO pisa lo de ESI. Una sola transacción.
    /// Devuelve cuántas filas NUEVAS se insertaron.
    pub fn import_journal_rows(&self, rows: &[JournalImportRow]) -> AppResult<usize> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        let mut inserted = 0usize;
        {
            let mut stmt = tx.prepare(
                "INSERT OR IGNORE INTO wallet_journal
                    (id, character_id, date, ref_type, amount, balance, description, reason)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            )?;
            // Backfill aparte: las filas importadas ANTES de que guardásemos el `reason` ya existen,
            // y el `INSERT OR IGNORE` no las tocaría → el histórico de ratas quedaría vacío para
            // siempre. Se hace en un UPDATE separado para no falsear el contador de filas nuevas.
            let mut fill = tx.prepare(
                "UPDATE wallet_journal SET reason = ?2 WHERE id = ?1 AND reason IS NULL",
            )?;
            for r in rows {
                inserted += stmt.execute(rusqlite::params![
                    r.id,
                    r.character_id,
                    r.date,
                    r.ref_type,
                    r.amount,
                    r.balance,
                    r.description,
                    r.reason
                ])?;
                if r.reason.is_some() {
                    let _ = fill.execute(rusqlite::params![r.id, r.reason]);
                }
            }
        }
        tx.commit()?;
        Ok(inserted)
    }

    pub fn existing_transaction_ids(
        &self,
        character_id: i64,
    ) -> AppResult<std::collections::HashSet<i64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT transaction_id FROM wallet_transactions WHERE character_id = ?1")?;
        let ids = stmt
            .query_map(rusqlite::params![character_id], |r| r.get::<_, i64>(0))?
            .collect::<Result<std::collections::HashSet<_>, _>>()?;
        Ok(ids)
    }

    #[allow(clippy::too_many_arguments)]
    pub fn insert_transaction(
        &self,
        transaction_id: i64,
        character_id: i64,
        date: Option<&str>,
        type_id: i64,
        quantity: i64,
        unit_price: f64,
        is_buy: bool,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO wallet_transactions
                (transaction_id, character_id, date, type_id, quantity, unit_price, is_buy)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)
             ON CONFLICT(transaction_id) DO NOTHING",
            rusqlite::params![
                transaction_id,
                character_id,
                date,
                type_id,
                quantity,
                unit_price,
                is_buy as i64
            ],
        )?;
        Ok(())
    }

    /// Compras agregadas por type_id (qty total, ISK total) desde las transacciones guardadas.
    /// Para Abyssals (filamentos). None = global.
    pub fn transaction_buys_by_type(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(i64, i64, f64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT type_id, COALESCE(SUM(quantity),0), COALESCE(SUM(quantity * unit_price),0.0)
             FROM wallet_transactions
             WHERE (?1 IS NULL OR character_id = ?1) AND is_buy = 1
             GROUP BY type_id",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Todas las transacciones (compras y ventas) en orden cronológico, para el P&L de trading.
    /// Devuelve (date, type_id, quantity, unit_price, is_buy).
    pub fn wallet_transactions_full(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(String, i64, i64, f64, bool)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT COALESCE(date,''), type_id, quantity, unit_price, is_buy FROM wallet_transactions
             WHERE (?1 IS NULL OR character_id = ?1) ORDER BY date ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, f64>(3)?,
                    r.get::<_, i64>(4)? != 0,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Suma de impuestos/comisiones de trading del journal (transaction_tax + brokers_fee), en
    /// valor absoluto (son gastos). Para restar al beneficio de trading.
    pub fn trading_tax(&self, character_id: Option<i64>) -> f64 {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT COALESCE(SUM(-amount), 0.0) FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1)
               AND ref_type IN ('transaction_tax', 'brokers_fee')",
            rusqlite::params![character_id],
            |r| r.get::<_, f64>(0),
        )
        .unwrap_or(0.0)
    }

    pub fn wallet_stats(&self, character_id: i64) -> AppResult<WalletStats> {
        let conn = self.conn.lock().unwrap();

        let (income, expense, entries): (f64, f64, i64) = conn.query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0.0 END), 0.0),
                COALESCE(SUM(CASE WHEN amount < 0 THEN amount ELSE 0.0 END), 0.0),
                COUNT(*)
             FROM wallet_journal WHERE character_id = ?1",
            rusqlite::params![character_id],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;

        let top_income = Self::ref_type_sums(
            &conn,
            "SELECT ref_type, SUM(amount) s FROM wallet_journal
             WHERE character_id = ?1 AND amount > 0 AND ref_type IS NOT NULL
             GROUP BY ref_type ORDER BY s DESC LIMIT 8",
            character_id,
        )?;
        let top_expense = Self::ref_type_sums(
            &conn,
            "SELECT ref_type, SUM(amount) s FROM wallet_journal
             WHERE character_id = ?1 AND amount < 0 AND ref_type IS NOT NULL
             GROUP BY ref_type ORDER BY s ASC LIMIT 8",
            character_id,
        )?;

        let mut stmt = conn.prepare(
            "SELECT id, date, ref_type, amount, balance, description
             FROM wallet_journal WHERE character_id = ?1
             ORDER BY date DESC LIMIT 50",
        )?;
        let recent = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(JournalRow {
                    id: r.get(0)?,
                    date: r.get(1)?,
                    ref_type: r.get(2)?,
                    amount: r.get(3)?,
                    balance: r.get(4)?,
                    description: r.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(WalletStats {
            income,
            expense,
            net: income + expense,
            entries,
            top_income,
            top_expense,
            recent,
        })
    }

    /// Serie mensual de ingresos/gastos del journal (para el scrub de Wallet). None = global.
    pub fn wallet_trend(&self, character_id: Option<i64>) -> AppResult<Vec<WalletTrendPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT substr(date,1,7) AS ym,
                    COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END), 0.0),
                    COALESCE(SUM(CASE WHEN amount < 0 THEN -amount ELSE 0 END), 0.0)
             FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1) AND date IS NOT NULL
             GROUP BY ym ORDER BY ym ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(WalletTrendPoint {
                    month: r.get(0)?,
                    income: r.get(1)?,
                    expense: r.get(2)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    fn ref_type_sums(
        conn: &Connection,
        sql: &str,
        character_id: i64,
    ) -> AppResult<Vec<RefTypeSum>> {
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok(RefTypeSum {
                    ref_type: r.get::<_, Option<String>>(0)?.unwrap_or_default(),
                    total: r.get(1)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }
}

// --- Agregados GLOBALES (todos los personajes) ---
// PvP se deduplica solo: killmail_id es PRIMARY KEY, así que un kill compartido por
// dos personajes existe una sola vez. Wallet: cada entrada (id PK) pertenece a un
// personaje, sumar todas da el agregado correcto.

impl Db {
    pub fn pvp_stats_global(&self) -> AppResult<PvpStats> {
        let conn = self.conn.lock().unwrap();

        let (kills, losses, isk_destroyed, isk_lost, solo_kills, final_blows, top_damage_kills): (
            i64,
            i64,
            f64,
            f64,
            i64,
            i64,
            i64,
        ) = conn.query_row(
            "SELECT
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN isk_value ELSE 0.0 END), 0.0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN isk_value ELSE 0.0 END), 0.0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 AND solo = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 AND final_blow = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 0 AND top_damage = 1 THEN 1 ELSE 0 END), 0)
                 FROM killmails",
            [],
            |r| {
                Ok((
                    r.get(0)?,
                    r.get(1)?,
                    r.get(2)?,
                    r.get(3)?,
                    r.get(4)?,
                    r.get(5)?,
                    r.get(6)?,
                ))
            },
        )?;

        let top_ships = Self::top_counts_global(
            &conn,
            "SELECT ship_type_id, COUNT(*) c FROM killmails
             WHERE is_loss = 0 AND ship_type_id IS NOT NULL
             GROUP BY ship_type_id ORDER BY c DESC LIMIT 10",
        )?;
        let top_systems = Self::top_counts_global(
            &conn,
            "SELECT system_id, COUNT(*) c FROM killmails
             WHERE system_id IS NOT NULL
             GROUP BY system_id ORDER BY c DESC LIMIT 10",
        )?;

        let mut stmt = conn.prepare(
            "SELECT killmail_id, is_loss, ship_type_id, system_id, isk_value, killed_at, solo,
                    char_damage, final_blow, top_damage, victim_ship_type_id
             FROM killmails ORDER BY killed_at DESC LIMIT 50",
        )?;
        let recent = stmt
            .query_map([], |r| {
                Ok(KillmailRow {
                    killmail_id: r.get(0)?,
                    is_loss: r.get::<_, i64>(1)? != 0,
                    ship_type_id: r.get(2)?,
                    system_id: r.get(3)?,
                    isk_value: r.get(4)?,
                    killed_at: r.get(5)?,
                    solo: r.get::<_, i64>(6)? != 0,
                    char_damage: r.get(7)?,
                    final_blow: r.get::<_, i64>(8)? != 0,
                    top_damage: r.get::<_, i64>(9)? != 0,
                    victim_ship_id: r.get(10)?,
                    ship_name: None,
                    victim_ship_name: None,
                    system_name: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(PvpStats {
            kills,
            losses,
            isk_destroyed,
            isk_lost,
            solo_kills,
            final_blows,
            top_damage_kills,
            efficiency: if isk_destroyed + isk_lost > 0.0 {
                isk_destroyed / (isk_destroyed + isk_lost) * 100.0
            } else {
                0.0
            },
            top_ships,
            top_systems,
            top_expensive: Vec::new(),
            recent,
        })
    }

    fn top_counts_global(conn: &Connection, sql: &str) -> AppResult<Vec<NameCount>> {
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt
            .query_map([], |r| {
                Ok(NameCount {
                    id: r.get(0)?,
                    count: r.get(1)?,
                    name: None,
                    region: None,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn wallet_stats_global(&self) -> AppResult<WalletStats> {
        let conn = self.conn.lock().unwrap();

        let (income, expense, entries): (f64, f64, i64) = conn.query_row(
            "SELECT
                COALESCE(SUM(CASE WHEN amount > 0 THEN amount ELSE 0.0 END), 0.0),
                COALESCE(SUM(CASE WHEN amount < 0 THEN amount ELSE 0.0 END), 0.0),
                COUNT(*)
             FROM wallet_journal",
            [],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;

        let top_income = Self::ref_type_sums_global(
            &conn,
            "SELECT ref_type, SUM(amount) s FROM wallet_journal
             WHERE amount > 0 AND ref_type IS NOT NULL
             GROUP BY ref_type ORDER BY s DESC LIMIT 8",
        )?;
        let top_expense = Self::ref_type_sums_global(
            &conn,
            "SELECT ref_type, SUM(amount) s FROM wallet_journal
             WHERE amount < 0 AND ref_type IS NOT NULL
             GROUP BY ref_type ORDER BY s ASC LIMIT 8",
        )?;

        let mut stmt = conn.prepare(
            "SELECT id, date, ref_type, amount, balance, description
             FROM wallet_journal ORDER BY date DESC LIMIT 50",
        )?;
        let recent = stmt
            .query_map([], |r| {
                Ok(JournalRow {
                    id: r.get(0)?,
                    date: r.get(1)?,
                    ref_type: r.get(2)?,
                    amount: r.get(3)?,
                    balance: r.get(4)?,
                    description: r.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(WalletStats {
            income,
            expense,
            net: income + expense,
            entries,
            top_income,
            top_expense,
            recent,
        })
    }

    pub fn systems_activity(&self, character_id: i64) -> AppResult<Vec<SystemActivity>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id,
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(isk_value), 0.0)
             FROM killmails
             WHERE character_id = ?1 AND system_id IS NOT NULL
             GROUP BY system_id",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], Self::map_system_activity)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    pub fn systems_activity_global(&self) -> AppResult<Vec<SystemActivity>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id,
                    COALESCE(SUM(CASE WHEN is_loss = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN is_loss = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(isk_value), 0.0)
             FROM killmails
             WHERE system_id IS NOT NULL
             GROUP BY system_id",
        )?;
        let rows = stmt
            .query_map([], Self::map_system_activity)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    fn map_system_activity(r: &rusqlite::Row) -> rusqlite::Result<SystemActivity> {
        Ok(SystemActivity {
            system_id: r.get(0)?,
            kills: r.get(1)?,
            losses: r.get(2)?,
            isk: r.get(3)?,
        })
    }

    fn ref_type_sums_global(conn: &Connection, sql: &str) -> AppResult<Vec<RefTypeSum>> {
        let mut stmt = conn.prepare(sql)?;
        let rows = stmt
            .query_map([], |r| {
                Ok(RefTypeSum {
                    ref_type: r.get::<_, Option<String>>(0)?.unwrap_or_default(),
                    total: r.get(1)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }
}

// --- Mercado y patrimonio (Fase 1) ---

/// Un punto de la serie histórica de patrimonio.
#[derive(Debug, Clone, serde::Serialize)]
pub struct NetworthPoint {
    pub date: String,
    pub liquid: f64,
    pub asset_value: f64,
    pub total: f64,
}

/// Un punto de la serie histórica de valor de papeles (loot redimible), por día y typeID.
#[derive(Debug, Clone, serde::Serialize)]
pub struct PaperPoint {
    pub date: String,
    pub type_id: i64,
    pub qty: i64,
    pub value: f64,
}

/// Fila de journal a importar desde el CSV de corptools (id = sintético; sin reason/context/partes).
pub struct JournalImportRow {
    pub id: i64,
    pub character_id: i64,
    pub date: String,
    pub ref_type: String,
    pub amount: Option<f64>,
    pub balance: Option<f64>,
    pub description: Option<String>,
    /// Texto legible de corptools: "3x Gist Seraphim @ 1,300,000 ISK\n1x …". NO es el formato de ESI
    /// (`typeID: n`), pero trae nombre, cantidad y valor de cada rata → ratas muertas y bounty BRUTO.
    /// Antes se descartaba, y por eso el histórico salía sin ratas.
    pub reason: Option<String>,
}

/// Una firma o anomalía del escáner de sondas, ya parseada y asignada a un sistema. El pegado no
/// trae el sistema (lo pone el piloto). `note` es la anotación del piloto (p. ej. el destino de un
/// wormhole) y se conserva al re-escanear. Serializa en camelCase-agnóstico: el frontend usa los
/// mismos nombres snake_case.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct SignatureRow {
    pub system_id: i64,
    pub sig_id: String,
    pub sig_group: String,
    pub kind: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub signal_pct: Option<f64>,
    #[serde(default)]
    pub distance_au: Option<f64>,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub first_seen: String,
    #[serde(default)]
    pub last_seen: String,
    /// Cuándo entraste al sitio ("estoy en ella"); NULL si no marcaste entrada. Efímero (muere en el
    /// downtime). El frontend lo pinta como estado "en curso" y calcula el tiempo dentro.
    #[serde(default)]
    pub entered_at: Option<String>,
}

/// Resumen de firmas por sistema para la capa del mapa. Contadores enteros, sin filas de detalle.
#[derive(Debug, Clone, serde::Serialize)]
pub struct SignatureSummary {
    pub system_id: i64,
    pub total: i64,
    pub wormholes: i64,
    /// Wormholes con destino anotado = aristas de ruta en potencia.
    pub wh_noted: i64,
    pub unknown: i64,
}

/// Un sistema con firmas PENDIENTES (para el selector "saltar a un sistema ya trabajado" de la
/// pestaña Pendientes, sin teclear el nombre). Solo cuenta lo pendiente (done_log_id NULL); el
/// nombre lo resuelve el frontend con el SDE.
#[derive(Debug, Clone, serde::Serialize)]
pub struct SignatureSystem {
    pub system_id: i64,
    pub pending: i64,
}

/// Una entrada del HISTÓRICO de exploración: una firma que el piloto marcó como "hecha". Es
/// permanente (no caduca en el downtime) e independiente de la firma viva, que puede haber
/// desaparecido: por eso `system_name`, `kind` y `name` son un snapshot congelado y `sig_id` es solo
/// una referencia, no una clave. `id` es la identidad estable. Fuente de las estadísticas de
/// exploración. Ver koru-desktop-EXPLORACION_HISTORICO_diseno.md.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ExplorationLogRow {
    #[serde(default)]
    pub id: i64,
    pub system_id: i64,
    #[serde(default)]
    pub system_name: String,
    #[serde(default)]
    pub sig_id: Option<String>,
    pub kind: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub scanned_at: Option<String>,
    /// Cuándo entraste (NULL si no marcaste entrada). Con `done_at` da la duración dentro del sitio.
    #[serde(default)]
    pub entered_at: Option<String>,
    #[serde(default)]
    pub done_at: String,
    #[serde(default)]
    pub loot_isk: Option<f64>,
    #[serde(default)]
    pub loot_note: Option<String>,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub character_id: Option<i64>,
}

/// Una RUN cronometrada de actividad (abisal por filamento, o CRAB). `ended_at` NULL = sesión ABIERTA
/// (en curso). Al terminar da la duración; `outcome`+`ship_loss_isk` permiten el P&L honesto (morir en
/// abismo pierde la nave). Ver koru-desktop-ABYSSAL_CRAB_RUNS_diseno.md.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ActivityRun {
    #[serde(default)]
    pub id: i64,
    pub activity: String,
    #[serde(default)]
    pub variant_id: Option<i64>,
    #[serde(default)]
    pub variant_name: String,
    #[serde(default)]
    pub tier: Option<String>,
    #[serde(default)]
    pub weather: Option<String>,
    #[serde(default)]
    pub system_id: Option<i64>,
    #[serde(default)]
    pub system_name: String,
    #[serde(default)]
    pub ship_type_id: Option<i64>,
    #[serde(default)]
    pub started_at: String,
    #[serde(default)]
    pub ended_at: Option<String>,
    #[serde(default)]
    pub outcome: String,
    #[serde(default)]
    pub loot_isk: Option<f64>,
    #[serde(default)]
    pub loot_note: Option<String>,
    #[serde(default)]
    pub ship_loss_isk: Option<f64>,
    #[serde(default)]
    pub note: Option<String>,
    /// Quien REGISTRÓ la run. Con multibox ya no implica que la volara: los que vuelan están en
    /// `chars`. Sin `chars`, se comporta como siempre (él es el único participante).
    #[serde(default)]
    pub character_id: Option<i64>,
    /// Coste de entrada (filamento/baliza) congelado al iniciar. `None` = no declarado.
    #[serde(default)]
    pub entry_cost: Option<f64>,
    /// Cuántas unidades componen ese coste (filamentos/balizas). `None` en las runs anteriores al
    /// 2026-08-13: no se rellena con un 1 porque en las cooperativas sería falso.
    #[serde(default)]
    pub entry_units: Option<i64>,
    /// Fabricador: hasta qué oleada se llegó (1-100). `None` en las demás actividades.
    #[serde(default)]
    pub waves: Option<i64>,
    /// Fabricador: la Rampancy prevista al entrar (suma de las naves). `None` en las demás.
    #[serde(default)]
    pub rampancy: Option<i64>,
    /// Participantes de la run (multibox). Vacío = run de un solo piloto, como toda la vida.
    #[serde(default)]
    pub chars: Vec<RunCharRow>,
}

/// Un personaje que corrió una run. Existe porque con multibox **tiempo y personajes dejan de ser
/// la misma dimensión**: tres alts en una run de 20 minutos son 20 minutos de reloj, no una hora.
///
/// La nave perdida es SUYA a propósito (su coste va a su P&L), mientras que el botín se reparte a
/// partes iguales. Así el alt que muere mucho sale en rojo aunque el conjunto gane dinero — que es
/// justo el dato que hace cambiar un fiteo.
/// Una línea del botín de una run. Ver el comentario de `run_loot` en `schema.sql` para por qué
/// esto es una tabla hija y no una nota, y por qué se guardan `name` y `type_id` a la vez.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct RunLootRow {
    /// `None` = Koru no reconoció el nombre. La línea se guarda igual: perderla sería tirar la
    /// única pista de qué no supo leer el troceador.
    #[serde(default)]
    pub type_id: Option<i64>,
    pub name: String,
    #[serde(default)]
    pub qty: i64,
    /// Valor de la línea, CONGELADO al pegarlo. `None` = sin valorar.
    #[serde(default)]
    pub isk: Option<f64>,
    /// De dónde salió ese valor: `pegado` (columna del juego) | `koru` (búsqueda local) | vacío.
    /// Sin esto, una estimación de Koru y un precio del juego se leerían como el mismo dato.
    #[serde(default)]
    pub isk_src: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct RunCharRow {
    pub character_id: i64,
    /// `ok` salió vivo · `dead` murió · `bail` abortó. Mismos tres estados que la run de un solo
    /// piloto: no inventamos vocabulario nuevo para lo mismo.
    #[serde(default)]
    pub outcome: String,
    #[serde(default)]
    pub ship_type_id: Option<i64>,
    #[serde(default)]
    pub lost_value: f64,
}

/// Pedidos P4: un job de fabricación o reacción que AÚN no ha entregado su producto (activo,
/// pausado o terminado sin recoger). Su producto está «en camino»: el plan lo cuenta como
/// suministro y el calendario como ranura ocupada.
#[derive(Debug, Clone, serde::Serialize)]
pub struct WipJob {
    pub job_id: i64,
    pub character_id: i64,
    pub activity_id: i64,
    pub product_type_id: Option<i64>,
    pub blueprint_type_id: i64,
    pub runs: i64,
    pub status: Option<String>,
    pub end_date: Option<String>,
    /// Solo en los entregados: cuándo se recogió. Ver `orders_wip`.
    pub completed_date: Option<String>,
}

/// Un pedido de producción (SPEC_PEDIDOS.md, P1). Ver el comentario de la tabla en `schema.sql`:
/// el cliente va en `client_char_id` y no en `character_id` a propósito.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ProductionOrder {
    /// `None` al crear; el que devuelve la BD al guardar.
    #[serde(default)]
    pub id: Option<i64>,
    #[serde(default)]
    pub client_name: String,
    #[serde(default)]
    pub client_char_id: Option<i64>,
    pub product_type_id: i64,
    pub product_name: String,
    pub qty: i64,
    #[serde(default)]
    pub due_date: Option<String>,
    #[serde(default)]
    pub price: Option<f64>,
    #[serde(default)]
    pub priority: i64,
    #[serde(default = "order_status_default")]
    pub status: String,
    #[serde(default)]
    pub note: Option<String>,
    #[serde(default)]
    pub created_at: Option<String>,
    #[serde(default)]
    pub updated_at: Option<String>,
}

fn order_status_default() -> String {
    "pending".to_string()
}

/// Una mejora de soberanía instalada en un sistema, ya resuelta contra el SDE por el frontend.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct SovUpgradeRow {
    pub system_id: i64,
    pub type_id: i64,
    pub system_name: String,
    pub type_name: String,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub updated_at: Option<String>,
}

/// Un puente Ansiblex ya resuelto contra el SDE. Par CANÓNICO (a_id < b_id): el wiki lista cada
/// puente dos veces, una por extremo, pero para el grafo de rutas es una sola arista.
/// `ly_declared` es lo que decía la fuente y NO se usa para calcular: los años luz buenos salen de
/// gx/gy/gz del SDE. Se guarda solo para contrastarlo y cazar erratas al pegar.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct AnsiblexRow {
    pub a_id: i64,
    pub b_id: i64,
    pub a_name: String,
    pub b_name: String,
    #[serde(default)]
    pub ly_declared: Option<f64>,
    #[serde(default)]
    pub owner_a: Option<String>,
    #[serde(default)]
    pub owner_b: Option<String>,
    #[serde(default)]
    pub route: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    /// De dónde salió: 'paste' (pegado del wiki de la alianza). Para poder decirlo en la vista.
    #[serde(default = "default_ansiblex_source")]
    pub source: String,
}

fn default_ansiblex_source() -> String {
    "paste".into()
}

/// Ficha de instalación (F1c). Viaja tal cual al frontend: es exactamente lo que el usuario declara.
/// OJO: aquí NO hay porcentajes. Los bonos se derivan del SDE con `type_id` y `rigs` en el momento
/// de calcular; guardarlos congelados sería mentir en cuanto el SDE cambie.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct FacilityRow {
    /// 0 = alta nueva.
    #[serde(default)]
    pub id: i64,
    /// ID de ESI, o None si es una ficha a mano (la de un aliado, o una que aún no existe).
    #[serde(default)]
    pub structure_id: Option<i64>,
    pub name: String,
    pub system_id: i64,
    #[serde(default)]
    pub type_id: Option<i64>,
    #[serde(default)]
    pub has_mfg: bool,
    /// ¿Laboratorio Standup (invención/copia/investigación ME-TE)? Como has_mfg: lo declara el usuario.
    #[serde(default)]
    pub has_lab: bool,
    /// ¿Reactor Standup (Composite/Hybrid/Biochemical)? Solo cabe en refinerías (grupo 1406, dato
    /// del SDE), y esas no fabrican: por eso es un flag propio y no un apaño sobre has_mfg.
    #[serde(default)]
    pub has_reactor: bool,
    #[serde(default)]
    pub rigs: Vec<i64>,
    /// Impuesto del centro en %. `None` = NO LO HAS DECLARADO · `Some(0.0)` = declaraste que no
    /// cobra nada. La diferencia importa: un 0 declarado es un dato, y la ficha con él está
    /// COMPLETA. Muchas estructuras de alianza no cobran, y antes se quedaban en «te falta el
    /// impuesto» para siempre por no poder distinguir las dos cosas.
    #[serde(default)]
    pub tax: Option<f64>,
    /// Impuesto POR ACTIVIDAD, JSON `{"invention":1.0,"reaction_comp":1.0,...}`. Cadena vacía =
    /// no declarado → se usa `tax` para todo, que es como funcionaba hasta ahora.
    ///
    /// Existe porque el juego lo configura así de verdad: una misma Upwell puede cobrar 1% en
    /// invención y 0% en ME/TE, y una refinería lista TRES impuestos de reacción por separado
    /// (compuestas, bioquímicas, híbridas). Con un solo número acertábamos de casualidad.
    /// Claves: mfg · invention · copy · me · te · reaction_comp · reaction_bio · reaction_hyb.
    #[serde(default)]
    pub tax_by_activity: String,
    /// Módulos de servicio declarados (JSON con typeIDs Standup). Vacío = sin declarar.
    /// NO manda en los cálculos: de él se DERIVAN `has_mfg`/`has_lab`/`has_reactor`, que siguen
    /// siendo la fuente. Así una ficha vieja se comporta exactamente igual que ayer.
    #[serde(default)]
    pub services: String,
    #[serde(default)]
    pub eligible: bool,
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub notes: Option<String>,
}

/// Una fila del histórico de precios de mercado (price_history) para la gráfica temporal de R2.
#[derive(Debug, Clone, serde::Serialize)]
pub struct PriceHistoryRow {
    pub date: String,
    pub average: f64,
    pub highest: f64,
    pub lowest: f64,
    pub volume: i64,
    pub order_count: i64,
}

impl Db {
    /// Inserta/actualiza precios de mercado en bloque (type_id, average, adjusted).
    pub fn upsert_prices(&self, rows: &[(i64, Option<f64>, Option<f64>)]) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.transaction()?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO market_prices (type_id, average_price, adjusted_price, updated_at)
                 VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(type_id) DO UPDATE SET
                    average_price = excluded.average_price,
                    adjusted_price = excluded.adjusted_price,
                    updated_at = excluded.updated_at",
            )?;
            for (type_id, avg, adj) in rows {
                stmt.execute(rusqlite::params![type_id, avg, adj, now])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// R2: inserta/actualiza en bloque el histórico de precios de una (región, tipo).
    /// rows = (date, average, highest, lowest, volume, order_count). Idempotente (re-backfill).
    pub fn price_history_upsert(
        &self,
        region_id: i64,
        type_id: i64,
        rows: &[(String, f64, f64, f64, i64, i64)],
    ) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO price_history
                    (region_id, type_id, date, average, highest, lowest, volume, order_count)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)
                 ON CONFLICT(region_id, type_id, date) DO UPDATE SET
                    average = excluded.average, highest = excluded.highest,
                    lowest = excluded.lowest, volume = excluded.volume,
                    order_count = excluded.order_count",
            )?;
            for (date, avg, hi, lo, vol, oc) in rows {
                stmt.execute(rusqlite::params![region_id, type_id, date, avg, hi, lo, vol, oc])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// R2: histórico de precios almacenado de una (región, tipo), en orden cronológico ascendente.
    pub fn price_history_get(
        &self,
        region_id: i64,
        type_id: i64,
    ) -> AppResult<Vec<PriceHistoryRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, average, highest, lowest, volume, order_count
             FROM price_history WHERE region_id = ?1 AND type_id = ?2 ORDER BY date ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![region_id, type_id], |r| {
                Ok(PriceHistoryRow {
                    date: r.get(0)?,
                    average: r.get(1)?,
                    highest: r.get(2)?,
                    lowest: r.get(3)?,
                    volume: r.get(4)?,
                    order_count: r.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Mapa type_id -> precio medio (average_price). Para valorar assets.
    /// Caché ubicación→sistema. Devuelve Some(system_id) si está cacheada (0 = no resuelta),
    /// None si nunca se ha resuelto.
    pub fn location_system_get(&self, location_id: i64) -> Option<i64> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT system_id FROM location_system WHERE location_id = ?1",
            rusqlite::params![location_id],
            |r| r.get::<_, i64>(0),
        )
        .ok()
    }

    /// Guarda en caché la resolución de una ubicación (system_id = 0 → no resuelta / negative cache).
    pub fn location_system_put(&self, location_id: i64, system_id: i64) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO location_system (location_id, system_id, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(location_id) DO UPDATE SET system_id = excluded.system_id, updated_at = excluded.updated_at",
            rusqlite::params![location_id, system_id, now],
        );
    }

    // ---- intel_alias: lo que el piloto declara que significa un trozo de intel ----
    //
    // Ver el comentario largo de la tabla en schema.sql. Aquí solo se mueven datos: quien decide
    // si una declaración es válida es ESI, y eso pasa en `commands.rs` antes de llamar a `put`.

    /// Todas las declaraciones, para dárselas al troceador. Son pocas por definición —una persona
    /// no corrige cien reportes— así que se leen enteras y no hay paginación que mantener.
    ///
    /// Devuelve UNA entrada por línea declarada, **también las que no tienen ningún ítem**: esa es
    /// la declaración «aquí no hay nadie», y si se perdiera el troceador volvería a fichar al
    /// fantasma. Por eso se parte de la cabecera y no de los ítems.
    pub fn intel_alias_list(&self) -> Vec<(String, Vec<(i64, String)>, Vec<(i64, String)>)> {
        let conn = self.conn.lock().unwrap();
        let mut out: Vec<(String, Vec<(i64, String)>, Vec<(i64, String)>)> = Vec::new();
        if let Ok(mut stmt) = conn.prepare("SELECT texto FROM intel_alias_linea ORDER BY texto") {
            if let Ok(rows) = stmt.query_map([], |r| r.get::<_, String>(0)) {
                for texto in rows.flatten() {
                    out.push((texto, Vec::new(), Vec::new()));
                }
            }
        }
        if let Ok(mut stmt) = conn.prepare(
            "SELECT texto, tipo, entity_id, display_name FROM intel_alias_item \
             ORDER BY texto, tipo, display_name",
        ) {
            if let Ok(rows) = stmt.query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, String>(3)?,
                ))
            }) {
                for (texto, tipo, id, nombre) in rows.flatten() {
                    // Un ítem sin cabecera no debería existir (se escriben juntos), pero si lo
                    // hubiera se le crea su línea en vez de tirarlo: mejor una corrección de más
                    // que una que el usuario hizo y no se aplica.
                    let pos = match out.iter().position(|(t, _, _)| *t == texto) {
                        Some(p) => p,
                        None => {
                            out.push((texto.clone(), Vec::new(), Vec::new()));
                            out.len() - 1
                        }
                    };
                    if tipo == "nave" {
                        out[pos].2.push((id, nombre));
                    } else {
                        out[pos].1.push((id, nombre));
                    }
                }
            }
        }
        out
    }

    /// Escribe la declaración ENTERA de una línea, sustituyendo la anterior. Va en una transacción
    /// para que nunca quede una cabecera con la mitad de los ítems: o se ve la corrección completa
    /// o se ve la de antes. `pilotos` y `naves` ya vienen comprobados (ESI y catálogo).
    pub fn intel_alias_put(
        &self,
        texto: &str,
        pilotos: &[(i64, String)],
        naves: &[(i64, String)],
    ) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let texto = texto.trim().to_lowercase();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT INTO intel_alias_linea (texto, created_at) VALUES (?1, ?2)
             ON CONFLICT(texto) DO UPDATE SET created_at = excluded.created_at",
            rusqlite::params![texto, now],
        )?;
        tx.execute("DELETE FROM intel_alias_item WHERE texto = ?1", rusqlite::params![texto])?;
        for (id, nombre) in pilotos {
            tx.execute(
                "INSERT OR REPLACE INTO intel_alias_item (texto, tipo, entity_id, display_name)
                 VALUES (?1, 'piloto', ?2, ?3)",
                rusqlite::params![texto, id, nombre],
            )?;
        }
        for (id, nombre) in naves {
            tx.execute(
                "INSERT OR REPLACE INTO intel_alias_item (texto, tipo, entity_id, display_name)
                 VALUES (?1, 'nave', ?2, ?3)",
                rusqlite::params![texto, id, nombre],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// Deshacer una declaración. Existe desde el principio a propósito: una corrección a mano es
    /// justo lo que alguien puede equivocarse al escribir, y un dato que se mete y no se puede
    /// sacar es peor que no poder meterlo. Se borra también de la tabla vieja: si no, la próxima
    /// migración (una BD restaurada de backup, p. ej.) la resucitaría.
    pub fn intel_alias_del(&self, texto: &str) -> usize {
        let conn = self.conn.lock().unwrap();
        let texto = texto.trim().to_lowercase();
        let _ = conn.execute("DELETE FROM intel_alias_item WHERE texto = ?1", rusqlite::params![texto]);
        let _ = conn.execute("DELETE FROM intel_alias WHERE texto = ?1", rusqlite::params![texto]);
        conn.execute(
            "DELETE FROM intel_alias_linea WHERE texto = ?1",
            rusqlite::params![texto],
        )
        .unwrap_or(0)
    }

    /// ★ QUIÉN ve cada estructura (2026-09-09). Ver el comentario largo de `structure_seen` en
    /// schema.sql: existe para que el bucle de tokens empiece por el personaje que acertó la última
    /// vez, en vez de pagar un 403 por cada alt que va por delante. No es una lista negra.
    pub fn structure_seen_map(&self) -> std::collections::HashMap<i64, i64> {
        let mut m = std::collections::HashMap::new();
        let conn = self.conn.lock().unwrap();
        if let Ok(mut stmt) = conn.prepare("SELECT structure_id, character_id FROM structure_seen") {
            if let Ok(rows) = stmt.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))) {
                for row in rows.flatten() {
                    m.insert(row.0, row.1);
                }
            }
        }
        m
    }

    /// Una sola estructura. `resolve_location_named` se llama una vez por ubicación raíz (pueden
    /// ser cientos en una pasada de assets), así que ahí NO se lee el mapa entero.
    pub fn structure_seen_get(&self, structure_id: i64) -> Option<i64> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT character_id FROM structure_seen WHERE structure_id = ?1",
            rusqlite::params![structure_id],
            |r| r.get::<_, i64>(0),
        )
        .ok()
    }

    pub fn structure_seen_put(&self, structure_id: i64, character_id: i64) {
        if character_id <= 0 {
            return;
        }
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO structure_seen (structure_id, character_id, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(structure_id) DO UPDATE SET character_id = excluded.character_id, updated_at = excluded.updated_at",
            rusqlite::params![structure_id, character_id, now],
        );
    }

    /// ★ EL NOMBRE de una ubicación, guardado (2026-09-02).
    ///
    /// Antes solo se cacheaba el `system_id` y el nombre se volvía a pedir cada vez. Con las
    /// estaciones da igual —el endpoint es público y eterno—, pero **una estructura de jugador
    /// deja de responder el día que pierdes acceso**, y con ella se iba su nombre de todos tus
    /// contratos y assets viejos. El sistema donde estaba lo sabías; cómo se llamaba, no.
    /// Se guarda una vez y ya no se pierde. Misma idea que guardar los contratos: recogerlo
    /// mientras se puede.
    pub fn location_name_put(&self, location_id: i64, name: &str) {
        if name.is_empty() {
            return;
        }
        let conn = self.conn.lock().unwrap();
        let _ = conn.execute(
            "UPDATE location_system SET name = ?2 WHERE location_id = ?1 AND (name IS NULL OR name = '')",
            rusqlite::params![location_id, name],
        );
    }

    /// Nombres guardados de varias ubicaciones, de una tacada.
    pub fn location_names(&self, ids: &[i64]) -> std::collections::HashMap<i64, String> {
        let mut out = std::collections::HashMap::new();
        if ids.is_empty() {
            return out;
        }
        let conn = self.conn.lock().unwrap();
        let marcas = ids.iter().map(|_| "?").collect::<Vec<_>>().join(",");
        let sql = format!(
            "SELECT location_id, name FROM location_system
              WHERE name IS NOT NULL AND name <> '' AND location_id IN ({marcas})"
        );
        if let Ok(mut st) = conn.prepare(&sql) {
            let params: Vec<&dyn rusqlite::ToSql> =
                ids.iter().map(|i| i as &dyn rusqlite::ToSql).collect();
            if let Ok(rows) = st.query_map(params.as_slice(), |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?))
            }) {
                for (k, v) in rows.flatten() {
                    out.insert(k, v);
                }
            }
        }
        out
    }

    /// Borra las resoluciones de ubicación fallidas (system_id = 0). Se llama al arrancar para
    /// que las estructuras de jugador que no se pudieron resolver antes (p. ej. por faltar el scope
    /// `esi-universe.read_structures.v1`) se reintenten. Devuelve cuántas se limpiaron.
    /// F1c — Estructuras de jugador ya resueltas: (location_id, system_id).
    /// Las Upwell tienen `location_id >= 1e12`; `system_id = 0` = nadie tiene acceso (caché negativa),
    /// así que se excluyen. Sale de lo que la resolución de Assets ya cacheó: no gasta ni un request.
    pub fn structures_known(&self) -> AppResult<Vec<(i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT location_id, system_id FROM location_system
             WHERE location_id >= 1000000000000 AND system_id > 0
             ORDER BY location_id",
        )?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    // ---- facility: fichas de instalación (F1c) ----
    //
    // Solo persistimos lo que la máquina no puede deducir (tipo, rigs, servicios, impuesto). Los
    // porcentajes NO se guardan: se derivan del SDE al calcular. Ver el comentario de schema.sql.

    pub fn facility_list(&self) -> AppResult<Vec<FacilityRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            // Las columnas nuevas se añaden SIEMPRE AL FINAL del SELECT: así los índices de las
            // anteriores no se mueven y no hay que reindexar el mapeo de abajo.
            "SELECT id, structure_id, name, system_id, type_id, has_mfg, rigs, tax, eligible,
                    source, notes, has_lab, has_reactor, tax_by_activity, services
             FROM facility ORDER BY eligible DESC, name",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(FacilityRow {
                    id: r.get(0)?,
                    structure_id: r.get(1)?,
                    name: r.get(2)?,
                    system_id: r.get(3)?,
                    type_id: r.get(4)?,
                    has_mfg: r.get::<_, i64>(5)? != 0,
                    rigs: serde_json::from_str(&r.get::<_, String>(6)?).unwrap_or_default(),
                    tax: r.get(7)?,
                    eligible: r.get::<_, i64>(8)? != 0,
                    source: r.get(9)?,
                    notes: r.get(10)?,
                    has_lab: r.get::<_, i64>(11)? != 0,
                    has_reactor: r.get::<_, i64>(12)? != 0,
                    tax_by_activity: r.get(13)?,
                    services: r.get(14)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Alta o edición. `id = None` → alta. Devuelve el id resultante.
    pub fn facility_upsert(&self, f: &FacilityRow) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let rigs = serde_json::to_string(&f.rigs).unwrap_or_else(|_| "[]".into());
        let now = chrono::Utc::now().to_rfc3339();
        if f.id > 0 {
            conn.execute(
                "UPDATE facility SET structure_id=?2, name=?3, system_id=?4, type_id=?5,
                        has_mfg=?6, rigs=?7, tax=?8, eligible=?9, source=?10, notes=?11,
                        updated_at=?12, has_lab=?13, has_reactor=?14, tax_by_activity=?15,
                        services=?16
                 WHERE id=?1",
                rusqlite::params![
                    f.id, f.structure_id, f.name, f.system_id, f.type_id, f.has_mfg as i64, rigs,
                    f.tax, f.eligible as i64, f.source, f.notes, now, f.has_lab as i64,
                    f.has_reactor as i64, f.tax_by_activity, f.services
                ],
            )?;
            return Ok(f.id);
        }
        // ⚠️ El `WHERE structure_id IS NOT NULL` del ON CONFLICT NO es decorativo: el índice único
        // de `facility` es PARCIAL, y SQLite exige que el conflict target repita el WHERE del
        // índice o no casa con ninguna restricción → la sentencia falla AL PREPARARSE y ningún
        // upsert funciona (ni sembrar de ESI ni crear a mano). Verificado en sqlite: sin el WHERE,
        // "ON CONFLICT clause does not match any PRIMARY KEY or UNIQUE constraint".
        conn.execute(
            "INSERT INTO facility (structure_id, name, system_id, type_id, has_mfg, rigs, tax,
                                   eligible, source, notes, updated_at, has_lab, has_reactor,
                                   tax_by_activity, services)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12,?13,?14,?15)
             ON CONFLICT(structure_id) WHERE structure_id IS NOT NULL DO UPDATE SET
                name=excluded.name, system_id=excluded.system_id, type_id=excluded.type_id,
                updated_at=excluded.updated_at",
            rusqlite::params![
                f.structure_id, f.name, f.system_id, f.type_id, f.has_mfg as i64, rigs, f.tax,
                f.eligible as i64, f.source, f.notes, now, f.has_lab as i64, f.has_reactor as i64,
                f.tax_by_activity, f.services
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    pub fn facility_delete(&self, id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM facility WHERE id = ?1", rusqlite::params![id])?;
        Ok(())
    }

    /// ¿Ya hay ficha para esta estructura de ESI? Para no duplicar al sembrar el registro.
    pub fn facility_ids_known(&self) -> AppResult<Vec<i64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT structure_id FROM facility WHERE structure_id IS NOT NULL")?;
        let rows = stmt
            .query_map([], |r| r.get::<_, i64>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    // ---- ansiblex: red de jump bridges de la alianza (declarada, no sincronizada) ----
    //
    // Ver el comentario largo de schema.sql: ESI no expone esta red, así que entra por pegado y el
    // piloto confirma. Una fila por puente (par canónico a_id < b_id), no dos como el wiki.

    pub fn ansiblex_list(&self) -> AppResult<Vec<AnsiblexRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT a_id, b_id, a_name, b_name, ly_declared, owner_a, owner_b, route, status, source
             FROM ansiblex ORDER BY a_name",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(AnsiblexRow {
                    a_id: r.get(0)?,
                    b_id: r.get(1)?,
                    a_name: r.get(2)?,
                    b_name: r.get(3)?,
                    ly_declared: r.get(4)?,
                    owner_a: r.get(5)?,
                    owner_b: r.get(6)?,
                    route: r.get(7)?,
                    status: r.get(8)?,
                    source: r.get(9)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Sustituye la red ENTERA por la que llega. Es a propósito: el wiki de la alianza es la foto
    /// completa, y los puentes se caen, se mueven y cambian de dueño. Fusionar arrastraría puentes
    /// muertos para siempre, y un puente fantasma en el planificador es peor que no tener ninguno:
    /// te manda por una ruta que no existe. Todo dentro de UNA transacción — si algo falla, la red
    /// anterior sigue intacta en vez de quedarse a medias.
    pub fn ansiblex_replace(&self, rows: &[AnsiblexRow]) -> AppResult<usize> {
        let mut conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM ansiblex", [])?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO ansiblex
                     (a_id, b_id, a_name, b_name, ly_declared, owner_a, owner_b, route, status,
                      source, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)",
            )?;
            for r in rows {
                // Blindaje del par canónico: si llegara al revés, lo enderezamos aquí en vez de
                // fiarnos del frontend. La clave primaria depende de ello.
                let (a_id, b_id, a_name, b_name, owner_a, owner_b) = if r.a_id <= r.b_id {
                    (r.a_id, r.b_id, &r.a_name, &r.b_name, &r.owner_a, &r.owner_b)
                } else {
                    (r.b_id, r.a_id, &r.b_name, &r.a_name, &r.owner_b, &r.owner_a)
                };
                stmt.execute(rusqlite::params![
                    a_id,
                    b_id,
                    a_name,
                    b_name,
                    r.ly_declared,
                    owner_a,
                    owner_b,
                    r.route,
                    r.status,
                    r.source,
                    now
                ])?;
            }
        }
        tx.commit()?;
        Ok(rows.len())
    }

    pub fn ansiblex_clear(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM ansiblex", [])?;
        Ok(())
    }

    // ---- sov_upgrade: mejoras de soberanía declaradas por la alianza (mismo trato que ansiblex) ----

    pub fn sov_upgrades_list(&self) -> AppResult<Vec<SovUpgradeRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id, type_id, system_name, type_name, source, updated_at
             FROM sov_upgrade ORDER BY system_name, type_name",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SovUpgradeRow {
                    system_id: r.get(0)?,
                    type_id: r.get(1)?,
                    system_name: r.get(2)?,
                    type_name: r.get(3)?,
                    source: r.get(4)?,
                    updated_at: r.get(5)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Sustituye la lista ENTERA (una hoja = la foto completa), en una transacción.
    pub fn sov_upgrades_replace(&self, rows: &[SovUpgradeRow]) -> AppResult<usize> {
        let mut conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM sov_upgrade", [])?;
        {
            let mut stmt = tx.prepare(
                "INSERT OR REPLACE INTO sov_upgrade
                     (system_id, type_id, system_name, type_name, source, updated_at)
                 VALUES (?1,?2,?3,?4,?5,?6)",
            )?;
            for r in rows {
                stmt.execute(rusqlite::params![
                    r.system_id,
                    r.type_id,
                    r.system_name,
                    r.type_name,
                    r.source.as_deref().unwrap_or("paste"),
                    now
                ])?;
            }
        }
        tx.commit()?;
        Ok(rows.len())
    }

    pub fn sov_upgrades_clear(&self) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM sov_upgrade", [])?;
        Ok(())
    }

    // ---- production_order: pedidos de producción (SPEC_PEDIDOS.md, P1) ----

    pub fn orders_list(&self) -> AppResult<Vec<ProductionOrder>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, client_name, client_char_id, product_type_id, product_name, qty, due_date,
                    price, priority, status, note, created_at, updated_at
             FROM production_order ORDER BY id",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ProductionOrder {
                    id: r.get(0)?,
                    client_name: r.get(1)?,
                    client_char_id: r.get(2)?,
                    product_type_id: r.get(3)?,
                    product_name: r.get(4)?,
                    qty: r.get(5)?,
                    due_date: r.get(6)?,
                    price: r.get(7)?,
                    priority: r.get(8)?,
                    status: r.get(9)?,
                    note: r.get(10)?,
                    created_at: r.get(11)?,
                    updated_at: r.get(12)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Crea (sin `id`) o actualiza (con `id`). Devuelve el id del pedido.
    pub fn order_save(&self, o: &ProductionOrder) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let qty = o.qty.max(1);
        match o.id {
            Some(id) => {
                conn.execute(
                    "UPDATE production_order SET client_name=?1, client_char_id=?2,
                         product_type_id=?3, product_name=?4, qty=?5, due_date=?6, price=?7,
                         priority=?8, status=?9, note=?10, updated_at=?11
                     WHERE id=?12",
                    rusqlite::params![
                        o.client_name, o.client_char_id, o.product_type_id, o.product_name, qty,
                        o.due_date, o.price, o.priority, o.status, o.note, now, id
                    ],
                )?;
                Ok(id)
            }
            None => {
                conn.execute(
                    "INSERT INTO production_order (client_name, client_char_id, product_type_id,
                         product_name, qty, due_date, price, priority, status, note,
                         created_at, updated_at)
                     VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?11)",
                    rusqlite::params![
                        o.client_name, o.client_char_id, o.product_type_id, o.product_name, qty,
                        o.due_date, o.price, o.priority, o.status, o.note, now
                    ],
                )?;
                let id = conn.last_insert_rowid();
                Ok(id)
            }
        }
    }

    pub fn order_delete(&self, id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM production_order WHERE id = ?1", rusqlite::params![id])?;
        // Sus asignaciones de jobs: sin el pedido, esos jobs vuelven a «automático».
        conn.execute("DELETE FROM production_order_job WHERE order_id = ?1", rusqlite::params![id])?;
        Ok(())
    }

    /// De qué pedido es cada job que el piloto ha asignado a mano: pares [job_id, order_id]
    /// (order_id 0 = de ningún pedido). Los que no salen aquí son automáticos.
    pub fn order_jobs_list(&self) -> AppResult<Vec<(i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT job_id, order_id FROM production_order_job")?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Asigna un job a un pedido (0 = a ninguno). `None` = borrar: vuelve a automático.
    pub fn order_job_set(&self, job_id: i64, order_id: Option<i64>) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        match order_id {
            None => {
                conn.execute(
                    "DELETE FROM production_order_job WHERE job_id = ?1",
                    rusqlite::params![job_id],
                )?;
            }
            Some(oid) => {
                let now = chrono::Utc::now().to_rfc3339();
                conn.execute(
                    "INSERT INTO production_order_job (job_id, order_id, updated_at) VALUES (?1, ?2, ?3)
                     ON CONFLICT(job_id) DO UPDATE SET order_id = excluded.order_id, updated_at = excluded.updated_at",
                    rusqlite::params![job_id, oid, now],
                )?;
            }
        }
        Ok(())
    }

    /// Pedidos P4: jobs de fabricación (1) y reacción (9, y 11 por si ESI usa el id nuevo) que
    /// no han entregado todavía. Lee la BD que ya llena el auto_sync: cero llamadas a ESI.
    /// `delivered_since` (RFC3339): también los ENTREGADOS desde entonces — el llamante decide
    /// cuáles siguen sin aparecer en la foto de assets.
    pub fn industry_wip(&self, delivered_since: &str) -> AppResult<Vec<WipJob>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT job_id, character_id, activity_id, product_type_id, blueprint_type_id, runs,
                    status, end_date, completed_date
             FROM industry_job
             WHERE activity_id IN (1, 9, 11)
               AND (status IN ('active', 'paused', 'ready')
                    OR (status = 'delivered' AND completed_date IS NOT NULL
                        AND completed_date >= ?1))",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![delivered_since], |r| {
                Ok(WipJob {
                    job_id: r.get(0)?,
                    character_id: r.get(1)?,
                    activity_id: r.get(2)?,
                    product_type_id: r.get(3)?,
                    blueprint_type_id: r.get(4)?,
                    runs: r.get(5)?,
                    status: r.get(6)?,
                    end_date: r.get(7)?,
                    completed_date: r.get(8)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Decisiones de obtención por tipo (P2): typeID → vía.
    pub fn sourcing_list(&self) -> AppResult<Vec<(i64, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare("SELECT type_id, via FROM production_sourcing")?;
        let rows = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Fija la vía de un tipo. Vía vacía = borrar la decisión (vuelve a «sin decidir»).
    pub fn sourcing_set(&self, type_id: i64, via: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        if via.trim().is_empty() {
            conn.execute(
                "DELETE FROM production_sourcing WHERE type_id = ?1",
                rusqlite::params![type_id],
            )?;
        } else {
            let now = chrono::Utc::now().to_rfc3339();
            conn.execute(
                "INSERT INTO production_sourcing (type_id, via, updated_at) VALUES (?1, ?2, ?3)
                 ON CONFLICT(type_id) DO UPDATE SET via = excluded.via, updated_at = excluded.updated_at",
                rusqlite::params![type_id, via, now],
            )?;
        }
        Ok(())
    }

    /// Firmas PENDIENTES de un sistema (las que salen en la pestaña "Pendientes"). Filtra las ya
    /// marcadas como hechas (`done_log_id` no NULL): esas viven en `exploration_log` y se ven en el
    /// Histórico, no aquí. Una firma hecha se puede "deshacer" (ver `signature_mark_done_undo`), lo
    /// que vuelve a poner `done_log_id` a NULL y la reintegra a esta lista si sigue viva.
    pub fn signatures_list(&self, system_id: i64) -> AppResult<Vec<SignatureRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id, sig_id, sig_group, kind, name, signal_pct, distance_au, note,
                    first_seen, last_seen, entered_at
             FROM signatures WHERE system_id = ?1 AND done_log_id IS NULL ORDER BY kind, sig_id",
        )?;
        let rows = stmt
            .query_map([system_id], |r| {
                Ok(SignatureRow {
                    system_id: r.get(0)?,
                    sig_id: r.get(1)?,
                    sig_group: r.get(2)?,
                    kind: r.get(3)?,
                    name: r.get(4)?,
                    signal_pct: r.get(5)?,
                    distance_au: r.get(6)?,
                    note: r.get(7)?,
                    first_seen: r.get(8)?,
                    last_seen: r.get(9)?,
                    entered_at: r.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Vuelca un escaneo de UN sistema. A diferencia de Ansiblex (reemplazo total), aquí:
    ///  - se hace UPSERT por firma: si la firma ya existía, se conservan `first_seen` y `note`
    ///    (la anotación del piloto —p. ej. el destino de un wormhole— no se pierde al re-escanear);
    ///  - se borran las firmas de ESE sistema que ya no aparecen, pero SOLO dentro de los grupos
    ///    presentes en el pegado. Así, pegar solo la pestaña de anomalías no borra las firmas
    ///    sondeadas (y viceversa): un escaneo filtrado no arrasa lo que no muestra.
    /// Todo en una transacción: si algo falla, el sistema queda como estaba.
    pub fn signatures_replace_system(
        &self,
        system_id: i64,
        rows: &[SignatureRow],
    ) -> AppResult<usize> {
        use std::collections::HashSet;
        let mut conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.transaction()?;

        // Grupos presentes en el pegado (para acotar el borrado a lo que el escaneo SÍ cubre).
        let has_anomaly = rows.iter().any(|r| r.sig_group == "anomaly");
        let has_signature = rows.iter().any(|r| r.sig_group == "signature");
        let new_ids: HashSet<&str> = rows.iter().map(|r| r.sig_id.as_str()).collect();

        // SQL estático + iteración en Rust (más seguro que construir un IN(...) dinámico): saco las
        // firmas actuales de este sistema y borro las que ya no aparecen, dentro de los grupos que el
        // pegado cubre. Así, pegar solo anomalías no borra las firmas sondeadas (ni al revés).
        {
            let mut sel = tx.prepare(
                "SELECT sig_id, sig_group FROM signatures WHERE system_id = ?1",
            )?;
            let existing: Vec<(String, String)> = sel
                .query_map([system_id], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?
                .collect::<Result<Vec<_>, _>>()?;
            let mut del = tx.prepare(
                "DELETE FROM signatures WHERE system_id = ?1 AND sig_id = ?2",
            )?;
            for (sig_id, grp) in existing {
                let group_covered =
                    (grp == "anomaly" && has_anomaly) || (grp == "signature" && has_signature);
                if group_covered && !new_ids.contains(sig_id.as_str()) {
                    del.execute(rusqlite::params![system_id, sig_id])?;
                }
            }
        }

        {
            // UPSERT: conserva first_seen y note de la fila que ya existía.
            let mut stmt = tx.prepare(
                "INSERT INTO signatures
                     (system_id, sig_id, sig_group, kind, name, signal_pct, distance_au,
                      note, first_seen, last_seen)
                 VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?9)
                 ON CONFLICT(system_id, sig_id) DO UPDATE SET
                     sig_group   = excluded.sig_group,
                     kind        = excluded.kind,
                     name        = excluded.name,
                     signal_pct  = excluded.signal_pct,
                     distance_au = excluded.distance_au,
                     last_seen   = excluded.last_seen",
            )?;
            for r in rows {
                stmt.execute(rusqlite::params![
                    system_id,
                    r.sig_id,
                    r.sig_group,
                    r.kind,
                    r.name,
                    r.signal_pct,
                    r.distance_au,
                    r.note,
                    now,
                ])?;
            }
        }
        tx.commit()?;
        Ok(rows.len())
    }

    /// Anota una firma (p. ej. el destino de un wormhole). Se guarda aunque `note` sea vacío (= borrar
    /// la nota). No toca el resto de la fila.
    pub fn signature_set_note(
        &self,
        system_id: i64,
        sig_id: &str,
        note: Option<&str>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE signatures SET note = ?3 WHERE system_id = ?1 AND sig_id = ?2",
            rusqlite::params![system_id, sig_id, note],
        )?;
        Ok(())
    }

    pub fn signatures_clear_system(&self, system_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM signatures WHERE system_id = ?1", [system_id])?;
        Ok(())
    }

    /// Descarta UNA firma viva (desapareció: la hizo otro, caducó, o te equivocaste). NO va al
    /// histórico —no la hiciste tú—: solo se borra de Pendientes. Irreversible (es dato vivo; si sigue
    /// existiendo reaparece al re-pegar el escaneo).
    pub fn signature_delete(&self, system_id: i64, sig_id: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM signatures WHERE system_id = ?1 AND sig_id = ?2",
            rusqlite::params![system_id, sig_id],
        )?;
        Ok(())
    }

    /// Nombre del sitio a mano. El escáner lo rellena al sondear del todo, pero el piloto puede
    /// escribirlo antes (o corregirlo). No toca el resto de la fila.
    pub fn signature_set_name(&self, system_id: i64, sig_id: &str, name: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE signatures SET name = ?3 WHERE system_id = ?1 AND sig_id = ?2",
            rusqlite::params![system_id, sig_id, name],
        )?;
        Ok(())
    }

    /// Marca (o desmarca) que ESTÁS EN el sitio: `entered=true` sella `entered_at = ahora`,
    /// `entered=false` lo pone a NULL (saliste sin completar / te equivocaste). Al marcar «hecha»
    /// después, la duración = done_at − entered_at. No toca el resto de la fila.
    pub fn signature_set_entered(
        &self,
        system_id: i64,
        sig_id: &str,
        entered: bool,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let val: Option<String> = if entered {
            Some(chrono::Utc::now().to_rfc3339())
        } else {
            None
        };
        conn.execute(
            "UPDATE signatures SET entered_at = ?3 WHERE system_id = ?1 AND sig_id = ?2",
            rusqlite::params![system_id, sig_id, val],
        )?;
        Ok(())
    }

    /// Reclasifica una firma a mano (combate/ore/gas/data/relic/wormhole/unknown). Una firma sin
    /// identificar llega SIN categoría del escáner; el piloto la clasifica al descubrir qué es. Si
    /// deja de ser wormhole, se borra su nota de destino (ya no tiene sentido como arista de ruta).
    pub fn signature_set_kind(&self, system_id: i64, sig_id: &str, kind: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        if kind == "wormhole" {
            conn.execute(
                "UPDATE signatures SET kind = ?3 WHERE system_id = ?1 AND sig_id = ?2",
                rusqlite::params![system_id, sig_id, kind],
            )?;
        } else {
            conn.execute(
                "UPDATE signatures SET kind = ?3, note = NULL WHERE system_id = ?1 AND sig_id = ?2",
                rusqlite::params![system_id, sig_id, kind],
            )?;
        }
        Ok(())
    }

    /// Resumen por sistema para la CAPA del mapa: cuántas firmas, cuántos wormholes, cuántos de esos
    /// wormholes tienen destino anotado (= arista de ruta en potencia) y cuántas firmas siguen sin
    /// identificar. Un solo GROUP BY: barato aunque el piloto tenga cientos de sistemas escaneados.
    pub fn signatures_summary(&self) -> AppResult<Vec<SignatureSummary>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id,
                    COUNT(*) AS total,
                    SUM(CASE WHEN kind = 'wormhole' THEN 1 ELSE 0 END) AS wormholes,
                    SUM(CASE WHEN kind = 'wormhole' AND note IS NOT NULL AND note <> ''
                             THEN 1 ELSE 0 END) AS wh_noted,
                    SUM(CASE WHEN kind = 'unknown' THEN 1 ELSE 0 END) AS unknown
             FROM signatures GROUP BY system_id",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SignatureSummary {
                    system_id: r.get(0)?,
                    total: r.get(1)?,
                    wormholes: r.get(2)?,
                    wh_noted: r.get(3)?,
                    unknown: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Todos los wormholes CON destino anotado (de cualquier sistema), para construir las aristas de
    /// ruta. El destino se resuelve a sistema en el frontend (tiene el SDE). Fase 2b.
    pub fn signatures_wormhole_notes(&self) -> AppResult<Vec<SignatureRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id, sig_id, sig_group, kind, name, signal_pct, distance_au, note,
                    first_seen, last_seen, entered_at
             FROM signatures
             WHERE kind = 'wormhole' AND note IS NOT NULL AND note <> ''",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SignatureRow {
                    system_id: r.get(0)?,
                    sig_id: r.get(1)?,
                    sig_group: r.get(2)?,
                    kind: r.get(3)?,
                    name: r.get(4)?,
                    signal_pct: r.get(5)?,
                    distance_au: r.get(6)?,
                    note: r.get(7)?,
                    first_seen: r.get(8)?,
                    last_seen: r.get(9)?,
                    entered_at: r.get(10)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Sistemas con AL MENOS una firma pendiente, con su recuento (para el selector rápido de la
    /// pestaña Pendientes). Reciente/más cargado primero. El nombre lo pone el frontend (SDE).
    pub fn signatures_systems(&self) -> AppResult<Vec<SignatureSystem>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT system_id, COUNT(*) AS pending
             FROM signatures WHERE done_log_id IS NULL
             GROUP BY system_id ORDER BY pending DESC, system_id",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(SignatureSystem {
                    system_id: r.get(0)?,
                    pending: r.get(1)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    // ---- Histórico de exploración (firmas "hechas" → exploration_log) ----

    /// Marca una firma viva como HECHA: inserta una entrada permanente en `exploration_log`
    /// (snapshot congelado + loot) y enlaza la firma viva con esa entrada (`done_log_id`) para
    /// ocultarla de Pendientes sin borrarla (permite deshacer). Todo en una transacción: o entra el
    /// registro Y se marca la firma, o no pasa nada. `system_name` lo aporta el frontend (tiene el
    /// SDE); `character_id` es opcional (personaje activo, si lo hay). Devuelve el `id` del log.
    pub fn signature_mark_done(
        &self,
        system_id: i64,
        system_name: &str,
        sig_id: &str,
        loot_isk: Option<f64>,
        loot_note: Option<&str>,
        note: Option<&str>,
        character_id: Option<i64>,
    ) -> AppResult<i64> {
        let mut conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.transaction()?;
        // Snapshot de la firma viva (kind/name/first_seen/entered_at). Si no existe, es error del
        // llamante. `entered_at` puede ser NULL (marcaste hecha sin haber marcado entrada): entonces
        // no hay duración, y no pasa nada.
        let (kind, name, scanned_at, entered_at): (String, String, String, Option<String>) =
            tx.query_row(
                "SELECT kind, name, first_seen, entered_at FROM signatures
                 WHERE system_id = ?1 AND sig_id = ?2",
                rusqlite::params![system_id, sig_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )?;
        tx.execute(
            "INSERT INTO exploration_log
                 (system_id, system_name, sig_id, kind, name, scanned_at, entered_at, done_at,
                  loot_isk, loot_note, note, character_id)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11,?12)",
            rusqlite::params![
                system_id, system_name, sig_id, kind, name, scanned_at, entered_at, now,
                loot_isk, loot_note, note, character_id
            ],
        )?;
        let log_id = tx.last_insert_rowid();
        tx.execute(
            "UPDATE signatures SET done_log_id = ?3 WHERE system_id = ?1 AND sig_id = ?2",
            rusqlite::params![system_id, sig_id, log_id],
        )?;
        tx.commit()?;
        Ok(log_id)
    }

    /// Deshace un "hecha": borra la entrada del log y, si la firma viva sigue existiendo, le pone
    /// `done_log_id` a NULL para que vuelva a Pendientes. Si el downtime ya la purgó, el UPDATE afecta
    /// a 0 filas (no hay nada que reabrir) y el borrado del log basta. Idempotente y a prueba de purga.
    pub fn signature_mark_done_undo(&self, log_id: i64) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM exploration_log WHERE id = ?1", [log_id])?;
        tx.execute(
            "UPDATE signatures SET done_log_id = NULL WHERE done_log_id = ?1",
            [log_id],
        )?;
        tx.commit()?;
        Ok(())
    }

    /// El HISTÓRICO completo, reciente→antiguo. El frontend filtra por personaje/sistema/tipo/fecha y
    /// saca las estadísticas. Barato: una tabla propia, indexada por done_at.
    pub fn exploration_log_list(&self) -> AppResult<Vec<ExplorationLogRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, system_id, system_name, sig_id, kind, name, scanned_at, entered_at, done_at,
                    loot_isk, loot_note, note, character_id
             FROM exploration_log ORDER BY done_at DESC, id DESC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(ExplorationLogRow {
                    id: r.get(0)?,
                    system_id: r.get(1)?,
                    system_name: r.get(2)?,
                    sig_id: r.get(3)?,
                    kind: r.get(4)?,
                    name: r.get(5)?,
                    scanned_at: r.get(6)?,
                    entered_at: r.get(7)?,
                    done_at: r.get(8)?,
                    loot_isk: r.get(9)?,
                    loot_note: r.get(10)?,
                    note: r.get(11)?,
                    character_id: r.get(12)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Edita el loot / notas de una entrada del histórico ya cerrada (los tres campos se sobrescriben
    /// con lo que llegue, `None` = dejar vacío). No toca el snapshot ni las fechas.
    pub fn exploration_log_set(
        &self,
        id: i64,
        loot_isk: Option<f64>,
        loot_note: Option<&str>,
        note: Option<&str>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE exploration_log SET loot_isk = ?2, loot_note = ?3, note = ?4 WHERE id = ?1",
            rusqlite::params![id, loot_isk, loot_note, note],
        )?;
        Ok(())
    }

    // ---- Runs de actividad cronometradas (abisal por filamento / CRAB) → activity_runs ----

    /// Arranca una run: la deja ABIERTA (`ended_at` NULL, `outcome`='open') con `started_at`=ahora.
    /// Devuelve su id. La sesión abierta persiste (sobrevive a cerrar Koru a mitad de run).
    #[allow(clippy::too_many_arguments)]
    pub fn run_start(
        &self,
        activity: &str,
        variant_id: Option<i64>,
        variant_name: &str,
        tier: Option<&str>,
        weather: Option<&str>,
        system_id: Option<i64>,
        system_name: &str,
        ship_type_id: Option<i64>,
        character_id: Option<i64>,
        // Lo que costó entrar (filamento/baliza), estimado a mercado al iniciar y CONGELADO aquí:
        // valorarlo luego con el precio de hoy cambiaría tu P&L del pasado cada vez que se mueve
        // el mercado. `None` = no declarado.
        entry_cost: Option<f64>,
        // Unidades que componen ese coste: 1 baliza en CRAB, y en el abismo 1 crucero / 2
        // destructores / 3 fragatas — una por nave.
        entry_units: Option<i64>,
        // Fabricador: la Rampancy prevista al entrar. `None` en las demás actividades.
        rampancy: Option<i64>,
    ) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO activity_runs
                 (activity, variant_id, variant_name, tier, weather, system_id, system_name,
                  ship_type_id, started_at, outcome, character_id, entry_cost, entry_units, rampancy)
             VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,'open',?10,?11,?12,?13)",
            rusqlite::params![
                activity, variant_id, variant_name, tier, weather, system_id, system_name,
                ship_type_id, now, character_id, entry_cost, entry_units, rampancy
            ],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// El botín de una run, objeto a objeto. REEMPLAZA el que hubiera: volver a pegar corrige, no
    /// acumula — si no, un segundo pegado duplicaría el botín entero sin avisar.
    ///
    /// Mismo patrón que `ansiblex_replace`: borrar + insertar dentro de UNA transacción, así no
    /// existe el instante en que la run se quedó sin botín.
    ///
    /// `pos` lo pone el servidor por el orden del vector recibido, no el frontend: es parte de la
    /// clave primaria y dejar que la calcule el llamante es pedirle que no se equivoque.
    pub fn run_loot_set(&self, run_id: i64, items: &[RunLootRow]) -> AppResult<usize> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM run_loot WHERE run_id = ?1", rusqlite::params![run_id])?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO run_loot (run_id, pos, type_id, name, qty, isk, isk_src)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)",
            )?;
            for (pos, it) in items.iter().enumerate() {
                stmt.execute(rusqlite::params![
                    run_id,
                    pos as i64,
                    it.type_id,
                    it.name.trim(),
                    it.qty,
                    it.isk,
                    it.isk_src,
                ])?;
            }
        }
        tx.commit()?;
        Ok(items.len())
    }

    /// El botín de una run, en el orden en que se pegó. Se lee SOLO cuando se pide (la ficha de
    /// detalle): un pegado son decenas de líneas y no tienen por qué viajar con cada listado.
    pub fn run_loot_list(&self, run_id: i64) -> AppResult<Vec<RunLootRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT type_id, name, qty, isk, isk_src FROM run_loot
              WHERE run_id = ?1 ORDER BY pos",
        )?;
        let v = stmt
            .query_map(rusqlite::params![run_id], |r| {
                Ok(RunLootRow {
                    type_id: r.get(0)?,
                    name: r.get(1)?,
                    qty: r.get(2)?,
                    isk: r.get(3)?,
                    isk_src: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(v)
    }

    /// El botín de un SITIO DE EXPLORACIÓN, objeto a objeto. Espejo de `run_loot_set`: mismo
    /// reemplazo dentro de una transacción y mismo `pos` puesto por el servidor.
    ///
    /// Va a su propia tabla y no a `run_loot` porque el padre es otro — el porqué entero está en el
    /// comentario de `exploration_loot` en `schema.sql`, y se resume en que una clave foránea no
    /// puede apuntar a dos tablas y el cascade es lo que aquí protege el dato.
    ///
    /// Reutiliza `RunLootRow` a propósito: es exactamente la misma línea de botín, sale del mismo
    /// `lineasDeBotin()` del frontend y darle un tipo gemelo solo crearía dos verdades que mantener.
    /// ★ «Revalorar» (2026-10-24): reemplaza las líneas del botín y pone el TOTAL del padre a la
    /// suma de las líneas, en UNA transacción. Nació de un tester: la consulta de precios falló al
    /// guardar y la escalación se quedó con todas las líneas en «—» y sin total. Va junto porque
    /// líneas y total por separado podrían quedar descuadrados si falla la segunda llamada.
    /// `fuente`: "run" (activity_runs/run_loot) o "exploracion" (exploration_log/exploration_loot).
    pub fn loot_revalue(&self, fuente: &str, id: i64, items: &[RunLootRow]) -> AppResult<f64> {
        let (hija, fk, padre) = match fuente {
            "run" => ("run_loot", "run_id", "activity_runs"),
            "exploracion" => ("exploration_loot", "log_id", "exploration_log"),
            _ => return Err(crate::error::AppError::Other(format!("fuente desconocida: {fuente}"))),
        };
        let total: f64 = items.iter().filter_map(|i| i.isk).sum();
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute(&format!("DELETE FROM {hija} WHERE {fk} = ?1"), rusqlite::params![id])?;
        {
            let mut stmt = tx.prepare(&format!(
                "INSERT INTO {hija} ({fk}, pos, type_id, name, qty, isk, isk_src)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)"
            ))?;
            for (pos, it) in items.iter().enumerate() {
                stmt.execute(rusqlite::params![
                    id,
                    pos as i64,
                    it.type_id,
                    it.name.trim(),
                    it.qty,
                    it.isk,
                    it.isk_src,
                ])?;
            }
        }
        tx.execute(
            &format!("UPDATE {padre} SET loot_isk = ?2 WHERE id = ?1"),
            rusqlite::params![id, if total > 0.0 { Some(total) } else { None }],
        )?;
        tx.commit()?;
        Ok(total)
    }

    pub fn exploration_loot_set(&self, log_id: i64, items: &[RunLootRow]) -> AppResult<usize> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute(
            "DELETE FROM exploration_loot WHERE log_id = ?1",
            rusqlite::params![log_id],
        )?;
        {
            let mut stmt = tx.prepare(
                "INSERT INTO exploration_loot (log_id, pos, type_id, name, qty, isk, isk_src)
                 VALUES (?1,?2,?3,?4,?5,?6,?7)",
            )?;
            for (pos, it) in items.iter().enumerate() {
                stmt.execute(rusqlite::params![
                    log_id,
                    pos as i64,
                    it.type_id,
                    it.name.trim(),
                    it.qty,
                    it.isk,
                    it.isk_src,
                ])?;
            }
        }
        tx.commit()?;
        Ok(items.len())
    }

    /// El botín de un sitio de exploración, en el orden en que se pegó. Se lee SOLO cuando se pide.
    pub fn exploration_loot_list(&self, log_id: i64) -> AppResult<Vec<RunLootRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT type_id, name, qty, isk, isk_src FROM exploration_loot
              WHERE log_id = ?1 ORDER BY pos",
        )?;
        let v = stmt
            .query_map(rusqlite::params![log_id], |r| {
                Ok(RunLootRow {
                    type_id: r.get(0)?,
                    name: r.get(1)?,
                    qty: r.get(2)?,
                    isk: r.get(3)?,
                    isk_src: r.get(4)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(v)
    }

    pub fn run_end(
        &self,
        id: i64,
        outcome: &str,
        loot_isk: Option<f64>,
        loot_note: Option<&str>,
        ship_loss_isk: Option<f64>,
        note: Option<&str>,
        // Fabricador: hasta qué oleada se llegó. Las demás actividades pasan `None` y la columna
        // no se toca (COALESCE con lo que hubiera).
        waves: Option<i64>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE activity_runs SET ended_at = ?2, outcome = ?3, loot_isk = ?4, loot_note = ?5,
                    ship_loss_isk = ?6, note = ?7, waves = COALESCE(?8, waves) WHERE id = ?1",
            rusqlite::params![id, now, outcome, loot_isk, loot_note, ship_loss_isk, note, waves],
        )?;
        Ok(())
    }

    /// ★★ LA NAVE PERDIDA LA SABE EL KILLMAIL — pregunta suya (2026-09-09).
    ///
    /// *«no entiendo lo del botín antes de morir, eso no debería cazarlo directamente la kill»*.
    /// Tenía razón a medias, y la mitad buena es esta: **el botín que sacaste ANTES de morir no
    /// está en el killmail** (la kill solo enseña lo que iba dentro cuando reventó), pero **la nave
    /// y el fit SÍ**, y Koru ya los guarda en `killmails.isk_value` desde zKillboard. Le estaba
    /// pidiendo un número que estaba en su propia base de datos — la misma regla que él me enseñó
    /// con el botín («no pedir una cifra que Koru sabe sacar»), incumplida un día después.
    ///
    /// # Por qué no se puede rellenar al cerrar, y por eso esto es un BARRIDO
    ///
    /// En el instante en que pulsas ☠ **el killmail todavía no existe**: tarda minutos en llegar a
    /// ESI y a zKill. Así que esto corre DESPUÉS de sincronizar killmails y completa lo que quedó
    /// pendiente. También se llama al cerrar, por si ya estaba.
    ///
    /// # La ventana, y por qué es asimétrica
    ///
    /// `[inicio − 60 min, fin + 10 min]`. Hacia atrás mucho porque **quien cierra con «Hecha» sin
    /// haber pulsado «Voy» crea la run en ese momento**: `started_at` es cuando lo apuntó, no
    /// cuando murió. Hacia delante poco: después de cerrar ya no puede morir en esa run.
    ///
    /// 🚨 **SOLO SI HAY UNA ÚNICA PÉRDIDA EN LA VENTANA.** Con dos no se adivina — es la misma
    /// regla que las abreviaturas de sistema y las naves por prefijo. Atribuir la pérdida
    /// equivocada es peor que dejar el hueco, que ya lo puede rellenar él a mano.
    ///
    /// ⚠️ Y NUNCA pisa un valor ya puesto: si lo declaró él, manda lo suyo.
    ///
    /// ⚠️ LA TRAMPA DE LAS FECHAS, que cazó la prueba y no el razonamiento: `started_at` viene de
    /// `to_rfc3339()` (`...T15:20:00.123+00:00`) y `killed_at` de ESI (`...T15:26:41Z`) — **dos
    /// formatos distintos**. Y `datetime()` de SQLite devuelve la fecha con ESPACIO en vez de `T`,
    /// así que comparar su salida contra un texto con `T` fallaba siempre en el límite superior.
    /// Por eso pasan los DOS lados por `datetime()`: una sola forma, y no se pueden volver a
    /// separar. SQL validado en SQLite con 9 casos + idempotencia antes de escribir esto.
    pub fn runs_completar_perdidas(&self) -> AppResult<usize> {
        const VENTANA: &str = "k.is_loss = 1 AND k.character_id = r.character_id \
             AND k.isk_value IS NOT NULL \
             AND datetime(substr(k.killed_at,1,19)) >= datetime(substr(r.started_at,1,19), '-60 minutes') \
             AND datetime(substr(k.killed_at,1,19)) <= datetime(substr(r.ended_at,1,19), '+10 minutes')";
        let conn = self.conn.lock().unwrap();
        let n = conn.execute(
            &format!(
                "UPDATE activity_runs AS r
                    SET ship_loss_isk = (SELECT k.isk_value FROM killmails k WHERE {VENTANA})
                  WHERE r.outcome = 'died' AND r.ship_loss_isk IS NULL
                    AND r.character_id IS NOT NULL AND r.ended_at IS NOT NULL
                    AND (SELECT COUNT(*) FROM killmails k WHERE {VENTANA}) = 1"
            ),
            [],
        )?;
        Ok(n)
    }

    /// La run ABIERTA (en curso) de un personaje PARA UNA ACTIVIDAD ('abyssal'/'crab'), si la hay —
    /// para restaurar el cronómetro al abrir Koru. Filtrada por actividad: una run CRAB abierta no
    /// debe aparecer como sesión en curso de abisales (ni al revés). SQL validado en Python (SQLite).
    pub fn run_active(&self, activity: &str, character_id: Option<i64>) -> AppResult<Option<ActivityRun>> {
        let conn = self.conn.lock().unwrap();
        let row = conn
            .query_row(
                "SELECT id, activity, variant_id, variant_name, tier, weather, system_id, system_name,
                        ship_type_id, started_at, ended_at, outcome, loot_isk, loot_note, ship_loss_isk,
                        note, character_id, entry_cost, entry_units, waves, rampancy
                 FROM activity_runs
                 WHERE ended_at IS NULL AND activity = ?1
                   AND (character_id = ?2 OR (?2 IS NULL AND character_id IS NULL))
                 ORDER BY started_at DESC LIMIT 1",
                rusqlite::params![activity, character_id],
                Self::map_activity_run,
            )
            .ok();
        Ok(match row {
            Some(mut r) => {
                r.chars = Self::run_chars_of(&conn, r.id)?;
                Some(r)
            }
            None => None,
        })
    }

    /// Participantes de UNA run. Vacío = run de un solo piloto (el `character_id` de la run).
    fn run_chars_of(conn: &rusqlite::Connection, run_id: i64) -> AppResult<Vec<RunCharRow>> {
        let mut stmt = conn.prepare(
            "SELECT character_id, outcome, ship_type_id, lost_value
             FROM activity_run_chars WHERE run_id = ?1 ORDER BY character_id",
        )?;
        let rows = stmt
            .query_map([run_id], |r| {
                Ok(RunCharRow {
                    character_id: r.get(0)?,
                    outcome: r.get(1)?,
                    ship_type_id: r.get(2)?,
                    lost_value: r.get(3)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Sustituye los participantes de una run (borrar + insertar, en transacción). Es idempotente
    /// y no deja estados a medias: con multibox se edita la lista entera, no fila a fila.
    pub fn run_chars_set(&self, run_id: i64, chars: &[RunCharRow]) -> AppResult<()> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute("DELETE FROM activity_run_chars WHERE run_id = ?1", [run_id])?;
        for c in chars {
            tx.execute(
                "INSERT INTO activity_run_chars (run_id, character_id, outcome, ship_type_id, lost_value)
                 VALUES (?1,?2,?3,?4,?5)",
                rusqlite::params![
                    run_id,
                    c.character_id,
                    // `&str` en las dos ramas: `&c.outcome` sería `&String` y no casa el tipo.
                    if c.outcome.is_empty() { "ok" } else { c.outcome.as_str() },
                    c.ship_type_id,
                    c.lost_value
                ],
            )?;
        }
        tx.commit()?;
        Ok(())
    }

    /// El HISTÓRICO de runs FINALIZADAS de UNA ACTIVIDAD (reciente→antiguo). El frontend filtra y saca
    /// estadísticas (ISK/h por tier/clima, tasa de muerte, P&L neto). Las abiertas (en curso) NO salen aquí.
    pub fn run_list(&self, activity: &str) -> AppResult<Vec<ActivityRun>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, activity, variant_id, variant_name, tier, weather, system_id, system_name,
                    ship_type_id, started_at, ended_at, outcome, loot_isk, loot_note, ship_loss_isk,
                    note, character_id, entry_cost, entry_units, waves, rampancy
             FROM activity_runs WHERE ended_at IS NOT NULL AND activity = ?1
             ORDER BY ended_at DESC, id DESC",
        )?;
        let mut rows = stmt
            .query_map([activity], Self::map_activity_run)?
            .collect::<Result<Vec<_>, _>>()?;
        // Participantes de TODAS las runs de la actividad en UNA consulta y luego se reparten: con
        // cientos de runs, una consulta por run sería un N+1 y el histórico ya es grande.
        let mut byrun: std::collections::HashMap<i64, Vec<RunCharRow>> =
            std::collections::HashMap::new();
        {
            let mut s2 = conn.prepare(
                "SELECT ac.run_id, ac.character_id, ac.outcome, ac.ship_type_id, ac.lost_value
                 FROM activity_run_chars ac
                 JOIN activity_runs r ON r.id = ac.run_id
                 WHERE r.activity = ?1
                 ORDER BY ac.run_id, ac.character_id",
            )?;
            let it = s2.query_map([activity], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    RunCharRow {
                        character_id: r.get(1)?,
                        outcome: r.get(2)?,
                        ship_type_id: r.get(3)?,
                        lost_value: r.get(4)?,
                    },
                ))
            })?;
            for x in it {
                let (rid, c) = x?;
                byrun.entry(rid).or_default().push(c);
            }
        }
        for r in rows.iter_mut() {
            if let Some(v) = byrun.remove(&r.id) {
                r.chars = v;
            }
        }
        Ok(rows)
    }

    /// Edita una run finalizada (botín / pérdida de nave / nota). No toca fechas ni filamento.
    pub fn run_set(
        &self,
        id: i64,
        loot_isk: Option<f64>,
        loot_note: Option<&str>,
        ship_loss_isk: Option<f64>,
        note: Option<&str>,
        entry_cost: Option<f64>,
        // Fabricador: oleadas alcanzadas, editables después. `None` = no tocar.
        waves: Option<i64>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE activity_runs SET loot_isk = ?2, loot_note = ?3, ship_loss_isk = ?4, note = ?5,
                    entry_cost = ?6, waves = COALESCE(?7, waves)
             WHERE id = ?1",
            rusqlite::params![id, loot_isk, loot_note, ship_loss_isk, note, entry_cost, waves],
        )?;
        Ok(())
    }

    /// Borra una run (finalizada o la abierta si te equivocaste al iniciarla).
    pub fn run_delete(&self, id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM activity_runs WHERE id = ?1", [id])?;
        Ok(())
    }

    /// Mapea una fila de `activity_runs` a `ActivityRun` (SELECT de 21 columnas, mismo orden en todos).
    fn map_activity_run(r: &rusqlite::Row) -> rusqlite::Result<ActivityRun> {
        Ok(ActivityRun {
            id: r.get(0)?,
            activity: r.get(1)?,
            variant_id: r.get(2)?,
            variant_name: r.get(3)?,
            tier: r.get(4)?,
            weather: r.get(5)?,
            system_id: r.get(6)?,
            system_name: r.get(7)?,
            ship_type_id: r.get(8)?,
            started_at: r.get(9)?,
            ended_at: r.get(10)?,
            outcome: r.get(11)?,
            loot_isk: r.get(12)?,
            loot_note: r.get(13)?,
            ship_loss_isk: r.get(14)?,
            note: r.get(15)?,
            character_id: r.get(16)?,
            entry_cost: r.get(17)?,
            entry_units: r.get(18)?,
            waves: r.get(19)?,
            rampancy: r.get(20)?,
            // Los participantes NO vienen en este SELECT: los rellenan run_active/run_list, que
            // los piden aparte para no repetir la fila de la run por cada piloto.
            chars: Vec::new(),
        })
    }

    pub fn location_system_clear_negative(&self) -> usize {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM location_system WHERE system_id = 0", [])
            .unwrap_or(0)
    }

    // ---- name_cache: índice local de nombres de personaje (intel) ----

    /// Busca un nombre (en minúsculas) en el índice local. Devuelve (character_id, display_name,
    /// updated_at). character_id = Some(>0) resuelto · Some(-1) negativa · None visto sin resolver.
    pub fn name_cache_get(
        &self,
        name_lower: &str,
    ) -> Option<(Option<i64>, Option<String>, Option<String>)> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT character_id, display_name, updated_at FROM name_cache WHERE name_lower = ?1",
            rusqlite::params![name_lower],
            |r| {
                Ok((
                    r.get::<_, Option<i64>>(0)?,
                    r.get::<_, Option<String>>(1)?,
                    r.get::<_, Option<String>>(2)?,
                ))
            },
        )
        .ok()
    }

    /// ★★ LO QUE ESI YA DIJO QUE NO EXISTE. La lista con la que el troceador aprende solo.
    ///
    /// Medido en la BD real el 2026-09-07: seguían entrando como «pilotos» cosas como `WH`, `YPW`,
    /// `MC`, `NI` o `I` — abreviaturas y jerga que la gente escribe **en mayúsculas**, así que
    /// pasan `pareceNombre` con todo el derecho. Una lista de jerga a mano no las cubre nunca:
    /// `YPW` es la abreviatura de un sistema de SU región y mañana es otra.
    ///
    /// Pero Koru ya tenía la respuesta apuntada: `character_id = -1` significa que ESI contestó
    /// que ese nombre **no es de nadie**. Devolverla al troceador cierra el círculo — cada nombre
    /// falso se paga UNA vez y no vuelve.
    ///
    /// ⚠️ Por qué esto no puede silenciar a un hostil de verdad: el `-1` solo se escribe dentro de
    /// un `Ok(...)` de `resolve_entities`. Si la llamada a ESI falla, no se marca nada. Un
    /// problema de red no puede convertir a nadie en inexistente.
    ///
    /// ⚠️ Lo que sí queda pendiente: el `-1` hoy es para siempre. Si alguien CREA un personaje con
    /// un nombre que antes no existía, quedaría mudo. Es raro, pero `updated_at` está guardado y
    /// el día que moleste se caducan los negativos y se vuelve a preguntar.
    pub fn name_cache_inexistentes(&self) -> Vec<String> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) =
            conn.prepare("SELECT name_lower FROM name_cache WHERE character_id = -1")
        {
            if let Ok(rows) = st.query_map([], |r| r.get::<_, String>(0)) {
                out.extend(rows.flatten());
            }
        }
        out
    }

    /// ★★ EL ESPEJO DEL ANTERIOR: los nombres que ESI **sí** confirmó como personajes.
    ///
    /// # Por qué existe (2026-09-08)
    ///
    /// El troceador exige mayúscula inicial para aceptar un nombre (`pareceNombre`), y el comentario
    /// que lo justificaba afirmaba que **todo** nombre de EVE empieza por mayúscula. Es falso: ESI
    /// devolvió `dokin-chan`, `monv`, `foxesbreak`, `dontcry`, `wangxiaodan` con su forma canónica
    /// en minúscula. En 827.232 líneas suyas, **299 de 400 palabras descartadas eran personajes
    /// reales**: 27.698 apariciones tiradas, `stefanita` sola 5.358 veces.
    ///
    /// La mayúscula era un SUSTITUTO de «esto parece una persona», elegido cuando no había a quien
    /// preguntar. Ahora sí lo hay, y está aquí guardado: 13.306 nombres con veredicto.
    ///
    /// ⚠️ Esto **no basta por sí solo** y por eso el troceador lo combina con la posición en la
    /// línea. Existe un personaje llamado `Know`, otro llamado `AltS` y otro llamado `ESS` — con
    /// este listado a secas volverían los 4.218 avistamientos falsos de `ess`. Ver `classifyIntel`.
    pub fn name_cache_existentes(&self) -> Vec<String> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare("SELECT name_lower FROM name_cache WHERE character_id > 0")
        {
            if let Ok(rows) = st.query_map([], |r| r.get::<_, String>(0)) {
                out.extend(rows.flatten());
            }
        }
        out
    }

    /// ¿ESI ya dijo que este nombre no es de nadie? Consulta de una fila por la clave primaria,
    /// para el camino caliente de registrar avistamientos.
    pub fn name_cache_es_inexistente(&self, name_lower: &str) -> bool {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT 1 FROM name_cache WHERE name_lower = ?1 AND character_id = -1",
            rusqlite::params![name_lower],
            |_| Ok(()),
        )
        .is_ok()
    }

    /// Nombres de una lista de ids, **solo con lo que ya está en casa**.
    ///
    /// Es el camino inverso de `name_cache_get` y existe para la ficha del hostil: los acompañantes
    /// salen de los killmails como ids desnudos, y preguntar sus nombres a ESI cada vez que se abre
    /// una ficha es justo lo que prohíbe [[koru-esi-limites-peticiones]] — «solo lo nuevo, nunca
    /// repreguntar lo que ya sabemos». Y esa ficha se abre con un hostil a un salto.
    ///
    /// El que no esté, no sale con nombre: la pantalla enseña el id y el enlace a zKillboard, que
    /// funciona igual. **Preferible a inventarle un nombre o a gastar una petición en caliente.**
    pub fn name_cache_names(&self, ids: &[i64]) -> HashMap<i64, String> {
        let mut out: HashMap<i64, String> = HashMap::new();
        let vivos: Vec<i64> = ids.iter().copied().filter(|&v| v > 0).collect();
        if vivos.is_empty() {
            return out;
        }
        let conn = self.conn.lock().unwrap();
        // Los ids son i64 nuestros, nunca texto de fuera: interpolarlos no abre una inyección.
        let lista = vivos
            .iter()
            .map(|v| v.to_string())
            .collect::<Vec<_>>()
            .join(",");
        let sql = format!(
            "SELECT character_id, COALESCE(display_name, name_lower) FROM name_cache
              WHERE character_id IN ({lista})"
        );
        if let Ok(mut st) = conn.prepare(&sql) {
            if let Ok(rows) = st.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))
            {
                for (id, n) in rows.flatten() {
                    out.entry(id).or_insert(n);
                }
            }
        }
        out
    }

    /// Autocompletar de pilotos SOBRE LO QUE KORU YA CONOCE (2026-08-31).
    ///
    /// ★ Por qué hace falta: ESI **no busca por aproximación**, así que anclar un piloto obligaba a
    ///   escribir su nombre exacto y sin una letra de más. Pero `name_cache` acumula todos los
    ///   nombres que Koru ha resuelto alguna vez —tu intel, con quién has volado, tus
    ///   conversaciones—, y ahí sí se puede buscar por trozos.
    ///
    /// Solo personajes RESUELTOS (`character_id > 0`): las entradas negativas son nombres que ESI
    /// dijo que no existen, y ofrecerlos sería ofrecer a nadie. Primero los que empiezan por lo
    /// escrito, luego los que lo contienen, y a igualdad los más vistos — el que más te cruzas es
    /// el que más probablemente buscas.
    pub fn name_cache_search(&self, q: &str, limit: i64) -> AppResult<Vec<(i64, String)>> {
        let conn = self.conn.lock().unwrap();
        let ql = q.trim().to_lowercase();
        if ql.len() < 2 {
            return Ok(Vec::new());
        }
        let mut stmt = conn.prepare(
            "SELECT character_id, COALESCE(display_name, name_lower)
               FROM name_cache
              WHERE kind = 'character' AND character_id > 0 AND name_lower LIKE ?1
              ORDER BY CASE WHEN name_lower LIKE ?2 THEN 0 ELSE 1 END,
                       COALESCE(seen_count, 0) DESC,
                       name_lower
              LIMIT ?3",
        )?;
        let rows = stmt
            .query_map(
                rusqlite::params![format!("%{ql}%"), format!("{ql}%"), limit],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// ★ N4 FASE 2 — LAS TAREAS SE TACHAN SOLAS AL LLEGAR EL OBJETO (2026-08-31).
    ///
    /// El caso del comerciante: una nota con los siete objetos que necesita, y cada uno se tacha
    /// cuando aparece en su hangar. Cuelga de las MISMAS llegadas (`arrivals` del diff de assets)
    /// que ya alimentan el aviso de la nota entera — cero peticiones nuevas.
    ///
    /// **DÓNDE cuenta como «su hangar»:** si la nota está clavada en una ubicación, tiene que ser
    /// ESA; si no está clavada en ninguna, vale cualquiera. Un proyecto sin sitio es un proyecto y
    /// punto, y obligarle a elegir hangar sería inventarle un requisito.
    ///
    /// **★ LA AMBIGÜEDAD, que es la razón de que esto no sea un simple UPDATE:** si DOS tareas
    /// esperan el mismo objeto, Koru no puede saber a cuál apuntárselo. Entonces **no tacha
    /// ninguna** y lo dice — «ha llegado esto, hay N esperándolo». Tachar la primera sería elegir
    /// por él y quedaría escrito como un hecho.
    ///
    /// ⚠️ **No mira CANTIDADES**: si esperas cinco y llega uno, la tarea se tacha. Se dice en el
    /// aviso (que lleva cuántos llegaron) en vez de fingir una precisión que el modelo no tiene.
    pub fn note_steps_fire_on_asset(
        &self,
        character_id: i64,
        location_id: i64,
        type_id: i64,
    ) -> AppResult<Vec<StepFired>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT s.id, s.body, n.id, n.body, s.qty
               FROM note_step s JOIN note n ON n.id = s.note_id
              WHERE s.done_at IS NULL
                -- ⚠️ EL FILTRO POR KIND ES NUEVO (2026-09-02) Y HACE FALTA: desde la fase 3 hay
                -- tareas cuyo `trigger_id` es un PERSONAJE, no un tipo. Sin esto compartirían
                -- espacio de identificadores y una llegada podría tachar una tarea de piloto.
                -- El `= ''` conserva las tareas creadas ANTES de que existiera el kind: quitarlo
                -- las dejaría mudas para siempre, sin error y sin síntoma.
                AND (s.trigger_kind = 'asset' OR s.trigger_kind = '')
                AND s.trigger_id = ?1
                AND n.done_at IS NULL
                AND (n.subject_id = 0 OR n.subject_id = ?2)
                AND (
                      NOT EXISTS (SELECT 1 FROM note_anchor a
                                   WHERE a.note_id = n.id AND a.kind = 'location')
                   OR EXISTS (SELECT 1 FROM note_anchor a
                               WHERE a.note_id = n.id AND a.kind = 'location' AND a.id = ?3)
                )",
        )?;
        let cands: Vec<(i64, String, i64, String, i64)> = stmt
            .query_map(rusqlite::params![type_id, character_id, location_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;

        if cands.is_empty() {
            return Ok(Vec::new());
        }
        if cands.len() > 1 {
            // Ambiguo: no se toca nada y se avisa para que elija él.
            return Ok(vec![StepFired {
                step_id: 0,
                step_body: String::new(),
                note_id: cands[0].2,
                note_body: cands[0].3.clone(),
                type_id,
                candidatos: cands.len() as i64,
                qty: 0,
                tiene: 0,
                completa: false,
            }]);
        }
        let (sid, sbody, nid, nbody, qty) = cands.into_iter().next().unwrap();

        // Cuántas hay AHORA mismo en ese sitio. Se cuenta el hangar y no la llegada a propósito:
        // «necesito cinco» se cumple igual si vienen de un viaje o de tres, y sigue cumpliéndose
        // después de cerrar Koru. `asset_stack` es el espejo de la última foto de ESI, y para
        // cuando esto corre ya está reemplazado con la foto nueva.
        let tiene: i64 = conn
            .query_row(
                "SELECT COALESCE(SUM(quantity), 0) FROM asset_stack
                  WHERE character_id = ?1 AND location_id = ?2 AND type_id = ?3",
                rusqlite::params![character_id, location_id, type_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        let completa = qty <= 0 || tiene >= qty;

        if completa {
            conn.execute(
                "UPDATE note_step SET done_at = ?2, done_by = 'llegada' WHERE id = ?1",
                rusqlite::params![sid, chrono::Utc::now().to_rfc3339()],
            )?;
        }
        Ok(vec![StepFired {
            step_id: sid,
            step_body: sbody,
            note_id: nid,
            note_body: nbody,
            type_id,
            candidatos: 1,
            qty,
            tiene,
            completa,
        }])
    }

    /// ★★ N4 FASE 3 — LA TAREA QUE CIERRA UN CONTRATO DE ESE PILOTO.
    ///
    /// El caso que la pide es suyo: *«el carbono se lo dejé a Reclutador y espero que me lo
    /// devuelva»*. Con una tarea por piloto, la que se tacha es la de QUIEN te lo devolvió — que es
    /// justo lo que la devolución por trade no permite saber ([[koru-motor-humano]]).
    ///
    /// ⚠️ ALCANCE, y va escrito también en la interfaz: Koru sabe que **ese piloto te ha completado
    /// un contrato**, NO lo que venía dentro — los objetos de un contrato viven en otro endpoint de
    /// ESI que no pedimos. Así que esto no afirma «te devolvió el láser»: afirma lo que vio.
    /// El día que se ingieran los objetos, esta misma tarea gana precisión sin cambiar de forma.
    ///
    /// Misma regla de ambigüedad que la fase 2: si hay DOS tareas esperando a ese mismo piloto, no
    /// se toca ninguna y se avisa — Koru no puede saber a cuál apuntarlo.
    pub fn note_steps_fire_on_contract(
        &self,
        character_id: i64,
        issuer_id: i64,
    ) -> AppResult<Vec<StepFired>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT s.id, s.body, n.id, n.body
               FROM note_step s JOIN note n ON n.id = s.note_id
              WHERE s.done_at IS NULL
                AND s.trigger_kind = 'contract'
                AND s.trigger_id = ?1
                AND n.done_at IS NULL
                AND (n.subject_id = 0 OR n.subject_id = ?2)",
        )?;
        let cands: Vec<(i64, String, i64, String)> = stmt
            .query_map(rusqlite::params![issuer_id, character_id], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        if cands.is_empty() {
            return Ok(Vec::new());
        }
        if cands.len() > 1 {
            return Ok(vec![StepFired {
                step_id: 0,
                step_body: String::new(),
                note_id: cands[0].2,
                note_body: cands[0].3.clone(),
                type_id: 0,
                candidatos: cands.len() as i64,
                qty: 0,
                tiene: 0,
                completa: false,
            }]);
        }
        let (sid, sbody, nid, nbody) = cands.into_iter().next().unwrap();
        // `done_by = 'contrato'` y no 'llegada': dentro de un mes, saber que aquello lo cerró un
        // contrato de esa persona —y no un objeto anónimo apareciendo en el hangar— es la
        // diferencia entre un dato y una suposición.
        conn.execute(
            "UPDATE note_step SET done_at = ?2, done_by = 'contrato' WHERE id = ?1",
            rusqlite::params![sid, chrono::Utc::now().to_rfc3339()],
        )?;
        Ok(vec![StepFired {
            step_id: sid,
            step_body: sbody,
            note_id: nid,
            note_body: nbody,
            type_id: 0,
            candidatos: 1,
            qty: 0,
            tiene: 0,
            completa: true,
        }])
    }

    /// Contratos que ACABAN de completarse y te los hizo otra persona. Devuelve (emisor, fecha).
    ///
    /// ★ LA SIEMBRA SILENCIOSA, que es la lección del observador de estudios y de la Bitácora: la
    /// primera vez NO se dispara nada. `/contracts/` trae ~30 días de historia, así que sin esto la
    /// primera sincronización tras crear una tarea tacharía de golpe todo lo que pasó ANTES de que
    /// la tarea existiera — una ráfaga de tachados falsos, sin error y sin síntoma.
    pub fn contratos_recien_completados(&self, character_id: i64) -> Vec<(i64, String)> {
        let conn = self.conn.lock().unwrap();
        let clave = format!("contratos_vistos_{character_id}");
        let desde: Option<String> = conn
            .query_row(
                "SELECT value FROM meta WHERE key = ?1",
                [&clave],
                |r| r.get(0),
            )
            .ok();
        // El techo se recalcula SIEMPRE, haya o no tareas esperando: si solo se moviera al
        // disparar, un contrato viejo volvería a contar como nuevo la próxima vez.
        let techo: Option<String> = conn
            .query_row(
                "SELECT MAX(date_completed) FROM contract
                  WHERE character_id = ?1 AND date_completed IS NOT NULL",
                [character_id],
                |r| r.get(0),
            )
            .ok()
            .flatten();
        let salida = match (&desde, &techo) {
            // Primera vez: se siembra y se calla.
            (None, _) => Vec::new(),
            (Some(d), _) => {
                let mut out = Vec::new();
                if let Ok(mut st) = conn.prepare(
                    "SELECT issuer_id, date_completed FROM contract
                      WHERE character_id = ?1
                        AND date_completed IS NOT NULL AND date_completed > ?2
                        AND status IN ('finished', 'finished_issuer', 'finished_contractor')
                        AND issuer_id IS NOT NULL AND issuer_id <> ?1
                      ORDER BY date_completed ASC",
                ) {
                    if let Ok(rows) = st.query_map(rusqlite::params![character_id, d], |r| {
                        Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?))
                    }) {
                        out = rows.flatten().collect();
                    }
                }
                out
            }
        };
        if let Some(t) = techo {
            let _ = conn.execute(
                "INSERT INTO meta (key, value) VALUES (?1, ?2)
                 ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                rusqlite::params![clave, t],
            );
        } else if desde.is_none() {
            // Sin contratos todavía: se siembra igual para que el primero que llegue SÍ dispare.
            let _ = conn.execute(
                "INSERT INTO meta (key, value) VALUES (?1, '')
                 ON CONFLICT(key) DO NOTHING",
                [&clave],
            );
        }
        salida
    }

    /// Guarda un personaje resuelto (positivo) en el índice.
    pub fn name_cache_put(&self, name_lower: &str, character_id: i64, display_name: &str) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO name_cache (name_lower, character_id, display_name, kind, first_seen, last_seen, updated_at)
             VALUES (?1, ?2, ?3, 'character', ?4, ?4, ?4)
             ON CONFLICT(name_lower) DO UPDATE SET character_id = excluded.character_id,
               display_name = excluded.display_name, kind = 'character', updated_at = excluded.updated_at",
            rusqlite::params![name_lower, character_id, display_name, now],
        );
    }

    /// Marca un nombre como NO-personaje (caché negativa) para no volver a preguntarlo a ESI.
    pub fn name_cache_put_negative(&self, name_lower: &str) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO name_cache (name_lower, character_id, kind, first_seen, last_seen, updated_at)
             VALUES (?1, -1, 'none', ?2, ?2, ?2)
             ON CONFLICT(name_lower) DO UPDATE SET character_id = -1, kind = 'none', updated_at = excluded.updated_at",
            rusqlite::params![name_lower, now],
        );
    }

    /// Siembra el índice con pares (character_id, nombre) ya conocidos (Rivales/killmails).
    /// No pisa entradas ya resueltas/negativas con peor info; simplemente fija el id.
    pub fn name_cache_seed(&self, pairs: &[(i64, String)]) {
        let mut conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = match conn.transaction() {
            Ok(t) => t,
            Err(_) => return,
        };
        for (id, name) in pairs {
            if *id <= 0 || name.trim().is_empty() {
                continue;
            }
            let nl = name.trim().to_lowercase();
            let _ = tx.execute(
                "INSERT INTO name_cache (name_lower, character_id, display_name, kind, first_seen, last_seen, updated_at)
                 VALUES (?1, ?2, ?3, 'character', ?4, ?4, ?4)
                 ON CONFLICT(name_lower) DO UPDATE SET character_id = excluded.character_id,
                   display_name = COALESCE(name_cache.display_name, excluded.display_name), kind = 'character'",
                rusqlite::params![nl, id, name.trim(), now],
            );
        }
        let _ = tx.commit();
    }

    /// Registra un avistamiento de un piloto en intel: +1 a seen_count, refresca last_seen y el
    /// último sistema visto. NO toca character_id (lo resuelve aparte el auto-resolver al umbral).
    /// Para nombres nuevos crea la fila con seen_count=1 y character_id NULL (sin resolver).
    pub fn name_cache_record_sighting(
        &self,
        name_lower: &str,
        display_name: &str,
        system_id: Option<i64>,
    ) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO name_cache (name_lower, display_name, kind, seen_count, first_seen, last_seen, last_system_id, updated_at)
             VALUES (?1, ?2, 'pilot', 1, ?3, ?3, ?4, ?3)
             ON CONFLICT(name_lower) DO UPDATE SET
               seen_count = name_cache.seen_count + 1,
               last_seen  = excluded.last_seen,
               display_name = COALESCE(name_cache.display_name, excluded.display_name),
               last_system_id = COALESCE(excluded.last_system_id, name_cache.last_system_id),
               updated_at = excluded.updated_at",
            rusqlite::params![name_lower, display_name, now, system_id],
        );
    }

    /// Nombres vistos ≥ `threshold` veces pero aún SIN resolver (character_id NULL) → candidatos a
    /// resolver 1 vez por ESI (habituales que no estaban en Rivales/killmails). `limit` acota el lote.
    pub fn name_cache_due_for_resolve(&self, threshold: i64, limit: i64) -> Vec<String> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT COALESCE(display_name, name_lower) FROM name_cache
             WHERE character_id IS NULL AND seen_count >= ?1
             ORDER BY seen_count DESC LIMIT ?2",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![threshold, limit], |r| r.get::<_, String>(0)) {
                for n in rows.flatten() {
                    out.push(n);
                }
            }
        }
        out
    }

    /// Ranking de "hostiles habituales", con las DOS cuentas.
    ///
    /// ★★ CUÁL MANDA, decidido el 2026-09-19 después de dejarlo pendiente desde el 07-09.
    ///
    /// Había dos números en la misma pantalla —la lista decía «×186» y el KPI de la ficha «156»— y
    /// los dos se leían como «cuántas veces le he visto». En septiembre se etiquetaron, que era lo
    /// urgente; lo que faltaba era decidir **cuál es LA cifra**. Manda `intel_sightings`:
    ///
    /// · **Está deduplicada por construcción.** Su clave primaria es (nombre, sistema, hora), así
    ///   que la misma línea contada dos veces no suma dos. `seen_count` es un `+1` suelto sin
    ///   ninguna clave detrás.
    /// · **Tiene sitio y hora**, así que es la única que se puede FILTRAR (por sistema, por fecha)
    ///   y DIBUJAR. Una cifra que no se puede desglosar no se puede contrastar.
    /// · **Y es la única que puede sostener un filtro.** Enseñar menciones arriba y luego filtrar
    ///   por sistema abajo daría dos números de dos fuentes sin que nadie pueda ver por qué.
    ///
    /// ⚠️ `seen_count` NO se quita, y no es redundante: es el **disparador interno** que decide a
    /// qué nombre le preguntamos a ESI (`name_cache_pendientes`). Ahí su inflación no molesta —
    /// solo adelanta una pregunta que se iba a hacer igual. Pero **deja de ser una cifra de
    /// usuario**: viaja para poder explicar la diferencia, no para presidir la lista.
    ///
    /// 🚨 PENDIENTE SEPARADO, y es más gordo que esto: **la ventana de un segundo del multibox
    /// (`creaDedupIntel`) solo se aplica en la RECONSTRUCCIÓN, no en vivo.** El camino en vivo
    /// (`useIntel`) deduplica por `ts` exacto, y dos clientes pueden fechar la misma línea con un
    /// segundo de diferencia. O sea que los mismos datos dan cifras distintas según si has
    /// reconstruido, y eso afecta a los DOS contadores. No se toca aquí porque cambia lo que se
    /// guarda; hay que decidirlo aparte.
    ///
    /// El filtro sigue siendo por `seen_count` a propósito: es el índice barato, y como toda
    /// mención con sitio suma también mención, `seen_count >= n` nunca deja fuera a nadie que
    /// tenga n avistamientos.
    pub fn name_cache_habitual(&self, min_count: i64, limit: i64) -> Vec<HabitualHostile> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT n.name_lower, n.character_id, COALESCE(n.display_name, n.name_lower),
                    n.seen_count,
                    (SELECT COUNT(*) FROM intel_sightings s WHERE s.name_lower = n.name_lower),
                    n.last_seen, n.last_system_id
             FROM name_cache n
             WHERE n.seen_count >= ?1 AND (n.character_id IS NULL OR n.character_id > 0)
             ORDER BY n.seen_count DESC, n.last_seen DESC LIMIT ?2",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![min_count, limit], |r| {
                Ok(HabitualHostile {
                    name_lower: r.get(0)?,
                    character_id: r.get(1)?,
                    name: r.get(2)?,
                    seen_count: r.get(3)?,
                    sightings: r.get(4)?,
                    last_seen: r.get(5)?,
                    last_system_id: r.get(6)?,
                })
            }) {
                for h in rows.flatten() {
                    out.push(h);
                }
            }
        }
        out
    }

    // ---- location_track: recorrido propio (ver el porqué del esquema en `open`) ----

    /// Último sistema conocido de un personaje: `(system_id, seen_ms)`.
    pub fn track_last(&self, character_id: i64) -> Option<(i64, i64)> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT system_id, seen_ms FROM location_track WHERE character_id = ?1
             ORDER BY entered_ms DESC LIMIT 1",
            rusqlite::params![character_id],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)),
        )
        .ok()
    }

    /// Anota un sondeo. Devuelve `true` si abrió VISITA NUEVA (o sea: se movió, o volvimos a verle
    /// después de un rato ciego), `false` si solo extendió la visita en curso.
    ///
    /// `corte_ms` es cuánto silencio convierte «sigue ahí» en «no sé qué pasó en medio». Volver al
    /// mismo sistema tras un hueco largo abre fila nueva a propósito: es OTRA visita, y fundirla
    /// con la anterior inventaría horas de permanencia que nadie observó.
    pub fn track_note(
        &self,
        character_id: i64,
        system_id: i64,
        ship_type_id: Option<i64>,
        now_ms: i64,
        corte_ms: i64,
    ) -> bool {
        let conn = self.conn.lock().unwrap();
        let ultima: Option<(i64, i64, i64)> = conn
            .query_row(
                "SELECT id, system_id, seen_ms FROM location_track WHERE character_id = ?1
                 ORDER BY entered_ms DESC LIMIT 1",
                rusqlite::params![character_id],
                |r| {
                    Ok((
                        r.get::<_, i64>(0)?,
                        r.get::<_, i64>(1)?,
                        r.get::<_, i64>(2)?,
                    ))
                },
            )
            .ok();
        if let Some((id, sys, seen)) = ultima {
            if sys == system_id && now_ms - seen <= corte_ms {
                let _ = conn.execute(
                    "UPDATE location_track SET seen_ms = ?1, ship_type_id = ?2 WHERE id = ?3",
                    rusqlite::params![now_ms, ship_type_id, id],
                );
                return false;
            }
        }
        let _ = conn.execute(
            "INSERT INTO location_track (character_id, system_id, ship_type_id, entered_ms, seen_ms)
             VALUES (?1, ?2, ?3, ?4, ?4)",
            rusqlite::params![character_id, system_id, ship_type_id, now_ms],
        );
        true
    }

    /// Recorrido de un personaje entre dos instantes, en orden cronológico.
    /// Devuelve `(system_id, ship_type_id, entered_ms, seen_ms)` — el hueco ciego lo calcula quien
    /// pinta, comparando el `seen_ms` de una fila con el `entered_ms` de la siguiente.
    pub fn track_range(
        &self,
        character_id: Option<i64>,
        desde_ms: i64,
        hasta_ms: i64,
    ) -> Vec<(i64, i64, Option<i64>, i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let (filtro, cid) = match character_id {
            Some(id) => ("AND character_id = ?3", id),
            None => ("", 0),
        };
        let sql = format!(
            "SELECT character_id, system_id, ship_type_id, entered_ms, seen_ms FROM location_track
             WHERE seen_ms >= ?1 AND entered_ms <= ?2 {filtro}
             ORDER BY entered_ms ASC"
        );
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(&sql) {
            // Tipo de retorno ANOTADO a propósito: definido fuera de la llamada, `query_map` no le
            // da contexto al `?` y la inferencia del error de rusqlite no sale sola.
            let mapear = |r: &rusqlite::Row| -> rusqlite::Result<(i64, i64, Option<i64>, i64, i64)> {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, Option<i64>>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            };
            let filas = if character_id.is_some() {
                st.query_map(rusqlite::params![desde_ms, hasta_ms, cid], mapear)
            } else {
                st.query_map(rusqlite::params![desde_ms, hasta_ms], mapear)
            };
            if let Ok(filas) = filas {
                for x in filas.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// Avistamientos de intel en una ventana de tiempo, de CUALQUIER piloto.
    /// Devuelve `(name_lower, system_id, ts_ms)`. Lo usa el cruce «¿qué se cantó mientras yo pasaba
    /// por aquí?» — ver `get_trips`.
    pub fn sightings_range(&self, desde_ms: i64, hasta_ms: i64) -> Vec<(String, i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT name_lower, system_id, ts_ms FROM intel_sightings
             WHERE ts_ms >= ?1 AND ts_ms <= ?2 ORDER BY ts_ms ASC",
        ) {
            if let Ok(filas) = st.query_map(rusqlite::params![desde_ms, hasta_ms], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?))
            }) {
                for x in filas.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// Killmails de una ventana de tiempo. Devuelve `(system_id, killed_at, isk, is_loss)`.
    ///
    /// ⚠️ `killed_at` es TEXTO RFC3339 y la ventana viene en MILISEGUNDOS. Comparar lo uno con lo
    /// otro es el error que ya nos costó una vez un disparador mudo para siempre (una nota que
    /// comparaba «9001» con «50000» como cadenas). Aquí se acota SOLO por la parte de fecha
    /// `YYYY-MM-DD`, que sí ordena bien como texto, y el recorte fino al milisegundo lo hace quien
    /// llama, ya parseado. Un día de más a cada lado no molesta a nadie.
    pub fn killmails_range_days(
        &self,
        character_id: Option<i64>,
        dia_desde: &str,
        dia_hasta: &str,
    ) -> Vec<(i64, String, f64, bool)> {
        let conn = self.conn.lock().unwrap();
        let (filtro, cid) = match character_id {
            Some(id) => ("AND character_id = ?3", id),
            None => ("", 0),
        };
        let sql = format!(
            "SELECT system_id, killed_at, isk_value, is_loss FROM killmails
             WHERE killed_at IS NOT NULL AND system_id IS NOT NULL
               AND substr(killed_at,1,10) >= ?1 AND substr(killed_at,1,10) <= ?2 {filtro}
             ORDER BY killed_at ASC"
        );
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(&sql) {
            let mapear = |r: &rusqlite::Row| -> rusqlite::Result<(i64, String, f64, bool)> {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, Option<f64>>(2)?.unwrap_or(0.0),
                    r.get::<_, i64>(3)? == 1,
                ))
            };
            let filas = if character_id.is_some() {
                st.query_map(rusqlite::params![dia_desde, dia_hasta, cid], mapear)
            } else {
                st.query_map(rusqlite::params![dia_desde, dia_hasta], mapear)
            };
            if let Ok(filas) = filas {
                for x in filas.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// Guarda un avistamiento persistente (modo cazador). Dedup por (nombre, sistema, ts).
    /// `ship_type_id` = nave que volaba (solo se atribuye en líneas de UN piloto; NULL si ambiguo).
    pub fn insert_sighting(
        &self,
        name_lower: &str,
        character_id: Option<i64>,
        system_id: i64,
        ts_ms: i64,
        ship_type_id: Option<i64>,
    ) {
        let conn = self.conn.lock().unwrap();
        let _ = conn.execute(
            "INSERT OR IGNORE INTO intel_sightings (name_lower, character_id, system_id, ts_ms, ship_type_id)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![name_lower, character_id, system_id, ts_ms, ship_type_id],
        );
    }

    /// ★★ LA LÍNEA DE INTEL, CRUDA. Guarda un lote y devuelve cuántas eran NUEVAS de verdad.
    ///
    /// Idea de RoGiz7: hasta ahora Koru guardaba la conclusión (`intel_sightings`) y tiraba el
    /// hecho. Ver el comentario largo en `schema.sql`, que es donde está el porqué.
    ///
    /// `INSERT OR IGNORE` no es descuido: en multibox la MISMA línea llega una vez por cada
    /// personaje tuyo que escuche el canal, y la clave primaria la deduplica sola. Como `execute`
    /// devuelve las filas realmente cambiadas, el contador dice líneas nuevas, no intentos.
    ///
    /// ⚠️ TODO EN UNA TRANSACCIÓN, y el lote lo acota quien llama. Koru comparte UNA conexión con
    /// un mutex, así que mientras esto escribe, el hilo que vigila el intel ESPERA. Medido con
    /// 250.000 líneas: de una tacada bloquea 352 ms —y eso sí retrasaría un aviso—; en lotes de
    /// 20.000, ningún bloqueo pasa de 42 ms y el tiempo total es el mismo. Por eso la importación
    /// del histórico va troceada: no es una optimización, es la condición para no volverse lenta
    /// justo cuando alguien está cantando un hostil.
    pub fn intel_lines_insert(&self, filas: &[(String, i64, String, String)]) -> AppResult<usize> {
        if filas.is_empty() {
            return Ok(0);
        }
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        let mut nuevas = 0usize;
        {
            let mut stmt = tx.prepare(
                "INSERT OR IGNORE INTO intel_line (canal, ts_ms, autor, texto)
                 VALUES (?1, ?2, ?3, ?4)",
            )?;
            for (canal, ts_ms, autor, texto) in filas {
                nuevas += stmt.execute(rusqlite::params![canal, ts_ms, autor, texto])?;
            }
        }
        tx.commit()?;
        Ok(nuevas)
    }

    /// Cuántas líneas hay y qué periodo cubren. Es lo que la pantalla necesita para poder decir
    /// «tengo tu intel desde marzo», que es distinto de «tengo 246.188 líneas»: lo primero se
    /// entiende y lo segundo no.
    pub fn intel_lines_stats(&self) -> (i64, Option<i64>, Option<i64>) {
        let conn = self.conn.lock().unwrap();
        let n: i64 = conn
            .query_row("SELECT COUNT(*) FROM intel_line", [], |r| r.get(0))
            .unwrap_or(0);
        let (min, max) = conn
            .query_row("SELECT MIN(ts_ms), MAX(ts_ms) FROM intel_line", [], |r| {
                Ok((r.get::<_, Option<i64>>(0)?, r.get::<_, Option<i64>>(1)?))
            })
            .unwrap_or((None, None));
        (n, min, max)
    }

    /// Las líneas guardadas a partir de `desde_ms`, en orden cronológico. `canal` vacío = todos.
    ///
    /// Con `limite` a 0 no hay tope: es el camino de la RECONSTRUCCIÓN, que necesita leerlas todas.
    ///
    /// Medido sobre 250.000 filas: **con canal, 0,5 ms** — va por la clave primaria, porque `canal`
    /// es su primer campo (`SEARCH ... USING PRIMARY KEY (canal=? AND ts_ms>?)`). **Sin canal, 317
    /// ms**, porque entonces hay que recorrerlo todo y ordenar. Esa asimetría está bien donde está:
    /// sin canal solo lo llama la reconstrucción, que lee las 250.000 de una vez y no le importa.
    /// Si algún día hiciera falta «las últimas N de TODOS los canales», eso pediría otro índice —
    /// hoy no existe ese caso y no se paga por adelantado.
    pub fn intel_lines_leer(
        &self,
        canal: &str,
        desde_ms: i64,
        limite: i64,
    ) -> Vec<(String, i64, String, String)> {
        let conn = self.conn.lock().unwrap();
        let sql = if canal.is_empty() {
            "SELECT canal, ts_ms, autor, texto FROM intel_line WHERE ts_ms >= ?2
             ORDER BY ts_ms LIMIT CASE WHEN ?3 > 0 THEN ?3 ELSE -1 END"
        } else {
            "SELECT canal, ts_ms, autor, texto FROM intel_line WHERE canal = ?1 AND ts_ms >= ?2
             ORDER BY ts_ms LIMIT CASE WHEN ?3 > 0 THEN ?3 ELSE -1 END"
        };
        let mut stmt = match conn.prepare(sql) {
            Ok(s) => s,
            Err(_) => return Vec::new(),
        };
        let filas = stmt.query_map(rusqlite::params![canal, desde_ms, limite], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))
        });
        match filas {
            Ok(it) => it.filter_map(|x| x.ok()).collect(),
            Err(_) => Vec::new(),
        }
    }

    /// Caducidad: tira las líneas anteriores a `antes_de_ms` y devuelve cuántas cayeron.
    ///
    /// La línea cruda vale para poder REHACER las conclusiones cuando se arregla el troceador. Una
    /// de hace cuatro años ya no va a cambiar nada, así que esto es lo que acota la tabla por
    /// arriba para siempre. Devuelve el número por una razón: un borrado silencioso no se audita.
    pub fn intel_lines_purgar(&self, antes_de_ms: i64) -> usize {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM intel_line WHERE ts_ms < ?1",
            rusqlite::params![antes_de_ms],
        )
        .unwrap_or(0)
    }

    /// ★★ EL MARCADOR DE LA RECONSTRUCCIÓN, para poder REANUDARLA. Idea de RoGiz7.
    ///
    /// Rehacer los avistamientos son veinte minutos, y hasta ahora un cierre de Koru o un cuelgue
    /// los tiraba enteros. Su pregunta: *«¿podríamos idear marcajes para seguir donde se cortó?»*.
    /// Y no es cosa de una vez: esto va a correr cada vez que mejoremos el troceador.
    ///
    /// Se guarda un JSON en `meta` con la fase, el cursor y **la versión de Koru que empezó**. Esto
    /// último es lo que impide el desastre silencioso: si entre el corte y la reanudación cambió el
    /// troceador, media tabla estaría hecha con un lector y media con otro, y nada lo diría — que
    /// es exactamente el problema contra el que él inventó el sello de la base de datos. Quien
    /// reanuda compara la versión; si no coincide, se empieza limpio.
    ///
    /// `None` = no hay ninguna pasada a medias.
    pub fn intel_recon_estado(&self) -> Option<String> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT value FROM meta WHERE key = 'intel_recon'",
            [],
            |r| r.get::<_, String>(0),
        )
        .ok()
    }

    /// Guarda el marcador. `None` lo borra — que es lo que hace la pasada al terminar bien.
    pub fn intel_recon_marcar(&self, estado: Option<&str>) {
        let conn = self.conn.lock().unwrap();
        match estado {
            Some(v) => {
                let _ = conn.execute(
                    "INSERT INTO meta (key, value) VALUES ('intel_recon', ?1)
                     ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                    [v],
                );
            }
            None => {
                let _ = conn.execute("DELETE FROM meta WHERE key = 'intel_recon'", []);
            }
        }
    }

    /// ★★ VACÍA LOS AVISTAMIENTOS PARA REHACERLOS. Devuelve `(avistamientos, nombres)`.
    ///
    /// `intel_sightings` es DERIVADO: sale de trocear las líneas. Pero solo se escribía con
    /// `INSERT OR IGNORE` y no tenía un solo `DELETE`, así que cada equivocación del troceador se
    /// quedaba dentro para siempre — «Lucy Lee» sin el 1, el piloto «Navy» del Brutix, el «Dee» que
    /// salió de partir un nombre por Yona, el «G-Q» que era una puerta. Ahora que la línea cruda
    /// vive en `intel_line`, esto se puede tirar y rehacer.
    ///
    /// ⚠️ DE `name_cache` SOLO SE PONEN A CERO LOS CONTADORES. Esa tabla mezcla tres cosas y solo
    /// una está sucia:
    ///   · `seen_count` / `last_system_id` — cuentas del troceador viejo: se resetean.
    ///   · `character_id > 0` — lo que ESI resolvió: **se queda**.
    ///   · `character_id = -1` — los «este nombre no es de nadie»: **se quedan**, y son los que
    ///     hacen que el troceador se afine solo. Tirarlos sería repreguntar lo que ya sabemos.
    ///
    /// No se borra ninguna fila: un nombre basura con el contador a cero desaparece de la lista de
    /// habituales (que pide 3 menciones) sin perder por el camino nada que costara una petición.
    /// `first_seen` se conserva a propósito: es cuándo se vio por primera vez, y eso no cambia
    /// porque hayamos mejorado el lector.
    pub fn intel_sightings_purgar(&self) -> (usize, usize) {
        let conn = self.conn.lock().unwrap();
        let a = conn.execute("DELETE FROM intel_sightings", []).unwrap_or(0);
        let b = conn
            .execute(
                "UPDATE name_cache SET seen_count = 0, last_system_id = NULL WHERE seen_count > 0",
                [],
            )
            .unwrap_or(0);
        (a, b)
    }

    /// Rastro de un piloto: los `limit` avistamientos más recientes, en orden CRONOLÓGICO ascendente
    /// (system_id, ts_ms). Para pintar la polilínea histórica del objetivo en el mapa.
    pub fn pilot_track(&self, name_lower: &str, limit: i64) -> Vec<(i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out: Vec<(i64, i64)> = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT system_id, ts_ms FROM intel_sightings WHERE name_lower = ?1
             ORDER BY ts_ms DESC LIMIT ?2",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![name_lower, limit], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
            }) {
                for x in rows.flatten() {
                    out.push(x);
                }
            }
        }
        out.reverse(); // de DESC (recientes primero) a cronológico ascendente
        out
    }

    /// `character_id` de un hostil YA conocido, para poder pintar su retrato en el aviso flotante.
    ///
    /// Solo mira lo que ya está en la tabla: **no llama a ESI**. Va en el camino de la alerta de
    /// intel, que es lo que más prisa corre de toda la app; meter ahí una petición de red por un
    /// retrato sería cambiar velocidad por adorno. Si no lo conocemos, el aviso sale sin cara.
    pub fn intel_char_id(&self, name_lower: &str) -> AppResult<Option<i64>> {
        let conn = self.conn.lock().unwrap();
        Ok(conn
            .query_row(
                "SELECT MAX(character_id) FROM intel_sightings WHERE name_lower = ?1",
                rusqlite::params![name_lower],
                |r| r.get::<_, Option<i64>>(0),
            )
            .unwrap_or(None))
    }

    /// Lee el sello SIN escribirlo. Se llama ANTES de sellar, o se leería lo que acaba de poner
    /// este mismo arranque y la comparación no diría nada.
    pub fn sello(&self) -> Sello {
        let esquema = self.meta_get("esquema").and_then(|v| v.parse::<i64>().ok());
        Sello {
            escrito_por: self.meta_get("escrito_por"),
            esquema,
            mas_nueva_que_yo: esquema.is_some_and(|e| e > ESQUEMA),
        }
    }

    /// Deja constancia de quién la abrió. Se llama en cada arranque, DESPUÉS de leer el sello.
    ///
    /// ⚠️ **`esquema` NUNCA baja.** Si una versión más nueva grabó un 2 y hoy abre esta, que
    /// entiende 1, sobrescribirlo con 1 borraría la única señal de que hay una rotura declarada —
    /// y el aviso desaparecería justo en el caso en que hace falta. Solo sube.
    ///
    /// `escrito_por` sí se sobrescribe siempre: es un hecho sobre el último que la tocó, y de paso
    /// contesta en soporte la pregunta que hoy no tiene respuesta —«¿con qué versión se hizo esta
    /// copia?»—, porque el `VACUUM INTO` de la copia de seguridad se lleva la tabla `meta` dentro.
    pub fn sellar(&self, version: &str) {
        let _ = self.meta_set("escrito_por", version);
        let actual = self.meta_get("esquema").and_then(|v| v.parse::<i64>().ok()).unwrap_or(0);
        if ESQUEMA > actual {
            let _ = self.meta_set("esquema", &ESQUEMA.to_string());
        }
    }

    // ---- ESCALACIONES ------------------------------------------------------------------------
    //
    // Todo esto es dato DECLARADO por el usuario: ESI no expone las escalaciones (confirmado el
    // 2026-09-02) y los bookmarks se retiraron de ESI en febrero de 2025. **Cero peticiones.**

    /// Las columnas, en un sitio, para que las tres consultas no puedan divergir.
    const ESC_COLS: &'static str = "id, character_id, titulo, ded, faccion_id, system_id, \
        system_name, cadena_id, parte, modo, estado, abierta_at, caduca_at, cerrada_at, run_id, \
        nota, comprador, precio, lista_acceso, cobrada_at, entregada_at, acceso_retirado_at, \
        CAST((julianday(caduca_at) - julianday('now')) * 1440 AS INTEGER) AS quedan_min";

    fn esc_de_fila(r: &rusqlite::Row<'_>) -> rusqlite::Result<Escalacion> {
        Ok(Escalacion {
            id: r.get(0)?,
            character_id: r.get(1)?,
            titulo: r.get(2)?,
            ded: r.get(3)?,
            faccion_id: r.get(4)?,
            system_id: r.get(5)?,
            system_name: r.get(6)?,
            cadena_id: r.get(7)?,
            parte: r.get(8)?,
            modo: r.get(9)?,
            estado: r.get(10)?,
            abierta_at: r.get(11)?,
            caduca_at: r.get(12)?,
            cerrada_at: r.get(13)?,
            run_id: r.get(14)?,
            nota: r.get(15)?,
            comprador: r.get(16)?,
            precio: r.get(17)?,
            lista_acceso: r.get(18)?,
            cobrada_at: r.get(19)?,
            entregada_at: r.get(20)?,
            acceso_retirado_at: r.get(21)?,
            quedan_min: r.get(22)?,
        })
    }

    /// Apunta una escalación. `minutos` = lo que le queda **según el juego** (la ventana dice
    /// «CADUCA EN 17 h 20 m», no una hora), así que se cuenta hacia delante desde ahora.
    ///
    /// `cadena_de` = id de la parte anterior cuando esto es la siguiente de una expedición. Cada
    /// parte trae sus **24 h nuevas** al completarse la anterior (confirmado por él), así que no se
    /// hereda el reloj, solo la identidad de la cadena.
    #[allow(clippy::too_many_arguments)]
    pub fn escalacion_abrir(
        &self,
        character_id: Option<i64>,
        titulo: &str,
        ded: Option<i64>,
        faccion_id: Option<i64>,
        system_id: Option<i64>,
        system_name: &str,
        minutos: i64,
        modo: &str,
        cadena_de: Option<i64>,
    ) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let ahora = chrono::Utc::now();
        let caduca = ahora + chrono::Duration::minutes(minutos.max(1));
        // El estado inicial depende de la modalidad: una venta nace «en venta», no «pendiente».
        let estado = if modo == "venta" { "en_venta" } else { "pendiente" };
        conn.execute(
            "INSERT INTO escalaciones (character_id, titulo, ded, faccion_id, system_id, \
             system_name, cadena_id, parte, modo, estado, abierta_at, caduca_at) \
             VALUES (?1,?2,?3,?4,?5,?6,NULL,1,?7,?8,?9,?10)",
            rusqlite::params![
                character_id, titulo, ded, faccion_id, system_id, system_name, modo, estado,
                ahora.to_rfc3339(), caduca.to_rfc3339()
            ],
        )?;
        let id = conn.last_insert_rowid();
        // La cadena se identifica por su PRIMERA parte. Sin `cadena_de`, esta es la primera y se
        // apunta a sí misma: así una consulta por `cadena_id` devuelve la expedición entera sin
        // tener que tratar la parte 1 como un caso especial.
        match cadena_de {
            Some(padre) => {
                conn.execute(
                    "UPDATE escalaciones SET cadena_id = COALESCE((SELECT cadena_id FROM \
                     escalaciones WHERE id = ?2), ?2), parte = COALESCE((SELECT parte + 1 FROM \
                     escalaciones WHERE id = ?2), 2) WHERE id = ?1",
                    rusqlite::params![id, padre],
                )?;
            }
            None => {
                conn.execute("UPDATE escalaciones SET cadena_id = id WHERE id = ?1", [id])?;
            }
        }
        Ok(id)
    }

    /// ★★ BORRA UNA ESCALACIÓN Y SU RUN. Lo pidió RoGiz7 (2026-09-16) después de dejar en su BD
    /// real las escalaciones de prueba con que estrenó la sección.
    ///
    /// ★ POR QUÉ HACÍA FALTA, y no es comodidad: hasta hoy **no existía forma de borrar una**. Ni
    ///   comando, ni función, ni un `DELETE FROM escalaciones` en todo el repo — mientras abisales
    ///   y CRAB sí tienen su `run_delete` con su botón. Así que las pruebas de cualquiera que
    ///   estrenara la sección se quedaban para siempre, y desde que hay gráfica de ISK ya no son
    ///   inocuas: una escalación de mentira con 381 M pasa a ser la cifra grande de la pantalla.
    ///   `abandonada` no servía: no cuenta en la gráfica, pero el histórico la lista igual.
    ///
    /// ★ LA RUN SE VA CON ELLA, y en la MISMA transacción. Dejarla en `activity_runs` la
    ///   convertiría en una run de escalación sin escalación: seguiría sumando en `run_list` y en
    ///   cualquier estadística que mire por actividad, con lo que borrar dejaría los números
    ///   IGUAL — el peor resultado posible, porque parece que funcionó.
    ///   Al borrar la run, `activity_run_chars` y `run_loot` se van en cascada
    ///   (`ON DELETE CASCADE` + `foreign_keys = ON`, medido).
    ///
    /// ★ Y LAS CADENAS NO SE ROMPEN, aunque parezca que sí. `cadena_id` de una suelta apunta a sí
    ///   misma (ver `escalacion_abrir`), y las partes de una expedición comparten ese VALOR; nadie
    ///   lo dereferencia como clave ajena. Borrar la parte 1 deja a las otras compartiendo un valor
    ///   que ya no tiene fila, y siguen agrupándose entre ellas exactamente igual. No hay que
    ///   reencadenar nada — pero había que comprobarlo antes de afirmarlo.
    ///
    /// Devuelve si se borró algo: `false` significa que ese id ya no estaba, y el llamante puede
    /// decirlo en vez de fingir que hizo algo.
    ///
    /// ★ Y SE LLEVA SUS PARADAS DE LOS PLANES, en la misma transacción. Por eso el cuerpo vive en
    ///   `PlanKind::Escalacion.borrar_origen` (db/plan.rs) y aquí solo se pasa por
    ///   `plan_borrar_ref`, la única puerta de borrado de algo que puede estar en un plan: una
    ///   parada que se queda apuntando a una escalación borrada seguiría contando en el plan.
    pub fn escalacion_delete(&self, id: i64) -> AppResult<bool> {
        self.plan_borrar_ref(plan::PlanKind::Escalacion, id)
    }

    /// Las vivas, **ordenadas por lo que caduca antes**, que es el único orden útil aquí.
    /// Incluye las ya caducadas que aún no se han cerrado: verlas es lo que enseña que se perdieron.
    pub fn escalaciones_vivas(&self) -> AppResult<Vec<Escalacion>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            // ⚠️ 'perdida' (2026-09-09): te mataron dentro, así que la ventana se gastó y sale de
            //    circulación igual que 'hecha'. **Este valor vive en TRES sitios** —aquí, en el
            //    histórico y en la lista que sella `cerrada_at`— y olvidarse de uno la dejaría
            //    flotando entre las vivas para siempre, sin error y sin ruido.
            "SELECT {} FROM escalaciones WHERE estado NOT IN ('hecha','perdida','caducada',\
             'abandonada','cerrada') ORDER BY caduca_at",
            Self::ESC_COLS
        );
        let mut st = conn.prepare(&sql)?;
        let v = st
            .query_map([], Self::esc_de_fila)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(v)
    }

    /// El histórico: lo cerrado, lo más reciente primero.
    pub fn escalaciones_historico(&self, limit: i64) -> AppResult<Vec<Escalacion>> {
        let conn = self.conn.lock().unwrap();
        let sql = format!(
            "SELECT {} FROM escalaciones WHERE estado IN ('hecha','perdida','caducada',\
             'abandonada','cerrada') ORDER BY COALESCE(cerrada_at, caduca_at) DESC LIMIT ?1",
            Self::ESC_COLS
        );
        let mut st = conn.prepare(&sql)?;
        let v = st
            .query_map([limit.clamp(1, 500)], Self::esc_de_fila)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(v)
    }

    /// ★★ QUIÉN NECESITA UN AVISO — y sobre todo a quién NO se molesta.
    ///
    /// Tres condiciones distintas, y la diferencia entre ellas es toda la sección:
    ///
    /// 1. **`caduca`** — es TUYA, sigue pendiente y le queda menos de `umbral_min`. «Córrela ya».
    /// 2. **`entrega`** — la VENDISTE, ya cobraste y **aún no has dado acceso**. Aquí lo que se
    ///    pierde no es ISK, es reputación: el comprador tiene su ventana quemándose con tu dinero
    ///    en tu cartera.
    /// 3. **`acceso`** — la vendiste, la entregaste, y **ya caducó para el comprador**. A partir de
    ///    ese instante no hay ni un motivo para que siga dentro de tu lista de acceso: sigue viendo
    ///    tu safe y te tiene la ranura ocupada.
    ///
    /// ⚠️ **A las vendidas NO se les avisa de que caducan.** Ya no son tuyas y avisar de algo que
    /// no vas a hacer es ruido — y el ruido mata las alarmas, que es por lo que silenciar un
    /// sistema en el intel calla la alarma y nunca el dato.
    ///
    /// ⚠️ `avisado` lleva las marcas de lo ya avisado para no repetirse en cada vuelta del reloj.
    /// Sin eso, la alarma se dispara cada minuto y en dos días nadie la mira. Mismo patrón que las
    /// alarmas de extractores de PI.
    pub fn escalaciones_avisar(&self, umbral_min: i64) -> AppResult<Vec<AvisoEscalacion>> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        let mut leer = |sql: &str, tipo: &str| -> AppResult<()> {
            let mut st = conn.prepare(sql)?;
            let filas = st.query_map([umbral_min], |r| {
                Ok(AvisoEscalacion {
                    id: r.get(0)?,
                    tipo: tipo.to_string(),
                    titulo: r.get(1)?,
                    system_name: r.get(2)?,
                    quedan_min: r.get(3)?,
                    comprador: r.get(4)?,
                    lista_acceso: r.get(5)?,
                })
            })?;
            for f in filas {
                out.push(f?);
            }
            Ok(())
        };
        const QUEDAN: &str =
            "CAST((julianday(caduca_at) - julianday('now')) * 1440 AS INTEGER)";
        // 1) Tuya y a punto de caducar.
        leer(&format!(
            "SELECT id, titulo, system_name, {QUEDAN}, comprador, lista_acceso FROM escalaciones \
             WHERE modo='propia' AND estado='pendiente' AND {QUEDAN} > 0 AND {QUEDAN} <= ?1 \
             AND avisado NOT LIKE '%caduca%'"
        ), "caduca")?;
        // 2) Cobrada y sin entregar. Mismo umbral: si al comprador le queda poco, corre prisa.
        leer(&format!(
            "SELECT id, titulo, system_name, {QUEDAN}, comprador, lista_acceso FROM escalaciones \
             WHERE modo='venta' AND estado='cobrada' AND {QUEDAN} > 0 AND {QUEDAN} <= ?1 \
             AND avisado NOT LIKE '%entrega%'"
        ), "entrega")?;
        // 3) Entregada y YA CADUCADA → el acceso sobra. El umbral no se usa aquí (la condición es
        //    «ya pasó», no «va a pasar»), pero la consulta lo acepta para compartir el helper.
        leer(&format!(
            "SELECT id, titulo, system_name, {QUEDAN}, comprador, lista_acceso FROM escalaciones \
             WHERE modo='venta' AND entregada_at IS NOT NULL AND acceso_retirado_at IS NULL \
             AND {QUEDAN} <= 0 AND ?1 IS NOT NULL AND avisado NOT LIKE '%acceso%'"
        ), "acceso")?;
        Ok(out)
    }

    /// Deja constancia de que un aviso ya se dio. Se acumulan como texto porque una misma
    /// escalación puede recibir los tres a lo largo de su vida.
    pub fn escalacion_marcar_avisada(&self, id: i64, tipo: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE escalaciones SET avisado = avisado || ?2 || ',' WHERE id = ?1",
            rusqlite::params![id, tipo],
        )?;
        Ok(())
    }

    /// Cambia el estado y sella la fecha que corresponda a ese paso.
    ///
    /// Los sellos son campos distintos y no uno solo porque **cada uno responde a una pregunta que
    /// se hace por separado**: cuánto tardaste en cobrar, cuánto en entregar, y cuánto tardaste en
    /// quitar el acceso. Con un único `cerrada_at` esas tres se perderían en una.
    pub fn escalacion_estado(&self, id: i64, estado: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let ahora = chrono::Utc::now().to_rfc3339();
        let campo = match estado {
            "cobrada" => Some("cobrada_at"),
            "entregada" => Some("entregada_at"),
            "cerrada" => Some("acceso_retirado_at"),
            _ => None,
        };
        conn.execute(
            "UPDATE escalaciones SET estado = ?2 WHERE id = ?1",
            rusqlite::params![id, estado],
        )?;
        if let Some(c) = campo {
            conn.execute(
                &format!("UPDATE escalaciones SET {c} = ?2 WHERE id = ?1 AND {c} IS NULL"),
                rusqlite::params![id, ahora],
            )?;
        }
        // Las que salen de circulación llevan además la fecha de cierre, que es la que ordena el
        // histórico. `AND cerrada_at IS NULL` para no repisar la de un cierre anterior.
        if matches!(estado, "hecha" | "perdida" | "caducada" | "abandonada" | "cerrada") {
            conn.execute(
                "UPDATE escalaciones SET cerrada_at = ?2 WHERE id = ?1 AND cerrada_at IS NULL",
                rusqlite::params![id, ahora],
            )?;
        }
        Ok(())
    }

    /// ★★ LA COSTURA ENTRE UNA ESCALACIÓN Y SU RUN (#23/#24, 2026-09-09).
    ///
    /// El esquema lo dejó escrito hace días: *«cuando se hace, se enlaza con su `activity_runs`
    /// (`run_id`) y el botín, los participantes y el ISK/hora salen del aparato que ya existe para
    /// CRAB y abismo»*. Faltaba exactamente esto: **nadie escribía `run_id`**.
    ///
    /// No hubo que tocar el esquema: `activity` no tiene `CHECK`, así que acepta `'escalacion'`
    /// como aceptaba `'abyssal'` y `'crab'`. Y no hace falta que quien llama pase el sistema: lo
    /// sabe la propia escalación, y pedírselo sería abrir la puerta a que no coincidan.
    ///
    /// ⚠️ VA EN UNA TRANSACCIÓN, y no es ceremonia: crear la run y no enlazarla dejaría una run
    /// huérfana y una escalación que sigue pareciendo pendiente — el usuario vería el botón otra
    /// vez y crearía una segunda. Lo uno sin lo otro no vale para nada.
    ///
    /// ⚠️ Si la escalación YA tiene run, se devuelve la que hay y no se crea otra. Pulsar dos veces
    /// es lo normal cuando algo tarda, y duplicar el registro por eso sería culpa nuestra.
    ///
    /// `variant_name` guarda el TÍTULO de la escalación: es el equivalente al nombre del filamento
    /// —lo que distingue una run de otra al mirar el histórico— y ya viene en el idioma del juego.
    pub fn escalacion_run_start(
        &self,
        esc_id: i64,
        ship_type_id: Option<i64>,
        character_id: Option<i64>,
        entry_cost: Option<f64>,
    ) -> AppResult<i64> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        if let Some(id) = tx.query_row(
            "SELECT run_id FROM escalaciones WHERE id = ?1",
            [esc_id],
            |r| r.get::<_, Option<i64>>(0),
        )? {
            return Ok(id);
        }
        let (titulo, ded, system_id, system_name): (String, Option<i64>, Option<i64>, String) = tx
            .query_row(
                "SELECT titulo, ded, system_id, system_name FROM escalaciones WHERE id = ?1",
                [esc_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )?;
        let now = chrono::Utc::now().to_rfc3339();
        // `tier` guarda el rating DED como texto («7/10»), que es como se lee y como se dice. Es el
        // mismo hueco que en el abismo ocupa Calm..Cataclysmic: el nivel de la cosa.
        let tier = ded.map(|d| format!("{d}/10"));
        tx.execute(
            "INSERT INTO activity_runs
                 (activity, variant_name, tier, system_id, system_name, ship_type_id,
                  started_at, outcome, character_id, entry_cost, entry_units)
             VALUES ('escalacion',?1,?2,?3,?4,?5,?6,'open',?7,?8,?9)",
            rusqlite::params![
                titulo, tier, system_id, system_name, ship_type_id, now, character_id,
                entry_cost,
                // Una escalación no se compra por unidades como un filamento: si hay coste
                // declarado (la compraste), es UNA. Sin coste, ninguna.
                entry_cost.map(|_| 1i64),
            ],
        )?;
        let run_id = tx.last_insert_rowid();
        tx.execute(
            "UPDATE escalaciones SET run_id = ?2 WHERE id = ?1",
            rusqlite::params![esc_id, run_id],
        )?;
        tx.commit()?;
        Ok(run_id)
    }

    /// Los datos de la venta. Van aparte de `escalacion_estado` porque se rellenan en momentos
    /// distintos: primero pactas con alguien, luego cobras, luego entregas.
    pub fn escalacion_venta(
        &self,
        id: i64,
        comprador: Option<&str>,
        precio: Option<f64>,
        lista_acceso: Option<&str>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE escalaciones SET modo='venta', comprador = COALESCE(?2, comprador), \
             precio = COALESCE(?3, precio), lista_acceso = COALESCE(?4, lista_acceso) WHERE id = ?1",
            rusqlite::params![id, comprador, precio, lista_acceso],
        )?;
        Ok(())
    }

    /// Marca como caducadas las que se pasaron de hora sin cerrarse. **No borra**: una escalación
    /// perdida es justo el dato que enseña que hay que ir antes, y borrarla lo escondería.
    ///
    /// Las vendidas quedan fuera: para ellas «caducada» no es un fracaso tuyo — la corrió el
    /// comprador o no, pero tú ya cobraste. Su cierre es haber retirado el acceso.
    ///
    /// ⚠️ MIRA ANTES DE ESCRIBIR. El mapa la llama cada 30 s (`plan_paradas_empezadas`) y casi
    ///    nunca hay nada que caducar. Un `UPDATE` pide el bloqueo de escritura de la BD aunque no
    ///    toque ninguna fila, y era la única escritura de ese latido. Ahora, sin nada vencido, solo
    ///    se lee. La lectura y la escritura van bajo el MISMO candado y con la MISMA hora y la MISMA
    ///    condición (`CADUCABLE`), así que entre las dos no puede colarse nada de Koru.
    pub fn escalaciones_caducar(&self) -> AppResult<usize> {
        const CADUCABLE: &str = "modo='propia' AND estado='pendiente' AND caduca_at < ?1";
        let conn = self.conn.lock().unwrap();
        let ahora = chrono::Utc::now().to_rfc3339();
        let hay: bool = conn.query_row(
            &format!("SELECT EXISTS(SELECT 1 FROM escalaciones WHERE {CADUCABLE})"),
            [&ahora],
            |r| r.get(0),
        )?;
        if !hay {
            return Ok(0);
        }
        let n = conn.execute(
            &format!(
                "UPDATE escalaciones SET estado='caducada', cerrada_at = COALESCE(cerrada_at, \
                 caduca_at) WHERE {CADUCABLE}"
            ),
            [&ahora],
        )?;
        Ok(n)
    }

    /// Las ranuras de acceso ocupadas ahora mismo: quién sigue dentro y por qué escalación.
    ///
    /// Que no te queden libres es información **antes** de aceptar otra venta, no después.
    pub fn escalaciones_ranuras(&self) -> AppResult<Vec<(String, String, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut st = conn.prepare(
            "SELECT COALESCE(lista_acceso,''), COALESCE(comprador,''), system_name \
             FROM escalaciones WHERE modo='venta' AND entregada_at IS NOT NULL \
             AND acceso_retirado_at IS NULL AND COALESCE(lista_acceso,'') <> '' \
             ORDER BY entregada_at",
        )?;
        let v = st
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(v)
    }

    /// ★★ EL CARA A CARA CON UN HOSTIL, sacado de TUS killmails. Cero peticiones a ESI.
    ///
    /// Idea suya (2026-09-02): *«si va solo o en compañía en esos zkills, naves más usadas según
    /// reportes y kills, daños»*. Todo eso ya estaba en el JSON crudo de los killmails —que guarda
    /// a TODOS los atacantes con su nave y su daño— y no se leía para nadie que no fueras tú.
    ///
    /// ⚠️ ALCANCE, y hay que decirlo EN LA PANTALLA, no solo aquí: esto sale SOLO de killmails en
    /// los que estabas TÚ. Si mató a otro sin ti delante, no aparece. Así que no son «sus naves»,
    /// son **las que le has visto usar**, y el 0 no significa inofensivo: significa que no os
    /// habéis cruzado. Misma familia que «files = 0 no es cero actividad, es que no se vio».
    ///
    /// Nota de esquema: `killmail_id` es PRIMARY KEY, así que **cada killmail está una sola vez**
    /// aunque en él fueran tres de tus personajes. No hace falta deduplicar; lo que sí hace falta
    /// es leer a los atacantes del JSON y no la columna `character_id`, que solo guarda a uno de
    /// los tuyos (la misma razón por la que `get_wingmates` mira el crudo).
    pub fn pilot_vs_you(&self, hostil_id: i64) -> PilotVs {
        use std::collections::HashSet; // HashMap ya viene del módulo
        let mut out = PilotVs::default();
        if hostil_id <= 0 {
            return out;
        }
        // Tus personajes: se excluyen del ranking de acompañantes. Con 9 alts en multibox coparían
        // el podio y taparían a la gente con la que de verdad vuela el hostil.
        let mios: HashSet<i64> = self
            .list_characters()
            .map(|v| v.into_iter().map(|c| c.character_id).collect())
            .unwrap_or_default();

        let mut naves: HashMap<i64, i64> = HashMap::new();
        let mut acompanantes: HashMap<i64, i64> = HashMap::new();
        // Se guardan TODOS los tamaños, no un acumulador: para la mediana hay que ordenar. Son una
        // cifra por pelea suya, no por killmail, así que la lista es corta.
        let mut tamanos: Vec<i64> = Vec::new();

        let Ok(filas) = self.killmails_raw_dated() else {
            return out;
        };
        for (is_loss, killed_at, raw) in filas {
            let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) else {
                continue;
            };
            let victima = v.pointer("/victim/character_id").and_then(|x| x.as_i64());
            let mut el_ataca = false;
            if let Some(arr) = v.get("attackers").and_then(|a| a.as_array()) {
                for a in arr {
                    if a.get("character_id").and_then(|c| c.as_i64()) != Some(hostil_id) {
                        continue;
                    }
                    el_ataca = true;
                    if let Some(t) = a.get("ship_type_id").and_then(|x| x.as_i64()) {
                        *naves.entry(t).or_insert(0) += 1;
                    }
                    // El daño solo se suma cuando la víctima eres TÚ: es lo que te ha hecho A TI.
                    // Sumar el que le hizo a un tercero sería su killboard, no vuestro cara a cara
                    // — y el killboard ya lo da zKillboard.
                    if is_loss {
                        out.dano_recibido +=
                            a.get("damage_done").and_then(|x| x.as_i64()).unwrap_or(0);
                    }
                }
                if el_ataca {
                    // Con cuántos viene. Se cuentan solo los atacantes CON `character_id`: drones,
                    // estructuras y torretas aparecen en la lista y no son gente — contarlos
                    // inflaría «viene en banda» en cualquier pelea cerca de una estación.
                    let con_nombre: Vec<i64> = arr
                        .iter()
                        .filter_map(|x| x.get("character_id").and_then(|c| c.as_i64()))
                        .collect();
                    tamanos.push(con_nombre.len() as i64);
                    out.peleas += 1;
                    for c in con_nombre {
                        if c != hostil_id && !mios.contains(&c) {
                            *acompanantes.entry(c).or_insert(0) += 1;
                        }
                    }
                }
            }
            if el_ataca && is_loss {
                out.te_mato += 1;
            }
            if !is_loss && victima == Some(hostil_id) {
                out.le_mataste += 1;
            }
            if el_ataca || victima == Some(hostil_id) {
                // `killed_at` es RFC3339 y se compara como texto: sirve para quedarse con el más
                // reciente, que es lo único que se le pide.
                if let Some(k) = killed_at {
                    if out.ultima.as_deref().map(|u| k.as_str() > u).unwrap_or(true) {
                        out.ultima = Some(k);
                    }
                }
            }
        }

        // Solo si hubo peleas. Un 0 aquí se leería como «viene solo», que es justo lo contrario de
        // «no lo sé»: sin dato, `None`, y la pantalla calla.
        //
        // Mediana baja (el elemento n/2 del vector ordenado, sin promediar los dos centrales en el
        // caso par): son personas, y «11,5 pilotos» no es una banda que exista.
        if !tamanos.is_empty() {
            tamanos.sort_unstable();
            out.mediana_atacantes = Some(tamanos[tamanos.len() / 2]);
            out.max_atacantes = tamanos.last().copied();
        }
        let mut nv: Vec<VsItem> = naves
            .into_iter()
            .map(|(id, count)| VsItem { id, count })
            .collect();
        nv.sort_by(|a, b| b.count.cmp(&a.count).then(a.id.cmp(&b.id)));
        nv.truncate(6);
        out.naves = nv;
        let mut ac: Vec<VsItem> = acompanantes
            .into_iter()
            .map(|(id, count)| VsItem { id, count })
            .collect();
        ac.sort_by(|a, b| b.count.cmp(&a.count).then(a.id.cmp(&b.id)));
        ac.truncate(3);
        out.acompanantes = ac;
        out
    }

    /// Ficha del hostil (modo cazador): estadísticas de sus avistamientos persistentes.
    /// Devuelve (total, first_ms, last_ms, character_id_conocido).
    pub fn pilot_stats(&self, name_lower: &str) -> (i64, Option<i64>, Option<i64>, Option<i64>) {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT COUNT(*), MIN(ts_ms), MAX(ts_ms), MAX(character_id)
             FROM intel_sightings WHERE name_lower = ?1",
            rusqlite::params![name_lower],
            |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, Option<i64>>(1)?,
                    r.get::<_, Option<i64>>(2)?,
                    r.get::<_, Option<i64>>(3)?,
                ))
            },
        )
        .unwrap_or((0, None, None, None))
    }

    /// Sistemas favoritos de un piloto (dónde más se le ve): (system_id, nº) top `limit`.
    pub fn pilot_by_system(&self, name_lower: &str, limit: i64) -> Vec<(i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT system_id, COUNT(*) c FROM intel_sightings WHERE name_lower = ?1
             GROUP BY system_id ORDER BY c DESC LIMIT ?2",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![name_lower, limit], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
            }) {
                for x in rows.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// Naves que suele volar (solo avistamientos con ship_type_id atribuido): (ship_type_id, nº).
    pub fn pilot_by_ship(&self, name_lower: &str, limit: i64) -> Vec<(i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT ship_type_id, COUNT(*) c FROM intel_sightings
             WHERE name_lower = ?1 AND ship_type_id IS NOT NULL
             GROUP BY ship_type_id ORDER BY c DESC LIMIT ?2",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![name_lower, limit], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
            }) {
                for x in rows.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// Histograma de horas activas UTC (0-23): nº de avistamientos por hora del día.
    /// ts_ms es epoch (UTC), así que (ts_ms/3600000) % 24 = hora UTC del día.
    pub fn pilot_by_hour(&self, name_lower: &str) -> [i64; 24] {
        let conn = self.conn.lock().unwrap();
        let mut hours = [0i64; 24];
        if let Ok(mut st) = conn.prepare(
            "SELECT (ts_ms/3600000) % 24 AS hr, COUNT(*) FROM intel_sightings
             WHERE name_lower = ?1 GROUP BY hr",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![name_lower], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
            }) {
                for (hr, c) in rows.flatten() {
                    if (0..24).contains(&hr) {
                        hours[hr as usize] = c;
                    }
                }
            }
        }
        hours
    }

    // ---- ★ EL SISTEMA COMO SUJETO (2026-09-19) — la pregunta del cazador al revés ----
    //
    // La ficha del hostil responde «¿dónde anda éste?». Esto responde «¿quién pasa por AQUÍ, a qué
    // horas y en qué?», que es lo que decide si un sistema está caliente para tu actividad o no.
    // Pedido por RoGiz7 dos veces (2026-09-07 y 2026-09-19). Todo sale de `intel_sightings`, la
    // cifra que manda desde que se cerró lo de las dos cuentas — y con `idx_sight_sys` cada
    // consulta va por índice aunque el histórico tenga seis años.
    //
    // ⚠️ Todas las consultas llevan ventana [desde, hasta]: el cazador pregunta por «estos días»,
    // no por la historia entera, y con seis años el total no describe ningún momento real.

    /// Ranking de sistemas por avistamientos en una ventana: (system_id, avistamientos, hostiles
    /// distintos, último ts). Para la lista del Cazador en modo «Sistemas».
    pub fn intel_systems(&self, desde_ms: i64, limit: i64) -> Vec<(i64, i64, i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT system_id, COUNT(*) c, COUNT(DISTINCT name_lower), MAX(ts_ms)
             FROM intel_sightings WHERE ts_ms >= ?1
             GROUP BY system_id ORDER BY c DESC LIMIT ?2",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![desde_ms, limit], |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                ))
            }) {
                for x in rows.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// ★ LOS AVISTAMIENTOS DE UN SISTEMA, UNO A UNO, en una ventana: (name_lower, character_id,
    /// ship_type_id, ts_ms), del más reciente al más antiguo, con tope.
    ///
    /// Sustituye a los cinco agregados que hubo aquí una tarde (stats, hostiles, naves, día×hora,
    /// por día). Idea suya al ver la ficha: *«¿trasladar los pilotos y las naves a la gráfica?»*.
    /// Para que pinchar una celda del mapa de calor filtre la lista de pilotos —y que un piloto
    /// ilumine sus celdas— hace falta la fila cruda, no los totales. Y con la fila cruda en
    /// pantalla, los agregados se calculan allí: **una sola fuente para gráficas y listas**, que
    /// es lo que hace posible que se enlacen sin que un día digan cosas distintas.
    ///
    /// El tope existe porque «Todo» en un sistema de paso puede ser decenas de miles de filas; el
    /// frontend dice en pantalla cuando se alcanza. Va por `idx_sight_sys`.
    pub fn system_sightings(&self, system_id: i64, desde_ms: i64, hasta_ms: i64, limit: i64) -> Vec<(String, Option<i64>, Option<i64>, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT name_lower, character_id, ship_type_id, ts_ms FROM intel_sightings
             WHERE system_id = ?1 AND ts_ms BETWEEN ?2 AND ?3
             ORDER BY ts_ms DESC LIMIT ?4",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![system_id, desde_ms, hasta_ms, limit], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, Option<i64>>(1)?,
                    r.get::<_, Option<i64>>(2)?,
                    r.get::<_, i64>(3)?,
                ))
            }) {
                for x in rows.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// El gemelo de `system_sightings` para un HOSTIL: (system_id, ship_type_id, ts_ms) en una
    /// ventana, del más reciente al más antiguo, con tope. Alimenta el mismo bloque enlazado de la
    /// ficha del hostil (mapa de calor, tiempo, sistemas y naves). Va por `idx_sight_name`.
    pub fn pilot_sightings(&self, name_lower: &str, desde_ms: i64, hasta_ms: i64, limit: i64) -> Vec<(i64, Option<i64>, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT system_id, ship_type_id, ts_ms FROM intel_sightings
             WHERE name_lower = ?1 AND ts_ms BETWEEN ?2 AND ?3
             ORDER BY ts_ms DESC LIMIT ?4",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![name_lower, desde_ms, hasta_ms, limit], |r| {
                Ok((r.get::<_, i64>(0)?, r.get::<_, Option<i64>>(1)?, r.get::<_, i64>(2)?))
            }) {
                for x in rows.flatten() {
                    out.push(x);
                }
            }
        }
        out
    }

    /// Inserta un fiteo guardado. `modules` es JSON serializado. Devuelve el id nuevo.
    pub fn fit_insert(
        &self,
        name: &str,
        ship_type_id: i64,
        ship_name: &str,
        eft: &str,
        modules_json: &str,
    ) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO fits (name, ship_type_id, ship_name, eft, modules, created_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            rusqlite::params![name, ship_type_id, ship_name, eft, modules_json, now],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Lista los fiteos guardados (más recientes primero). Devuelve filas crudas.
    pub fn fit_list(&self) -> AppResult<Vec<FitRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, name, ship_type_id, ship_name, eft, modules, created_at
             FROM fits ORDER BY id DESC",
        )?;
        let rows = stmt
            .query_map([], |r| {
                Ok(FitRow {
                    id: r.get(0)?,
                    name: r.get(1)?,
                    ship_type_id: r.get(2)?,
                    ship_name: r.get(3)?,
                    eft: r.get(4)?,
                    modules: r.get(5)?,
                    created_at: r.get(6)?,
                })
            })?
            .filter_map(|x| x.ok())
            .collect();
        Ok(rows)
    }

    /// Borra un fiteo por id.
    pub fn fit_delete(&self, id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM fits WHERE id = ?1", rusqlite::params![id])?;
        Ok(())
    }

    /// Caché tipo→categoría. None si no está cacheada.
    /// Caché sistema→región (nombre). None si no está cacheada.
    pub fn system_region_get(&self, system_id: i64) -> Option<String> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT region FROM system_region WHERE system_id = ?1",
            rusqlite::params![system_id],
            |r| r.get::<_, String>(0),
        )
        .ok()
    }

    pub fn system_region_put(&self, system_id: i64, region: &str) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO system_region (system_id, region, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(system_id) DO UPDATE SET region = excluded.region, updated_at = excluded.updated_at",
            rusqlite::params![system_id, region, now],
        );
    }

    /// (context_id=sistema, reason) de bounty_prizes (reason = "typeID: n,…") para contar ratas por
    /// tipo y por sistema. context_id puede ser NULL (no atribuible a un sistema concreto).
    /// (día, sistema, reason) de cada pago de bounty. El día permite contar las ratas especiales por
    /// fecha; el `reason` solo existe en las filas que trajo ESI (el CSV de corptools no lo trae).
    pub fn rat_bounty_reasons(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(String, Option<i64>, String)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT substr(date,1,10), context_id, reason FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1)
               AND ref_type = 'bounty_prizes' AND amount > 0 AND reason IS NOT NULL
               AND date IS NOT NULL",
        )?;
        let rows = stmt.query_map(rusqlite::params![character_id], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, Option<i64>>(1)?,
                r.get::<_, String>(2)?,
            ))
        })?;
        Ok(rows.flatten().collect())
    }

    /// Daño, disparos y fallos por arma/dron y día, del gamelog — SOLO contra NPC. LOG-ONLY.
    ///
    /// `gamelog_weapons` acumula TODO el daño (ratas + jugadores + estructuras: es daño real y
    /// los totales lo conservan), pero esta query alimenta las magnitudes Daño/Fallos de RATEO,
    /// que es una vista PvE: una semana de guerra pintaría daño PvP como si fuera rateo. La
    /// resta contra `gamelog_pvp` (misma pasada de parseo, mismas filas de origen) es EXACTA,
    /// no una estimación; MAX(...,0) es solo cinturón. Calidad y segundos de DPS aún no llevan
    /// la dimensión jugador/rata en sus tablas → separarlos va en el próximo lote de reescaneo.
    pub fn gamelog_weapon_rows(
        &self,
        subject_id: i64,
    ) -> AppResult<Vec<(String, String, i64, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let who = if subject_id == 0 {
            String::new()
        } else {
            format!("AND w.character_id = {subject_id}")
        };
        let q = format!(
            "SELECT w.date, w.weapon, \
                    MAX(w.dmg    - COALESCE(p.dmg, 0),    0), \
                    MAX(w.shots  - COALESCE(p.shots, 0),  0), \
                    MAX(w.misses - COALESCE(p.misses, 0), 0) \
             FROM gamelog_weapons w \
             LEFT JOIN (SELECT character_id, date, weapon, SUM(dmg) dmg, SUM(shots) shots, \
                               SUM(misses) misses \
                        FROM gamelog_pvp WHERE done = 1 GROUP BY character_id, date, weapon) p \
               ON p.character_id = w.character_id AND p.date = w.date AND p.weapon = w.weapon \
             WHERE 1=1 {who}"
        );
        let mut st = conn.prepare(&q)?;
        let rows = st
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            })?
            .flatten()
            .collect();
        Ok(rows)
    }

    /// PvP del gamelog (#45): cara a cara con entidades de jugador, agregado por (done, kind,
    /// piloto, ticker, nave). Devuelve (done, kind, pilot, ticker, ship, dmg, shots, wrecks,
    /// misses, primera fecha, última fecha). LOG-ONLY: cubre las peleas SIN killmail.
    #[allow(clippy::type_complexity)]
    pub fn gamelog_pvp_rows(
        &self,
        subject_id: i64,
    ) -> AppResult<Vec<(bool, i64, String, String, String, i64, i64, i64, i64, String, String)>> {
        let conn = self.conn.lock().unwrap();
        let who = if subject_id == 0 {
            String::new()
        } else {
            format!("AND character_id = {subject_id}")
        };
        let q = format!(
            "SELECT done, kind, pilot, ticker, ship, SUM(dmg), SUM(shots), SUM(wrecks), SUM(misses), \
                    MIN(date), MAX(date) \
             FROM gamelog_pvp WHERE 1=1 {who} \
             GROUP BY done, kind, pilot, ticker, ship"
        );
        let mut st = conn.prepare(&q)?;
        let rows = st
            .query_map([], |r| {
                Ok((
                    r.get::<_, i64>(0)? != 0,
                    r.get::<_, i64>(1)?,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, String>(4)?,
                    r.get::<_, i64>(5)?,
                    r.get::<_, i64>(6)?,
                    r.get::<_, i64>(7)?,
                    r.get::<_, i64>(8)?,
                    r.get::<_, String>(9)?,
                    r.get::<_, String>(10)?,
                ))
            })?
            .flatten()
            .collect();
        Ok(rows)
    }

    /// Serie diaria del PvP del gamelog para la gráfica: (date, done, pilot, ship, dmg) SOLO de
    /// naves y drones (kind 1-2) y SOLO con daño real (las filas de solo-fallos dejaban la gráfica
    /// plana en cero con rivales listados). Las estructuras con "SYS - " quedan fuera aquí; los
    /// deployables sin prefijo (CRAB, POS…) los filtra el frontend por TIPO, con la misma regla
    /// que la tabla cara a cara — por eso viaja `ship`.
    #[allow(clippy::type_complexity)]
    pub fn gamelog_pvp_series_rows(
        &self,
        subject_id: i64,
    ) -> AppResult<Vec<(String, bool, String, String, i64)>> {
        let conn = self.conn.lock().unwrap();
        let who = if subject_id == 0 {
            String::new()
        } else {
            format!("AND character_id = {subject_id}")
        };
        let q = format!(
            "SELECT date, done, pilot, ship, SUM(dmg) FROM gamelog_pvp \
             WHERE kind IN (1,2) {who} GROUP BY date, done, pilot, ship \
             HAVING SUM(dmg) > 0"
        );
        let mut st = conn.prepare(&q)?;
        let rows = st
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)? != 0,
                    r.get::<_, String>(2)?,
                    r.get::<_, String>(3)?,
                    r.get::<_, i64>(4)?,
                ))
            })?
            .flatten()
            .collect();
        Ok(rows)
    }

    /// DPS por día, del gamelog: (date, dmg_done, active_secs, peak_dps). Solo días con segundos
    /// activos (sin denominador no hay DPS que valga). El DPS medio del bucket lo calcula el
    /// frontend como SUM(dmg)/SUM(secs) — promediar promedios mentiría.
    pub fn gamelog_dps_rows(&self, subject_id: i64) -> AppResult<Vec<(String, i64, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let who = if subject_id == 0 {
            String::new()
        } else {
            format!("AND character_id = {subject_id}")
        };
        let q = format!(
            "SELECT date, SUM(dmg_done), SUM(active_secs), MAX(peak_dps) FROM gamelog_combat \
             WHERE active_secs > 0 {who} GROUP BY date"
        );
        let mut st = conn.prepare(&q)?;
        let rows = st
            .query_map([], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                ))
            })?
            .flatten()
            .collect();
        Ok(rows)
    }

    /// Todas las filas del journal (date, ref_type, amount, character) para la serie temporal de wallet.
    pub fn wallet_rows_full(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<Vec<(String, Option<String>, f64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, ref_type, amount, character_id FROM wallet_journal
             WHERE (?1 IS NULL OR character_id = ?1) AND date IS NOT NULL",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, Option<String>>(1)?,
                    r.get::<_, f64>(2)?,
                    r.get::<_, i64>(3)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Clasificación NPC cacheada: (nombre, klass) o None si aún no resuelto.
    pub fn npc_class_get(&self, type_id: i64) -> Option<(Option<String>, String)> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT name, klass FROM npc_class WHERE type_id = ?1",
            rusqlite::params![type_id],
            |r| Ok((r.get::<_, Option<String>>(0)?, r.get::<_, String>(1)?)),
        )
        .ok()
    }

    pub fn npc_class_put(&self, type_id: i64, name: Option<&str>, klass: &str) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO npc_class (type_id, name, klass, updated_at) VALUES (?1, ?2, ?3, ?4)
             ON CONFLICT(type_id) DO UPDATE SET name = excluded.name, klass = excluded.klass, updated_at = excluded.updated_at",
            rusqlite::params![type_id, name, klass, now],
        );
    }

    pub fn type_category_get(&self, type_id: i64) -> Option<String> {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT category FROM type_category WHERE type_id = ?1",
            rusqlite::params![type_id],
            |r| r.get::<_, String>(0),
        )
        .ok()
    }

    pub fn type_category_put(&self, type_id: i64, category: &str) {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let _ = conn.execute(
            "INSERT INTO type_category (type_id, category, updated_at) VALUES (?1, ?2, ?3)
             ON CONFLICT(type_id) DO UPDATE SET category = excluded.category, updated_at = excluded.updated_at",
            rusqlite::params![type_id, category, now],
        );
    }

    pub fn prices_map(&self) -> AppResult<std::collections::HashMap<i64, f64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT type_id, average_price FROM market_prices WHERE average_price IS NOT NULL",
        )?;
        let map = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, f64>(1)?)))?
            .collect::<Result<std::collections::HashMap<_, _>, _>>()?;
        Ok(map)
    }

    /// Mapa type_id -> `adjusted_price`. **NO es el precio medio**: es el que EVE usa para el VEO
    /// (Valor Estimado del Objeto) de un job, y por tanto para su coste. Ya lo guardaba
    /// `upsert_prices` desde siempre; hasta F1b nadie lo leía.
    pub fn adjusted_prices_map(&self) -> AppResult<std::collections::HashMap<i64, f64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT type_id, adjusted_price FROM market_prices WHERE adjusted_price IS NOT NULL",
        )?;
        let map = stmt
            .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, f64>(1)?)))?
            .collect::<Result<std::collections::HashMap<_, _>, _>>()?;
        Ok(map)
    }

    /// Nº de precios almacenados (para indicadores en la UI).
    pub fn prices_count(&self) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let n: i64 = conn.query_row("SELECT COUNT(*) FROM market_prices", [], |r| r.get(0))?;
        Ok(n)
    }

    /// Guarda (o reemplaza) el snapshot de patrimonio de un personaje para un día.
    pub fn insert_networth_snapshot(
        &self,
        character_id: i64,
        date: &str,
        liquid: f64,
        asset_value: f64,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO networth_snapshots (character_id, date, liquid, asset_value, total, taken_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(character_id, date) DO UPDATE SET
                liquid = excluded.liquid,
                asset_value = excluded.asset_value,
                total = excluded.total,
                taken_at = excluded.taken_at",
            rusqlite::params![character_id, date, liquid, asset_value, liquid + asset_value, now],
        )?;
        Ok(())
    }

    /// Serie histórica de patrimonio de un personaje (orden cronológico).
    pub fn networth_history(&self, character_id: i64) -> AppResult<Vec<NetworthPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, liquid, asset_value, total
             FROM networth_snapshots WHERE character_id = ?1 ORDER BY date ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], Self::map_networth_point)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Serie histórica GLOBAL: suma de todos los personajes por día.
    pub fn networth_history_global(&self) -> AppResult<Vec<NetworthPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date,
                    COALESCE(SUM(liquid), 0.0),
                    COALESCE(SUM(asset_value), 0.0),
                    COALESCE(SUM(total), 0.0)
             FROM networth_snapshots GROUP BY date ORDER BY date ASC",
        )?;
        let rows = stmt
            .query_map([], Self::map_networth_point)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    fn map_networth_point(r: &rusqlite::Row) -> rusqlite::Result<NetworthPoint> {
        Ok(NetworthPoint {
            date: r.get(0)?,
            liquid: r.get(1)?,
            asset_value: r.get(2)?,
            total: r.get(3)?,
        })
    }

    /// Guarda (o reemplaza) el snapshot de inventario de un papel para un personaje, día y typeID.
    pub fn insert_paper_snapshot(
        &self,
        character_id: i64,
        date: &str,
        type_id: i64,
        qty: i64,
        value: f64,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO paper_snapshots (character_id, date, type_id, qty, value, taken_at)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(character_id, date, type_id) DO UPDATE SET
                qty = excluded.qty,
                value = excluded.value,
                taken_at = excluded.taken_at",
            rusqlite::params![character_id, date, type_id, qty, value, now],
        )?;
        Ok(())
    }

    /// Serie histórica de valor de papeles de un personaje (por typeID, orden cronológico).
    pub fn paper_history(&self, character_id: i64) -> AppResult<Vec<PaperPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, type_id, qty, value
             FROM paper_snapshots WHERE character_id = ?1 ORDER BY date ASC, type_id ASC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id], Self::map_paper_point)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Serie histórica GLOBAL de papeles: suma de todos los personajes por día y typeID.
    pub fn paper_history_global(&self) -> AppResult<Vec<PaperPoint>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT date, type_id, COALESCE(SUM(qty), 0), COALESCE(SUM(value), 0.0)
             FROM paper_snapshots GROUP BY date, type_id ORDER BY date ASC, type_id ASC",
        )?;
        let rows = stmt
            .query_map([], Self::map_paper_point)?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    fn map_paper_point(r: &rusqlite::Row) -> rusqlite::Result<PaperPoint> {
        Ok(PaperPoint {
            date: r.get(0)?,
            type_id: r.get(1)?,
            qty: r.get(2)?,
            value: r.get(3)?,
        })
    }

    /// Añade un tipo a la watchlist de mercado (idempotente).
    pub fn watch_add(&self, type_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO market_watch (type_id, added_at) VALUES (?1, ?2)
             ON CONFLICT(type_id) DO NOTHING",
            rusqlite::params![type_id, now],
        )?;
        Ok(())
    }

    /// Quita un tipo de la watchlist de mercado.
    pub fn watch_remove(&self, type_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM market_watch WHERE type_id = ?1",
            rusqlite::params![type_id],
        )?;
        Ok(())
    }

    /// Tipos vigilados (más recientes primero).
    pub fn watch_list(&self) -> AppResult<Vec<i64>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt =
            conn.prepare("SELECT type_id FROM market_watch ORDER BY added_at DESC")?;
        let rows = stmt
            .query_map([], |r| r.get::<_, i64>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }
}

// --- EL MOTOR HUMANO (N1): notas ancladas ---
// Ver documentacion/SPEC_MOTOR_HUMANO.md. El porqué del modelo está junto al CREATE TABLE.

/// A qué está pegada una nota. `kind` es `system`, `type`, `location` o `character`.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct NoteAnchor {
    pub kind: String,
    pub id: i64,
}

/// ★ N4 fase 2: una tarea que se ha tachado sola (o que NO se pudo tachar por ambigua).
/// `candidatos > 1` = llegó el objeto pero varias tareas lo esperaban: no se tocó ninguna.
#[derive(Debug, Clone, serde::Serialize)]
pub struct StepFired {
    pub step_id: i64,
    pub step_body: String,
    pub note_id: i64,
    pub note_body: String,
    pub type_id: i64,
    pub candidatos: i64,
    /// Cuántas pedía la tarea (0 = una cualquiera) y cuántas hay AHORA en ese sitio.
    pub qty: i64,
    pub tiene: i64,
    /// `false` = aún no llega a la cantidad: se avisa del avance, pero no se tacha nada.
    pub completa: bool,
}

/// ★ N4: una PARTE de una nota. «Los siete objetos que me faltan», «los cinco láseres prestados».
#[derive(Debug, Clone, serde::Serialize)]
pub struct NoteStep {
    pub id: i64,
    pub note_id: i64,
    pub body: String,
    pub pos: i64,
    pub done_at: Option<String>,
    /// Quién la cerró: `mano` o el disparador que saltó.
    pub done_by: String,
    pub trigger_kind: String,
    pub trigger_id: i64,
    /// Cuántas unidades pide. 0 = con que aparezca una, vale.
    pub qty: i64,
}

/// Una nota tal como se guarda, con sus anclas ya pegadas.
#[derive(Debug, Clone, serde::Serialize)]
pub struct NoteRow {
    pub id: i64,
    /// 0 = del jugador (visible desde cualquier personaje).
    pub subject_id: i64,
    pub body: String,
    pub created_at: String,
    pub done_at: Option<String>,
    pub pinned: bool,
    /// `arrive` si tiene disparador de llegada; vacío si no dispara.
    pub trigger_kind: String,
    /// Sistema al que llegar (con `trigger_kind = "arrive"`).
    pub trigger_id: i64,
    /// `true` = avisa una vez y se cierra sola. `false` = avisa cada visita.
    pub trigger_once: bool,
    pub anchors: Vec<NoteAnchor>,
    /// ★ N4: el progreso del proyecto. Se cuenta EN SQL porque la lista solo necesita «3 de 7»;
    /// traerse las partes de todas las notas para contarlas sería pagar el detalle en cada pintado.
    pub steps_total: i64,
    pub steps_done: i64,
}

impl Db {
    /// Crea una nota con sus anclas. Devuelve el id.
    pub fn note_create(
        &self,
        subject_id: i64,
        body: &str,
        pinned: bool,
        anchors: &[NoteAnchor],
    ) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.unchecked_transaction()?;
        tx.execute(
            "INSERT INTO note (subject_id, body, created_at, updated_at, pinned)
             VALUES (?1, ?2, ?3, ?3, ?4)",
            rusqlite::params![subject_id, body, now, pinned as i64],
        )?;
        let id = tx.last_insert_rowid();
        {
            // OR IGNORE: la misma ancla dos veces es un descuido de quien llama, no un error.
            let mut ins = tx.prepare(
                "INSERT OR IGNORE INTO note_anchor (note_id, kind, id) VALUES (?1, ?2, ?3)",
            )?;
            for a in anchors {
                ins.execute(rusqlite::params![id, a.kind, a.id])?;
            }
        }
        tx.commit()?;
        Ok(id)
    }

    /// Todas las notas visibles para un sujeto, con sus anclas.
    ///
    /// `subject_id = None` es Global: se ven todas, de cualquier personaje. Con un personaje se ven
    /// las suyas **y las del jugador** (`subject_id = 0`), porque «reservado para el proyecto X» no
    /// es de nadie en concreto y esconderla según con qué alt mires sería una forma tonta de
    /// perderla.
    ///
    /// Las anclas vienen en la misma consulta (`GROUP_CONCAT`), no en una consulta por nota: con
    /// unas cuantas decenas de notas la diferencia da igual, pero el N+1 se paga solo cuando ya
    /// duele y entonces cuesta desmontarlo.
    pub fn note_list(&self, subject_id: Option<i64>, include_done: bool) -> AppResult<Vec<NoteRow>> {
        let conn = self.conn.lock().unwrap();
        let filtro_done = if include_done { "" } else { "AND n.done_at IS NULL" };
        let mut stmt = conn.prepare(&format!(
            "SELECT n.id, n.subject_id, n.body, n.created_at, n.done_at, n.pinned,
                    n.trigger_kind, n.trigger_id, n.trigger_once,
                    COALESCE(GROUP_CONCAT(a.kind || ':' || a.id), ''),
                    (SELECT COUNT(*) FROM note_step s WHERE s.note_id = n.id),
                    (SELECT COUNT(*) FROM note_step s WHERE s.note_id = n.id AND s.done_at IS NOT NULL)
               FROM note n LEFT JOIN note_anchor a ON a.note_id = n.id
              WHERE (?1 IS NULL OR n.subject_id = 0 OR n.subject_id = ?1) {filtro_done}
              GROUP BY n.id
              ORDER BY n.done_at IS NOT NULL, n.pinned DESC, n.id DESC"
        ))?;
        let rows = stmt
            .query_map(rusqlite::params![subject_id], |r| {
                Ok(NoteRow {
                    id: r.get(0)?,
                    subject_id: r.get(1)?,
                    body: r.get(2)?,
                    created_at: r.get(3)?,
                    done_at: r.get(4)?,
                    pinned: r.get::<_, i64>(5)? != 0,
                    trigger_kind: r.get(6)?,
                    trigger_id: r.get(7)?,
                    trigger_once: r.get::<_, i64>(8)? != 0,
                    anchors: parse_anchors(&r.get::<_, String>(9)?),
                    steps_total: r.get(10)?,
                    steps_done: r.get(11)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// «¿Qué tengo apuntado sobre ESTO?» — el caso que justifica que `note_anchor` sea tabla hija.
    /// Es lo que permite enseñar las notas en la ficha de un sistema, de un tipo o de una estación
    /// sin que la vista tenga que saber nada del modelo.
    pub fn notes_for_anchor(
        &self,
        kind: &str,
        anchor_id: i64,
        subject_id: Option<i64>,
    ) -> AppResult<Vec<NoteRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT n.id, n.subject_id, n.body, n.created_at, n.done_at, n.pinned,
                    n.trigger_kind, n.trigger_id, n.trigger_once,
                    COALESCE((SELECT GROUP_CONCAT(a2.kind || ':' || a2.id)
                                FROM note_anchor a2 WHERE a2.note_id = n.id), ''),
                    (SELECT COUNT(*) FROM note_step s WHERE s.note_id = n.id),
                    (SELECT COUNT(*) FROM note_step s WHERE s.note_id = n.id AND s.done_at IS NOT NULL)
               FROM note n JOIN note_anchor a ON a.note_id = n.id
              WHERE a.kind = ?1 AND a.id = ?2
                AND (?3 IS NULL OR n.subject_id = 0 OR n.subject_id = ?3)
                AND n.done_at IS NULL
              ORDER BY n.pinned DESC, n.id DESC",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![kind, anchor_id, subject_id], |r| {
                Ok(NoteRow {
                    id: r.get(0)?,
                    subject_id: r.get(1)?,
                    body: r.get(2)?,
                    created_at: r.get(3)?,
                    done_at: r.get(4)?,
                    pinned: r.get::<_, i64>(5)? != 0,
                    trigger_kind: r.get(6)?,
                    trigger_id: r.get(7)?,
                    trigger_once: r.get::<_, i64>(8)? != 0,
                    anchors: parse_anchors(&r.get::<_, String>(9)?),
                    steps_total: r.get(10)?,
                    steps_done: r.get(11)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    // ---- ★ N4: las PARTES de una nota ----

    /// Las partes de una nota, en el orden que puso quien la escribió.
    pub fn note_steps(&self, note_id: i64) -> AppResult<Vec<NoteStep>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT id, note_id, body, pos, done_at, done_by, trigger_kind, trigger_id, qty
               FROM note_step WHERE note_id = ?1 ORDER BY done_at IS NOT NULL, pos, id",
        )?;
        let rows = stmt
            .query_map([note_id], |r| {
                Ok(NoteStep {
                    id: r.get(0)?,
                    note_id: r.get(1)?,
                    body: r.get(2)?,
                    pos: r.get(3)?,
                    done_at: r.get(4)?,
                    done_by: r.get(5)?,
                    trigger_kind: r.get(6)?,
                    trigger_id: r.get(7)?,
                    qty: r.get(8)?,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Cuántas unidades pide una tarea. 0 = con una vale.
    pub fn note_step_set_qty(&self, id: i64, qty: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "UPDATE note_step SET qty = ?2 WHERE id = ?1",
            rusqlite::params![id, qty.max(0)],
        )?;
        Ok(())
    }

    /// Añade una parte al final. Devuelve su id.
    ///
    /// `type_id` = el objeto del que va la parte, cuando se añade desde el selector de objetos
    /// («los siete que necesito para el proyecto»). Se guarda en `trigger_id` PERO SIN
    /// `trigger_kind`: mientras no exista quien lo vigile, la parte no promete que se vaya a
    /// tachar sola. El día que exista, se activa poniendo el kind — sin migración.
    ///
    /// `kind` dice QUÉ se espera y, con él, `trigger_id` cambia de significado: con `asset` es un
    /// typeID; con `contract`, el personaje que tiene que completarte el contrato. Van juntos a
    /// propósito — un id sin kind es justo lo que hacía que dos disparadores distintos compartieran
    /// espacio de identificadores.
    pub fn note_step_add(
        &self,
        note_id: i64,
        body: &str,
        kind: &str,
        trigger_id: i64,
    ) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let pos: i64 = conn
            .query_row(
                "SELECT COALESCE(MAX(pos), -1) + 1 FROM note_step WHERE note_id = ?1",
                [note_id],
                |r| r.get(0),
            )
            .unwrap_or(0);
        conn.execute(
            "INSERT INTO note_step (note_id, body, pos, trigger_kind, trigger_id)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![note_id, body, pos, kind, trigger_id],
        )?;
        Ok(conn.last_insert_rowid())
    }

    /// Cierra o reabre una parte. `by` dice QUIÉN la cerró («mano» o el disparador): dentro de un
    /// mes, saber si aquello llegó de verdad o si alguien lo dio por bueno es la diferencia entre
    /// un dato y una suposición.
    pub fn note_step_done(&self, id: i64, done: bool, by: &str) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        if done {
            conn.execute(
                "UPDATE note_step SET done_at = ?2, done_by = ?3 WHERE id = ?1",
                rusqlite::params![id, chrono::Utc::now().to_rfc3339(), by],
            )?;
        } else {
            conn.execute(
                "UPDATE note_step SET done_at = NULL, done_by = '' WHERE id = ?1",
                [id],
            )?;
        }
        Ok(())
    }

    pub fn note_step_delete(&self, id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM note_step WHERE id = ?1", [id])?;
        Ok(())
    }

    /// Reescribe el texto y/o las anclas de una nota. `anchors = None` deja las anclas como están.
    pub fn note_update(
        &self,
        id: i64,
        body: &str,
        pinned: bool,
        anchors: Option<&[NoteAnchor]>,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.unchecked_transaction()?;
        tx.execute(
            "UPDATE note SET body = ?1, pinned = ?2, updated_at = ?3 WHERE id = ?4",
            rusqlite::params![body, pinned as i64, now, id],
        )?;
        if let Some(list) = anchors {
            tx.execute(
                "DELETE FROM note_anchor WHERE note_id = ?1",
                rusqlite::params![id],
            )?;
            let mut ins = tx.prepare(
                "INSERT OR IGNORE INTO note_anchor (note_id, kind, id) VALUES (?1, ?2, ?3)",
            )?;
            for a in list {
                ins.execute(rusqlite::params![id, a.kind, a.id])?;
            }
        }
        tx.commit()?;
        Ok(())
    }

    /// Pone (o quita) el disparador. `target_id = 0` lo quita.
    ///
    /// `kind` decide qué es `target_id`:
    /// · `arrive` → el SISTEMA al que llegar (el ancla de la nota, en la ficha del mapa).
    /// · `asset`  → el TIPO que esperas; el sitio sale del ancla `location` de la nota.
    ///
    /// `fired_at` se limpia siempre: cambiar el disparador es pedir que vuelva a vigilar, y dejar
    /// la marca vieja habría hecho que una nota reconfigurada naciera muda.
    pub fn note_set_trigger(
        &self,
        id: i64,
        target_id: i64,
        once: bool,
        kind: &str,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE note SET trigger_kind = ?1, trigger_id = ?2, trigger_once = ?3,
                             fired_at = NULL, updated_at = ?4
              WHERE id = ?5",
            rusqlite::params![
                if target_id != 0 { kind } else { "" },
                target_id,
                once as i64,
                now,
                id
            ],
        )?;
        Ok(())
    }

    /// ★ N2: UN PILOTO ACABA DE LLEGAR A UN SISTEMA. Devuelve las notas que deben saltar, las
    /// marca como disparadas y **cierra sola** las que eran de «una vez».
    ///
    /// `entered_at` es el instante de la LLEGADA en RFC3339. ⚠️ En RFC3339 y no en milisegundos:
    /// la primera versión comparaba `fired_at` (texto) contra un `entered_ms` (entero) y
    /// lexicográficamente `"9001" > "50000"`, así que a partir de cierta hora la nota se quedaba
    /// **muda para siempre** — sin error, sin log, sin nada. Lo cazó la validación en Python antes
    /// de escribir esto. RFC3339 sí se ordena bien como cadena, y todo lo demás de la tabla ya va
    /// en ese formato.
    ///
    /// La diferencia entre los dos modos está entera en el `WHERE`:
    /// · **una vez** → salta si nunca saltó. Al dispararse se cierra, así que no hay vuelta.
    /// · **siempre** → salta si no ha saltado EN ESTA VISITA (`fired_at < entered_at`). Sin esa
    ///   condición, cada sondeo de 30 s repetiría el aviso mientras sigues en el sistema.
    ///
    /// Solo se llama en la TRANSICIÓN (`moved` de `poll_positions`), no en cada sondeo.
    pub fn notes_fire_on_arrival(
        &self,
        character_id: i64,
        system_id: i64,
        entered_at: &str,
    ) -> AppResult<Vec<NoteRow>> {
        let conn = self.conn.lock().unwrap();
        let mut due: Vec<NoteRow> = Vec::new();
        {
            let mut stmt = conn.prepare(
                "SELECT id, subject_id, body, created_at, done_at, pinned
                   FROM note
                  WHERE trigger_kind = 'arrive'
                    AND trigger_id = ?1
                    AND done_at IS NULL
                    AND (subject_id = 0 OR subject_id = ?2)
                    AND (
                         (trigger_once = 1 AND fired_at IS NULL)
                      OR (trigger_once = 0 AND (fired_at IS NULL OR fired_at < ?3))
                    )
                  ORDER BY pinned DESC, id",
            )?;
            let rows = stmt.query_map(
                rusqlite::params![system_id, character_id, entered_at],
                |r| {
                    Ok(NoteRow {
                        id: r.get(0)?,
                        subject_id: r.get(1)?,
                        body: r.get(2)?,
                        created_at: r.get(3)?,
                        done_at: r.get(4)?,
                        pinned: r.get::<_, i64>(5)? != 0,
                        trigger_kind: "arrive".to_string(),
                        trigger_id: system_id,
                        trigger_once: false, // se recalcula abajo si hace falta; el aviso no lo usa
                        anchors: Vec::new(), // el aviso no las necesita; se piden si se abre la nota
                        // El toast solo enseña el texto: contar las partes aquí sería una consulta
                        // por nota en el camino caliente del sondeo de posición, para nada.
                        steps_total: 0,
                        steps_done: 0,
                    })
                },
            )?;
            for r in rows {
                due.push(r?);
            }
        }
        if due.is_empty() {
            return Ok(due);
        }
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.unchecked_transaction()?;
        {
            let mut upd = tx.prepare(
                // El aviso de «una vez» cierra la nota… salvo que la nota sea un PROYECTO.
                // Una nota con tareas termina cuando terminan SUS TAREAS, no cuando salta su
                // aviso: cerrarla la manda a «Hechas» con la mitad del trabajo abierto, y desde
                // fuera eso no se lee como «cumplido», se lee como «me lo ha borrado».
                "UPDATE note
                    SET fired_at = ?1,
                        done_at = CASE
                            WHEN trigger_once = 1
                             AND NOT EXISTS (SELECT 1 FROM note_step s WHERE s.note_id = note.id)
                            THEN ?1 ELSE done_at END,
                        updated_at = ?1
                  WHERE id = ?2",
            )?;
            for n in &due {
                upd.execute(rusqlite::params![now, n.id])?;
            }
        }
        tx.commit()?;
        Ok(due)
    }

    /// ★ N2b: HA LLEGADO ALGO A UN SITIO. «Avisarme cuando lleguen Quake M a Jita.»
    ///
    /// El tipo va en `trigger_id`; **la ubicación sale del ancla `location` de la nota**, mismo
    /// patrón que el disparador de llegada, donde el sistema era el ancla. Una nota sin ese ancla
    /// no salta nunca: el `JOIN` la deja fuera, que es lo correcto —«cuando llegue munición a
    /// cualquier sitio» no es una pregunta que nadie haga.
    ///
    /// **Solo llegadas** (lo llama quien ve un `delta > 0`). Vigilar las salidas se descartó: «se
    /// movió» es una hipótesis y una venta en ese sitio se ve exactamente igual que un robo, así
    /// que avisar de ello sería insinuar algo que el dato no dice.
    ///
    /// Para qué sirve de verdad: **no para la carga que llevas tú** —esa ya sabes cuándo llega—
    /// sino para la que llega SIN TI: un contrato de courier, un alt que transporta, alguien que
    /// te entrega. Ese es el hueco que ninguna otra herramienta cubre.
    pub fn notes_fire_on_asset(
        &self,
        character_id: i64,
        location_id: i64,
        type_id: i64,
    ) -> AppResult<Vec<NoteRow>> {
        let conn = self.conn.lock().unwrap();
        let mut due: Vec<NoteRow> = Vec::new();
        {
            let mut stmt = conn.prepare(
                "SELECT n.id, n.subject_id, n.body, n.created_at, n.done_at, n.pinned,
                        n.trigger_once
                   FROM note n
                   JOIN note_anchor a
                     ON a.note_id = n.id AND a.kind = 'location' AND a.id = ?1
                  WHERE n.trigger_kind = 'asset'
                    AND n.trigger_id = ?2
                    AND n.done_at IS NULL
                    AND (n.subject_id = 0 OR n.subject_id = ?3)
                    AND (n.trigger_once = 0 OR n.fired_at IS NULL)
                  ORDER BY n.pinned DESC, n.id",
            )?;
            let rows = stmt.query_map(
                rusqlite::params![location_id, type_id, character_id],
                |r| {
                    Ok(NoteRow {
                        id: r.get(0)?,
                        subject_id: r.get(1)?,
                        body: r.get(2)?,
                        created_at: r.get(3)?,
                        done_at: r.get(4)?,
                        pinned: r.get::<_, i64>(5)? != 0,
                        trigger_kind: "asset".to_string(),
                        trigger_id: type_id,
                        trigger_once: r.get::<_, i64>(6)? != 0,
                        anchors: Vec::new(),
                        steps_total: 0,
                        steps_done: 0,
                    })
                },
            )?;
            for r in rows {
                due.push(r?);
            }
        }
        if due.is_empty() {
            return Ok(due);
        }
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.unchecked_transaction()?;
        {
            let mut upd = tx.prepare(
                // El aviso de «una vez» cierra la nota… salvo que la nota sea un PROYECTO.
                // Una nota con tareas termina cuando terminan SUS TAREAS, no cuando salta su
                // aviso: cerrarla la manda a «Hechas» con la mitad del trabajo abierto, y desde
                // fuera eso no se lee como «cumplido», se lee como «me lo ha borrado».
                "UPDATE note
                    SET fired_at = ?1,
                        done_at = CASE
                            WHEN trigger_once = 1
                             AND NOT EXISTS (SELECT 1 FROM note_step s WHERE s.note_id = note.id)
                            THEN ?1 ELSE done_at END,
                        updated_at = ?1
                  WHERE id = ?2",
            )?;
            for n in &due {
                upd.execute(rusqlite::params![now, n.id])?;
            }
        }
        tx.commit()?;
        Ok(due)
    }

    /// Reasigna una nota a otro personaje (0 = cualquiera).
    ///
    /// ★ Idea de RoGiz7 (2026-08-11) que cambió lo que significa `subject_id`. Estaba pensado como
    /// AUTORÍA —de quién es la nota—, que es poco interesante. Él lo pidió como **ASIGNACIÓN**:
    /// *«el jugador es dueño de cada personaje y andará de uno a otro; estaría bien poder cambiarlo
    /// por si esa nota se la asigna a otro pj»*. Con nueve personajes eso no es un matiz: «que Vera
    /// compre los cristales cuando atraque en Jita» es una tarea de multibox.
    ///
    /// Y adelanta N2: cuando la nota tenga disparador, `subject_id` dice **de quién** se espera.
    /// Si la nota es de Vera, tiene que saltar cuando llegue VERA, no cuando llegue cualquiera.
    pub fn note_set_subject(&self, id: i64, subject_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE note SET subject_id = ?1, updated_at = ?2 WHERE id = ?3",
            rusqlite::params![subject_id, now, id],
        )?;
        Ok(())
    }

    /// Cierra o reabre una nota. **Cerrar no borra**: lo que te propusiste vale como histórico, y
    /// una nota cerrada por error se recupera; una borrada, no.
    pub fn note_set_done(&self, id: i64, done: bool) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "UPDATE note SET done_at = ?1, updated_at = ?2 WHERE id = ?3",
            rusqlite::params![if done { Some(now.clone()) } else { None }, now, id],
        )?;
        Ok(())
    }

    /// Añade UNA ancla a una nota sin tocar las demás.
    ///
    /// Existe aparte de `note_update` porque aquel REEMPLAZA la lista entera: pegar una nota a un
    /// piloto no debería poder borrarle la ubicación a la que ya estaba pegada. Y es justo el caso
    /// que lo pidió —«esto se lo dejé a Reclutador»—, donde la nota necesita las DOS: el sitio
    /// donde espera que vuelva y la persona que lo tiene.
    pub fn note_add_anchor(&self, note_id: i64, kind: &str, anchor_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT OR IGNORE INTO note_anchor (note_id, kind, id) VALUES (?1, ?2, ?3)",
            rusqlite::params![note_id, kind, anchor_id],
        )?;
        Ok(())
    }

    /// Quita UNA ancla.
    pub fn note_remove_anchor(&self, note_id: i64, kind: &str, anchor_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM note_anchor WHERE note_id = ?1 AND kind = ?2 AND id = ?3",
            rusqlite::params![note_id, kind, anchor_id],
        )?;
        Ok(())
    }

    /// Borra una nota. Sus anclas se van con ella (`ON DELETE CASCADE`, y `foreign_keys` está ON
    /// desde `Db::open` — sin ese pragma quedarían huérfanas en silencio).
    pub fn note_delete(&self, id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute("DELETE FROM note WHERE id = ?1", rusqlite::params![id])?;
        Ok(())
    }
}

/// `"system:30000142,type:34"` → las anclas. Formato interno del `GROUP_CONCAT`, no de nadie más.
fn parse_anchors(s: &str) -> Vec<NoteAnchor> {
    s.split(',')
        .filter(|p| !p.is_empty())
        .filter_map(|p| {
            let (kind, id) = p.split_once(':')?;
            Some(NoteAnchor {
                kind: kind.to_string(),
                id: id.parse().ok()?,
            })
        })
        .collect()
}

// --- INVENTARIO (I1): estado de assets + la película de sus cambios ---
// Ver documentacion/SPEC_INVENTARIO.md. El porqué de las dos tablas y de sus dos granos está
// escrito junto al CREATE TABLE, arriba en este mismo fichero.

/// Una pila de assets tal como la ve Koru, con la ubicación RAÍZ ya resuelta por quien llama
/// (`esi::assets::root_location`). Aquí no se sabe subir por contenedores: eso es cosa de ESI.
#[derive(Debug, Clone)]
pub struct AssetStackIn {
    /// Estación / estructura / sistema. Ya subido por el árbol de contenedores.
    pub location_id: i64,
    /// `item_id` del contenedor o nave que lo contiene; 0 = suelto en el hangar.
    pub container_id: i64,
    pub type_id: i64,
    /// `is_singleton`: montado (no apilable) contra empaquetado. Entra en la clave porque no son
    /// lo mismo ni ocupan lo mismo — un Bestower montado son 260.000 m³ y empaquetado 20.000.
    pub assembled: bool,
    /// `HiSlot0`, `Cargo`, `DroneBay`… vacío si está suelto.
    pub slot: String,
    pub quantity: i64,
    /// `true` = COPIA de blueprint. Viaja hasta aquí porque el `unit_price` del evento se calcula
    /// por typeID, y un BPC comparte typeID con su BPO — sin este dato, a la copia se le congelaría
    /// el precio del original **para siempre** en el histórico. Ver la nota de `AssetItem`.
    pub is_copy: bool,
}

/// Qué hizo una pasada del inventario. Se devuelve en vez de un simple número porque «no escribí
/// nada» tiene TRES motivos muy distintos y confundirlos sería el peor bug posible: no cambió
/// nada / era la primera vez / no me fío de la foto.
#[derive(Debug, Clone, Default, serde::Serialize)]
pub struct AssetSyncResult {
    /// Filas escritas en `asset_event`.
    pub events: i64,
    /// Pilas guardadas como estado.
    pub stacks: i64,
    /// Primera vez de este personaje: se guardó el estado y NO se generó ni un evento.
    pub seeded: bool,
    /// Se ignoró la pasada por no fiarse de la foto. Contiene el motivo.
    pub skipped: Option<String>,
    /// Ubicaciones distintas tocadas por los eventos. Es el número que dice si un montón de
    /// cambios tiene sentido: **un viaje toca DOS sitios** (de dónde salió y a dónde llegó),
    /// por muchos tipos que lleve la nave dentro. Si 50 cambios tocaran 30 ubicaciones, no
    /// habría sido un viaje sino el grano de agregación funcionando mal.
    #[serde(skip)]
    pub locations: std::collections::HashSet<i64>,
    /// LLEGADAS de esta pasada: `(location_id, type_id)` de cada evento con `delta > 0`. Es lo que
    /// alimenta el disparador «avisarme cuando lleguen X aquí» (`notes_fire_on_asset`). Se recoge
    /// aquí y no se vuelve a consultar `asset_event` porque el diff ya sabe qué entró: preguntarlo
    /// otra vez sería releer lo que acabamos de escribir.
    #[serde(skip)]
    pub arrivals: Vec<(i64, i64)>,
}

impl Db {
    /// Graba el inventario de un personaje y, de paso, **la película**: compara la foto nueva con
    /// la última guardada y escribe SOLO los cambios.
    ///
    /// `complete` viene de `esi::assets::fetch_all_assets_checked`. ⚠️ **Es el parámetro más
    /// importante de la función.** Si a la foto le faltó una página, lo que falta parecería
    /// «desapareció» y se escribirían cientos de bajas falsas por un 502 pasajero — un histórico
    /// que inventa desapariciones es peor que no tener histórico. Con `complete = false` no se
    /// toca NADA: ni el estado ni los eventos. La siguiente pasada, con la foto entera, verá el
    /// cambio real de todas formas: no se pierde nada por esperar.
    ///
    /// Devuelve qué se hizo. Nunca falla por «no había nada que hacer».
    pub fn sync_assets(
        &self,
        character_id: i64,
        items: &[AssetStackIn],
        complete: bool,
        prices: &HashMap<i64, f64>,
    ) -> AppResult<AssetSyncResult> {
        let mut out = AssetSyncResult::default();
        if !complete {
            out.skipped = Some("foto incompleta (falló una página de ESI)".to_string());
            return Ok(out);
        }

        // typeIDs de los que HAY alguna copia. Se usa para no congelar un precio de mercado en el
        // evento de un BPC. Es deliberadamente conservador: si de un tipo tienes BPO y BPC a la vez,
        // el evento se graba a 0. Preferimos quedarnos cortos a inventar valor — un número de menos
        // se nota; uno de más se cree.
        let copias: std::collections::HashSet<i64> =
            items.iter().filter(|i| i.is_copy).map(|i| i.type_id).collect();

        // 1) Agregar la foto nueva por la clave FINA. Se hace aquí y no fuera para que exista un
        //    único sitio donde se decide qué es «la misma pila».
        let mut nuevo: HashMap<(i64, i64, i64, bool, String), i64> = HashMap::new();
        for it in items {
            *nuevo
                .entry((
                    it.location_id,
                    it.container_id,
                    it.type_id,
                    it.assembled,
                    it.slot.clone(),
                ))
                .or_insert(0) += it.quantity.max(1);
        }

        let conn = self.conn.lock().unwrap();
        let previas: i64 = conn.query_row(
            "SELECT COUNT(*) FROM asset_stack WHERE character_id = ?1",
            rusqlite::params![character_id],
            |r| r.get(0),
        )?;

        // 2) Salvaguarda del borrado catastrófico. Una foto VACÍA sobre un inventario que existía
        //    es casi siempre un fallo raro de ESI, no un personaje que se quedó sin nada de golpe.
        //    Si de verdad lo vendió todo, la próxima pasada lo confirmará y se registrará entonces;
        //    el coste de equivocarse al revés —borrar el estado y firmar 3.000 desapariciones— no
        //    tiene vuelta atrás.
        if nuevo.is_empty() && previas > 0 {
            out.skipped = Some("la foto llegó vacía y antes había inventario".to_string());
            return Ok(out);
        }

        let tx = conn.unchecked_transaction()?;
        let now = chrono::Utc::now().to_rfc3339();

        // 3) La PRIMERA vez de un personaje no hubo cambios: hubo un primer vistazo. Sembrar en
        //    silencio, como ya hace la Bitácora con los logros — si no, el día que alguien añade su
        //    noveno alt aparecerían 3.000 «apariciones» con la misma marca de tiempo, y esa sería
        //    la primera página de su histórico.
        out.seeded = previas == 0;

        if !out.seeded {
            // 4) El diff, al grano de UBICACIÓN RAÍZ: se suman los contenedores y los slots de un
            //    mismo sitio. Así, mover algo del hangar a un contenedor de esa misma estación deja
            //    el neto en cero y no escribe nada.
            let mut antes: HashMap<(i64, i64, bool), i64> = HashMap::new();
            {
                let mut stmt = tx.prepare(
                    "SELECT location_id, type_id, assembled, SUM(quantity)
                       FROM asset_stack WHERE character_id = ?1
                      GROUP BY location_id, type_id, assembled",
                )?;
                let filas = stmt.query_map(rusqlite::params![character_id], |r| {
                    Ok((
                        r.get::<_, i64>(0)?,
                        r.get::<_, i64>(1)?,
                        r.get::<_, i64>(2)? != 0,
                        r.get::<_, i64>(3)?,
                    ))
                })?;
                for f in filas {
                    let (loc, tid, asm, qty) = f?;
                    antes.insert((loc, tid, asm), qty);
                }
            }
            let mut ahora: HashMap<(i64, i64, bool), i64> = HashMap::new();
            for ((loc, _cont, tid, asm, _slot), qty) in &nuevo {
                *ahora.entry((*loc, *tid, *asm)).or_insert(0) += qty;
            }

            let mut claves: Vec<&(i64, i64, bool)> =
                antes.keys().chain(ahora.keys()).collect();
            claves.sort_unstable();
            claves.dedup();

            let mut ins = tx.prepare(
                "INSERT INTO asset_event
                     (ts, character_id, location_id, type_id, assembled, delta, unit_price)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            )?;
            for k in claves {
                let (loc, tid, asm) = *k;
                let delta = ahora.get(k).copied().unwrap_or(0) - antes.get(k).copied().unwrap_or(0);
                if delta == 0 {
                    continue; // lo más frecuente con diferencia: nada que contar
                }
                ins.execute(rusqlite::params![
                    now,
                    character_id,
                    loc,
                    tid,
                    asm as i64,
                    delta,
                    // Un BPC no se vende en el mercado: su precio de mercado no significa nada y se
                    // graba como 0. Y esto se graba UNA VEZ, congelado — un precio falso aquí
                    // envenena el histórico para siempre.
                    if copias.contains(&tid) {
                        0.0
                    } else {
                        prices.get(&tid).copied().unwrap_or(0.0)
                    },
                ])?;
                out.events += 1;
                out.locations.insert(loc);
                if delta > 0 {
                    // Solo las llegadas: son las que puede estar esperando una nota.
                    out.arrivals.push((loc, tid));
                }
            }
        }

        // 5) El estado se reemplaza ENTERO. Es un espejo de la última foto, no un acumulado: lo
        //    que ya no aparece es que ya no está. Por eso está acotado por lo que tienes y no
        //    crece con el tiempo.
        tx.execute(
            "DELETE FROM asset_stack WHERE character_id = ?1",
            rusqlite::params![character_id],
        )?;
        {
            let mut ins = tx.prepare(
                "INSERT INTO asset_stack
                     (character_id, location_id, container_id, type_id, assembled, slot,
                      quantity, seen_at)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            )?;
            for ((loc, cont, tid, asm, slot), qty) in &nuevo {
                ins.execute(rusqlite::params![
                    character_id,
                    loc,
                    cont,
                    tid,
                    *asm as i64,
                    slot,
                    qty,
                    now,
                ])?;
                out.stacks += 1;
            }
        }

        tx.commit()?;
        Ok(out)
    }

    /// Los últimos cambios de inventario, del más reciente al más antiguo. Es la lectura base de
    /// I2 («qué cambió») y de la que saldrán los movimientos SUGERIDOS: emparejar un negativo con
    /// un positivo del mismo tipo en una ventana corta. Aquí se devuelven los HECHOS tal cual —
    /// el emparejamiento es cosa de quien muestra, y siempre como sugerencia (SPEC §2.1).
    pub fn asset_events_recent(
        &self,
        character_id: Option<i64>,
        limit: i64,
    ) -> AppResult<Vec<(String, i64, i64, i64, bool, i64, f64)>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT ts, character_id, location_id, type_id, assembled, delta, unit_price
               FROM asset_event
              WHERE (?1 IS NULL OR character_id = ?1)
              ORDER BY id DESC LIMIT ?2",
        )?;
        let rows = stmt
            .query_map(rusqlite::params![character_id, limit], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, i64>(2)?,
                    r.get::<_, i64>(3)?,
                    r.get::<_, i64>(4)? != 0,
                    r.get::<_, i64>(5)?,
                    r.get::<_, f64>(6)?,
                ))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// (nº de eventos, fecha del más antiguo) — para que las vistas de I2 puedan escribir
    /// «histórico desde el …» en vez de dibujar una gráfica que insinúa que antes no se movía
    /// nada. Igual que `contracts_span`: el hueco es CEGUERA, no un cero.
    pub fn asset_events_span(
        &self,
        character_id: Option<i64>,
    ) -> AppResult<(i64, Option<String>)> {
        let conn = self.conn.lock().unwrap();
        let r = conn.query_row(
            "SELECT COUNT(*), MIN(ts) FROM asset_event
              WHERE (?1 IS NULL OR character_id = ?1)",
            rusqlite::params![character_id],
            |r| Ok((r.get::<_, i64>(0)?, r.get::<_, Option<String>>(1)?)),
        )?;
        Ok(r)
    }

    // ------------------------- SOCIAL (conversaciones privadas) -------------------------
    // El porqué del modelo está junto al CREATE TABLE, arriba. Las consultas de aquí se probaron
    // LITERALES contra SQLite con el corpus real antes de escribirse (outputs/social_verificar_sql.py).

    /// ¿Este fichero ya se examinó con este mtime? (privado o no — se registra todo para que el
    /// re-escaneo no vuelva a decodificar 49.000 cabeceras).
    pub fn social_file_fresh(&self, file: &str, mtime: i64) -> AppResult<bool> {
        let conn = self.conn.lock().unwrap();
        let r: Option<i64> = conn
            .query_row(
                "SELECT mtime FROM social_file WHERE file = ?1",
                rusqlite::params![file],
                |r| r.get(0),
            )
            .optional()?;
        Ok(r == Some(mtime))
    }

    /// Registra un fichero examinado. Si es privado, va acompañado de `social_ingest_session`.
    pub fn social_mark_file(&self, file: &str, mtime: i64, private: bool) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "INSERT INTO social_file (file, mtime, private, ingested_at)
             VALUES (?1, ?2, ?3, datetime('now'))
             ON CONFLICT(file) DO UPDATE SET mtime = ?2, private = ?3, ingested_at = datetime('now')",
            rusqlite::params![file, mtime, private as i64],
        )?;
        Ok(())
    }

    /// Ingesta una sesión privada entera (fila de sesión + sus mensajes) en UNA transacción.
    /// `INSERT OR IGNORE` en los mensajes = el dedupe de los logs espejo del multibox: los dos
    /// lados comparten UUID y los mensajes comunes chocan en la PK. Devuelve mensajes NUEVOS.
    pub fn social_ingest_session(
        &self,
        channel_uuid: &str,
        file: &str,
        listener: &str,
        listener_id: Option<i64>,
        started_at: i64,
        msgs: &[(i64, String, String)],
    ) -> AppResult<usize> {
        let mut conn = self.conn.lock().unwrap();
        let tx = conn.transaction()?;
        tx.execute(
            "INSERT OR IGNORE INTO social_session
               (channel_uuid, file, listener, listener_id, started_at)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            rusqlite::params![channel_uuid, file, listener, listener_id, started_at],
        )?;
        let mut nuevos = 0usize;
        {
            let mut st = tx.prepare(
                "INSERT OR IGNORE INTO social_message (channel_uuid, ts, author, text)
                 VALUES (?1, ?2, ?3, ?4)",
            )?;
            for (ts, author, text) in msgs {
                nuevos += st.execute(rusqlite::params![channel_uuid, ts, author, text])?;
            }
        }
        tx.commit()?;
        Ok(nuevos)
    }

    /// «Mis» personajes = todo listener conocido (no la lista de altas de Koru, a propósito: un
    /// personaje que ya no está dado de alta sigue siendo tuyo en 2021).
    pub fn social_listeners(&self) -> AppResult<Vec<String>> {
        let conn = self.conn.lock().unwrap();
        let mut st = conn.prepare("SELECT DISTINCT listener FROM social_session")?;
        let rows = st
            .query_map([], |r| r.get::<_, String>(0))?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Por (conversación, autor): mensajes y ventana temporal. La agregación por interlocutor se
    /// hace en Rust (`social::overview`), a propósito: el orden de GROUP_CONCAT de SQLite no está
    /// garantizado y una firma de grupo que a veces sale «A,B» y a veces «B,A» partiría la misma
    /// conversación en dos filas sin que nadie lo viera.
    pub fn social_authors(&self) -> AppResult<Vec<(String, String, i64, i64, i64)>> {
        let conn = self.conn.lock().unwrap();
        let mut st = conn.prepare(
            "SELECT channel_uuid, author, COUNT(*), MIN(ts), MAX(ts)
               FROM social_message
              GROUP BY channel_uuid, author",
        )?;
        let rows = st
            .query_map([], |r| {
                Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    /// Los mensajes de un conjunto de conversaciones, fusionados por tiempo.
    /// `me` = el autor es un listener conocido (uno de tus personajes).
    pub fn social_msgs_for_uuids(&self, uuids: &[String]) -> AppResult<Vec<SocialMsgRow>> {
        if uuids.is_empty() {
            return Ok(Vec::new());
        }
        let conn = self.conn.lock().unwrap();
        // IN dinámico con placeholders — los uuid vienen de la propia BD, pero se ligan igual.
        let holes = std::iter::repeat("?")
            .take(uuids.len())
            .collect::<Vec<_>>()
            .join(",");
        let sql = format!(
            "WITH mios AS (SELECT DISTINCT listener AS name FROM social_session)
             SELECT m.ts, m.author, m.text,
                    CASE WHEN m.author IN (SELECT name FROM mios) THEN 1 ELSE 0 END AS me
               FROM social_message m
              WHERE m.channel_uuid IN ({holes})
              ORDER BY m.ts, m.author"
        );
        let mut st = conn.prepare(&sql)?;
        let rows = st
            .query_map(rusqlite::params_from_iter(uuids.iter()), |r| {
                Ok(SocialMsgRow {
                    ts: r.get(0)?,
                    author: r.get(1)?,
                    text: r.get(2)?,
                    me: r.get::<_, i64>(3)? != 0,
                })
            })?
            .collect::<Result<Vec<_>, _>>()?;
        Ok(rows)
    }

    // ---- FICHA DE PILOTO: los dos lados que necesitan SQL propio ----
    // La ficha es un JOIN sobre lo que ya se guarda; estas dos consultas se validaron
    // literales contra SQLite antes de escribirse aquí (método de la casa).

    /// Social de UNA persona, por NOMBRE (los chatlogs no traen id): mensajes de AMBOS lados
    /// en las conversaciones donde habla, nº de conversaciones, y primer/último ts.
    /// COLLATE NOCASE a propósito: el autor viene del cuerpo del log y el juego no garantiza
    /// la capitalización entre años.
    pub fn ficha_social(&self, name: &str) -> (i64, i64, Option<i64>, Option<i64>) {
        let conn = self.conn.lock().unwrap();
        conn.query_row(
            "SELECT COUNT(*), COUNT(DISTINCT channel_uuid), MIN(ts), MAX(ts)
             FROM social_message
             WHERE channel_uuid IN (SELECT DISTINCT channel_uuid FROM social_message
                                     WHERE author = ?1 COLLATE NOCASE)",
            rusqlite::params![name],
            |r| {
                Ok((
                    r.get::<_, i64>(0)?,
                    r.get::<_, i64>(1)?,
                    r.get::<_, Option<i64>>(2)?,
                    r.get::<_, Option<i64>>(3)?,
                ))
            },
        )
        .unwrap_or((0, 0, None, None))
    }

    /// Tramos de presencia de UNA persona en tus ops grabadas: (first_seen, last_seen,
    /// present, started_at de la op, fin de la op). `ticks > 0` como en las medallas de
    /// Mando: una op que no vio nada no cuenta. Los minutos se calculan en el llamante
    /// (las fechas RFC3339 no se restan en SQL sin sustos de formato).
    pub fn ficha_flotas_rows(
        &self,
        character_id: i64,
    ) -> Vec<(String, String, bool, String, Option<String>)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT s.first_seen, s.last_seen, s.present, o.started_at,
                    COALESCE(o.ended_at, o.last_tick)
             FROM fleet_member_state s JOIN fleet_op o ON o.op_id = s.op_id
             WHERE s.character_id = ?1 AND o.ticks > 0
             ORDER BY o.started_at ASC",
        ) {
            if let Ok(rows) = st.query_map(rusqlite::params![character_id], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)? != 0,
                    r.get::<_, String>(3)?,
                    r.get::<_, Option<String>>(4)?,
                ))
            }) {
                for row in rows.flatten() {
                    out.push(row);
                }
            }
        }
        out
    }

    /// Naves con las que se le ha visto en tus ops (join + reships; dock/move no son nave
    /// nueva): (ship_type_id, veces), top 6.
    pub fn ficha_flotas_naves(&self, character_id: i64) -> Vec<(i64, i64)> {
        let conn = self.conn.lock().unwrap();
        let mut out = Vec::new();
        if let Ok(mut st) = conn.prepare(
            "SELECT ship_type_id, COUNT(*) FROM fleet_member_event
             WHERE character_id = ?1 AND ship_type_id IS NOT NULL AND kind IN ('join','ship')
             GROUP BY 1 ORDER BY 2 DESC LIMIT 6",
        ) {
            if let Ok(rows) = st
                .query_map(rusqlite::params![character_id], |r| {
                    Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?))
                })
            {
                for row in rows.flatten() {
                    out.push(row);
                }
            }
        }
        out
    }
}

/// Resumen de una grabación de flota, para la lista del visor de ops.
#[derive(Debug, serde::Serialize)]
pub struct FleetOpSummary {
    pub op_id: i64,
    pub fleet_id: i64,
    pub boss_id: i64,
    pub name: Option<String>,
    pub started_at: String,
    /// None = grabándose ahora mismo.
    pub ended_at: Option<String>,
    pub last_tick: Option<String>,
    pub ticks: i64,
    pub members: i64,
    pub systems: i64,
    pub events: i64,
}

/// Un evento de la película de una op (estado NUEVO tras el cambio).
#[derive(Debug, serde::Serialize)]
pub struct FleetEventRow {
    pub at: String,
    pub character_id: i64,
    pub kind: String,
    pub ship_type_id: Option<i64>,
    pub system_id: Option<i64>,
    pub station_id: Option<i64>,
    pub wing_id: Option<i64>,
    pub squad_id: Option<i64>,
}

/// Un mensaje del hilo de Social. `me` = lo escribió uno de tus personajes.
#[derive(Debug, serde::Serialize)]
pub struct SocialMsgRow {
    pub ts: i64,
    pub author: String,
    pub text: String,
    pub me: bool,
}

// ---- ★ PLANES DE ESTUDIO GUARDADOS ----

/// La foto de UN piloto frente a UN plan: dónde estaba el día que se guardó (o el día que se
/// puso el contador a cero). El «cuánto le queda hoy» NO está aquí — eso se calcula en vivo.
#[derive(Debug, Clone, serde::Serialize)]
pub struct SkillPlanTarget {
    pub character_id: i64,
    pub based_at: String,
    pub sp_left: i64,
    /// `None` = aquel día no entrenaba nada: no había tiempo que calcular. El avance se mide en
    /// SP, que es una resta y no depende del ritmo.
    pub min_left: Option<f64>,
    pub rate_sp_min: Option<f64>,
    /// `true` = se lo has puesto a él. Es la decisión, no el permiso para medirle el avance.
    pub assigned: bool,
}

/// La foto de un piloto tal como la manda el frontend al guardar un plan (o al re-basar).
#[derive(Debug, Clone, serde::Deserialize)]
pub struct SkillPlanBaseline {
    pub character_id: i64,
    pub sp_left: i64,
    pub min_left: Option<f64>,
    pub rate_sp_min: Option<f64>,
}

/// Un plan guardado. El `body` es el pegado CRUDO: se reparsea al abrirlo, nunca se guarda parseado.
#[derive(Debug, Clone, serde::Serialize)]
pub struct SkillPlanRow {
    pub plan_id: i64,
    pub name: String,
    pub body: String,
    pub created_at: String,
    pub updated_at: String,
    /// Una foto por piloto, la de cuando se guardó. Vacío solo si el guardado se hizo sin
    /// estados de ESI delante: entonces no hay referencia y la pantalla lo dice.
    pub targets: Vec<SkillPlanTarget>,
}

impl Db {
    /// Guarda un plan nuevo y retrata a TODOS los pilotos de golpe. Devuelve el id.
    ///
    /// Las fotos van en la MISMA transacción que el plan: un plan guardado a medias —con seis
    /// pilotos retratados y tres no— daría un avance que parecería real y no lo sería.
    pub fn skill_plan_create(
        &self,
        name: &str,
        body: &str,
        baselines: &[SkillPlanBaseline],
    ) -> AppResult<i64> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.unchecked_transaction()?;
        tx.execute(
            "INSERT INTO skill_plan (name, body, created_at, updated_at) VALUES (?1, ?2, ?3, ?3)",
            rusqlite::params![name, body, now],
        )?;
        let id = tx.last_insert_rowid();
        {
            let mut ins = tx.prepare(
                "INSERT INTO skill_plan_target
                     (plan_id, character_id, based_at, sp_left, min_left, rate_sp_min)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            )?;
            for b in baselines {
                ins.execute(rusqlite::params![
                    id,
                    b.character_id,
                    now,
                    b.sp_left,
                    b.min_left,
                    b.rate_sp_min
                ])?;
            }
        }
        tx.commit()?;
        Ok(id)
    }

    /// Todos los planes con la foto de cada piloto.
    ///
    /// LEFT JOIN a propósito: con INNER, un plan sin ninguna foto **desaparecería de la lista** —
    /// el usuario lo daría por perdido y no habría error que mirar.
    pub fn skill_plan_list(&self) -> AppResult<Vec<SkillPlanRow>> {
        let conn = self.conn.lock().unwrap();
        let mut stmt = conn.prepare(
            "SELECT p.plan_id, p.name, p.body, p.created_at, p.updated_at,
                    t.character_id, t.based_at, t.sp_left, t.min_left, t.rate_sp_min, t.assigned
               FROM skill_plan p
               LEFT JOIN skill_plan_target t ON t.plan_id = p.plan_id
              ORDER BY p.updated_at DESC, p.plan_id DESC, t.min_left",
        )?;
        let mut out: Vec<SkillPlanRow> = Vec::new();
        let mut rows = stmt.query([])?;
        while let Some(r) = rows.next()? {
            let plan_id: i64 = r.get(0)?;
            if out.last().map(|p| p.plan_id) != Some(plan_id) {
                out.push(SkillPlanRow {
                    plan_id,
                    name: r.get(1)?,
                    body: r.get(2)?,
                    created_at: r.get(3)?,
                    updated_at: r.get(4)?,
                    targets: Vec::new(),
                });
            }
            // Con LEFT JOIN, un plan sin fotos trae la mitad derecha a NULL: eso NO es una fila.
            if let Some(character_id) = r.get::<_, Option<i64>>(5)? {
                out.last_mut().unwrap().targets.push(SkillPlanTarget {
                    character_id,
                    based_at: r.get(6)?,
                    sp_left: r.get(7)?,
                    min_left: r.get(8)?,
                    rate_sp_min: r.get(9)?,
                    assigned: r.get::<_, i64>(10)? != 0,
                });
            }
        }
        Ok(out)
    }

    /// Cambia el nombre o el texto de un plan.
    ///
    /// ⚠️ Si cambia el BODY, los anclajes se quedan: su foto sigue siendo verdad sobre lo que
    /// aquel plan pedía aquel día. Pero el avance contra ella deja de ser comparable, así que
    /// quien llama debe avisarlo en pantalla — aquí no se borra nada a espaldas de nadie.
    pub fn skill_plan_update(&self, plan_id: i64, name: &str, body: Option<&str>) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        match body {
            Some(b) => conn.execute(
                "UPDATE skill_plan SET name = ?2, body = ?3, updated_at = ?4 WHERE plan_id = ?1",
                rusqlite::params![plan_id, name, b, now],
            )?,
            None => conn.execute(
                "UPDATE skill_plan SET name = ?2, updated_at = ?3 WHERE plan_id = ?1",
                rusqlite::params![plan_id, name, now],
            )?,
        };
        Ok(())
    }

    /// Borra un plan. Sus anclajes se van con él (`ON DELETE CASCADE`, y `foreign_keys` está ON
    /// desde `Db::open` — sin ese pragma quedarían huérfanos en silencio).
    pub fn skill_plan_delete(&self, plan_id: i64) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        conn.execute(
            "DELETE FROM skill_plan WHERE plan_id = ?1",
            rusqlite::params![plan_id],
        )?;
        Ok(())
    }

    /// Pone (o repone) la foto de UN piloto: «el contador de este empieza HOY».
    ///
    /// Sirve para dos casos que son el mismo movimiento:
    ///   · un piloto que no existía cuando se guardó el plan y por tanto no tiene referencia;
    ///   · re-basar a propósito («esto ya no me vale, empiezo de nuevo desde aquí»).
    ///
    /// UPSERT, y **`assigned` se conserva** (`excluded` no lo toca): re-basar es cambiar el punto
    /// de partida, no renunciar a que el plan sea suyo. Y una fila por intento dejaría el avance
    /// contando desde una foto vieja que nadie recuerda haber sacado.
    pub fn skill_plan_set_baseline(
        &self,
        plan_id: i64,
        b: &SkillPlanBaseline,
    ) -> AppResult<()> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        conn.execute(
            "INSERT INTO skill_plan_target
                 (plan_id, character_id, based_at, sp_left, min_left, rate_sp_min)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)
             ON CONFLICT(plan_id, character_id) DO UPDATE SET
                 based_at    = excluded.based_at,
                 sp_left     = excluded.sp_left,
                 min_left    = excluded.min_left,
                 rate_sp_min = excluded.rate_sp_min",
            rusqlite::params![
                plan_id,
                b.character_id,
                now,
                b.sp_left,
                b.min_left,
                b.rate_sp_min
            ],
        )?;
        Ok(())
    }

    /// Marca o desmarca «este plan se lo he puesto a este piloto».
    ///
    /// ⚠️ Solo toca la marca: **la foto no se borra al desasignar**. Si se borrase, quitar y
    /// volver a poner la marca reiniciaría el avance en silencio, y nadie relacionaría un clic
    /// en una estrella con haber perdido tres meses de referencia.
    ///
    /// Devuelve `false` si ese piloto no tenía fila (nunca se le retrató para este plan): la
    /// marca NO se ha puesto. Se devuelve en vez de tragárselo porque un `UPDATE` que no
    /// encuentra fila no falla — se queda tan tranquilo, y la estrella no se encendería sin que
    /// hubiera nada que mirar. Quien llama debe retratar primero.
    pub fn skill_plan_set_assigned(
        &self,
        plan_id: i64,
        character_id: i64,
        assigned: bool,
    ) -> AppResult<bool> {
        let conn = self.conn.lock().unwrap();
        let n = conn.execute(
            "UPDATE skill_plan_target SET assigned = ?3
              WHERE plan_id = ?1 AND character_id = ?2",
            rusqlite::params![plan_id, character_id, assigned as i64],
        )?;
        Ok(n > 0)
    }

    /// ★★ EL OBSERVADOR DE ESTUDIOS. Mira lo que tiene un piloto y anota lo que ha APRENDIDO
    /// desde la última vez. Es lo único que puede dar fechas a un dominio de Estudios.
    ///
    /// `niveles` = `(skill_id, trained_level, sp)` de `/skills`. Se usa **`trained_skill_level`**
    /// y no `active`: lo que se aprendió, se aprendió — el nivel activo puede bajar por causas
    /// ajenas al estudio, y eso no es desaprender.
    /// `cola` = `(skill_id, finished_level, finish_date)` de `/skillqueue`.
    ///
    /// LA SIEMBRA (primera vez que se ve a un piloto) **no genera ni un aprendizaje**. Todo lo que
    /// ya tenía se registra como conocido y punto: fechar hoy los 400 niveles de un personaje de
    /// 2008 sería inventarle una biografía entera, y además llenaría la Bitácora de medallas
    /// falsas de golpe. Mismo criterio que la siembra del inventario.
    pub fn skills_observe(
        &self,
        character_id: i64,
        niveles: &[(i64, i64, i64)],
        cola: &[(i64, i64, String)],
    ) -> AppResult<SkillWatchResult> {
        let conn = self.conn.lock().unwrap();
        let now = chrono::Utc::now().to_rfc3339();
        let tx = conn.unchecked_transaction()?;

        // Las promesas se anotan SIEMPRE, incluso en la siembra: la cola de hoy es lo que fechará
        // con precisión lo que termine mañana, y sin guardarla ahora esa fecha se pierde.
        {
            let mut ins = tx.prepare(
                "INSERT INTO skill_promise (character_id, skill_id, finished_level, finish_date, seen_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(character_id, skill_id, finished_level) DO UPDATE SET
                     finish_date = excluded.finish_date, seen_at = excluded.seen_at",
            )?;
            for (sid, lvl, fd) in cola {
                ins.execute(rusqlite::params![character_id, sid, lvl, fd, now])?;
            }
        }

        let sembrado: Option<String> = tx
            .query_row(
                "SELECT seeded_at FROM skill_watch WHERE character_id = ?1",
                [character_id],
                |r| r.get(0),
            )
            .optional()?;

        if sembrado.is_none() {
            {
                let mut ins = tx.prepare(
                    "INSERT OR REPLACE INTO skill_seen (character_id, skill_id, level, sp, seen_at)
                     VALUES (?1, ?2, ?3, ?4, ?5)",
                )?;
                for (sid, lvl, sp) in niveles {
                    ins.execute(rusqlite::params![character_id, sid, lvl, sp, now])?;
                }
            }
            tx.execute(
                "INSERT INTO skill_watch (character_id, seeded_at) VALUES (?1, ?2)",
                rusqlite::params![character_id, now],
            )?;
            tx.commit()?;
            return Ok(SkillWatchResult {
                seeded: true,
                known: niveles.len() as i64,
                learned: 0,
            });
        }
        let seeded_at = sembrado.unwrap();

        // ★ El borde inferior de la ventana para una skill NUEVA es el ÚLTIMO SYNC de este piloto,
        // no el día de la siembra: si no estaba entonces, apareció después. Con dos meses
        // observando, la diferencia es decir «entre ayer y hoy» en lugar de «en algún momento de
        // los últimos dos meses». Se lee ANTES de tocar `skill_seen`, que es lo que se va a pisar.
        let ultimo: String = tx
            .query_row(
                "SELECT MAX(seen_at) FROM skill_seen WHERE character_id = ?1",
                [character_id],
                |r| r.get::<_, Option<String>>(0),
            )
            .optional()?
            .flatten()
            .unwrap_or(seeded_at);

        let mut learned = 0i64;
        {
            let mut q_prev = tx.prepare(
                "SELECT level, seen_at FROM skill_seen WHERE character_id = ?1 AND skill_id = ?2",
            )?;
            let mut q_prom = tx.prepare(
                "SELECT finish_date FROM skill_promise
                  WHERE character_id = ?1 AND skill_id = ?2 AND finished_level = ?3
                    AND finish_date <= ?4 AND finish_date >= ?5",
            )?;
            let mut ins_learn = tx.prepare(
                "INSERT OR IGNORE INTO skill_learned
                     (character_id, skill_id, level, at, exact, desde, hasta)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            )?;
            let mut ins_seen = tx.prepare(
                "INSERT INTO skill_seen (character_id, skill_id, level, sp, seen_at)
                 VALUES (?1, ?2, ?3, ?4, ?5)
                 ON CONFLICT(character_id, skill_id) DO UPDATE SET
                     level = excluded.level, sp = excluded.sp, seen_at = excluded.seen_at",
            )?;
            for (sid, lvl, sp) in niveles {
                let prev: Option<(i64, String)> = q_prev
                    .query_row(rusqlite::params![character_id, sid], |r| {
                        Ok((r.get(0)?, r.get(1)?))
                    })
                    .optional()?;
                let (antes, desde) = match prev {
                    Some((l, s)) => (l, s),
                    None => (0, ultimo.clone()),
                };
                // Un nivel que BAJA no escribe nada: no se desaprende, así que si ocurre es un
                // dato raro de ESI y lo último que hay que hacer es apuntarlo como un logro.
                for n in (antes + 1)..=*lvl {
                    let exacta: Option<String> = q_prom
                        .query_row(rusqlite::params![character_id, sid, n, now, desde], |r| {
                            r.get(0)
                        })
                        .optional()?;
                    let (at, ex, d, h) = match exacta {
                        Some(fd) => (fd, 1i64, None, None),
                        None => (now.clone(), 0i64, Some(desde.clone()), Some(now.clone())),
                    };
                    learned +=
                        ins_learn.execute(rusqlite::params![character_id, sid, n, at, ex, d, h])?
                            as i64;
                }
                ins_seen.execute(rusqlite::params![character_id, sid, lvl, sp, now])?;
            }
        }
        tx.commit()?;
        Ok(SkillWatchResult {
            seeded: false,
            known: niveles.len() as i64,
            learned,
        })
    }
}

/// Qué hizo el observador en una pasada. `seeded` = era la primera vez que se veía a ese piloto,
/// así que el histórico de estudios de ese personaje empieza HOY y antes de hoy no hay nada.
#[derive(Debug, Clone, serde::Serialize)]
pub struct SkillWatchResult {
    pub seeded: bool,
    pub known: i64,
    pub learned: i64,
}

#[cfg(test)]
mod tests_saneo_wallet {
    use super::*;

    /// El saneo del arranque usa su índice (con el SQLite de verdad de Koru, no el de una consola) y
    /// borra lo que debe: la gemela del CSV de una fila de ESI, y no la que difiere en un céntimo.
    /// Sin el índice tardaba ~7 s por arranque en una base real: si alguien cambia la expresión de la
    /// sentencia o la del índice, el plan deja de usarlo y esto falla.
    #[test]
    fn saneo_del_wallet_usa_su_indice() {
        let tmp = std::env::temp_dir().join(format!("koru-saneo-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let ruta = tmp.join("koru.db");
        {
            let db = Db::open(ruta.clone()).unwrap();
            let c = db.conn.lock().unwrap();
            let plan: Vec<String> = c
                .prepare(&format!("EXPLAIN QUERY PLAN {SANEO_WALLET}"))
                .unwrap()
                .query_map([], |r| r.get::<_, String>(3))
                .unwrap()
                .collect::<Result<_, _>>()
                .unwrap();
            assert!(plan.iter().any(|p| p.contains("idx_wj_saneo")), "el saneo no usa su índice: {plan:?}");
            // Una fila de ESI, su gemela del CSV y una casi gemela (un céntimo).
            for (id, amount) in [(10i64, 100.0f64), (-1, 100.0), (-2, 100.01)] {
                c.execute(
                    "INSERT INTO wallet_journal (id, character_id, date, ref_type, amount) VALUES (?1, 7, '2026-11-28T10:00:00Z', 'bounty_prizes', ?2)",
                    rusqlite::params![id, amount],
                )
                .unwrap();
            }
        }
        // El saneo corre al ABRIR: se reabre como un arranque.
        let db = Db::open(ruta).unwrap();
        let quedan: Vec<i64> = db
            .conn
            .lock()
            .unwrap()
            .prepare("SELECT id FROM wallet_journal ORDER BY id")
            .unwrap()
            .query_map([], |r| r.get(0))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(quedan, vec![-2, 10], "se va la gemela; la de ESI y la casi gemela se quedan");
        drop(db);
        let _ = std::fs::remove_dir_all(&tmp);
    }
}

#[cfg(test)]
mod tests_relleno_killmails {
    use super::*;

    /// El relleno usa el índice parcial (con el SQLite de Koru) y rellena lo que debe: un killmail
    /// con su JSON y sin víctima la tiene al reabrir; uno que ya la tenía no se toca.
    #[test]
    fn relleno_de_killmails_usa_su_indice() {
        let tmp = std::env::temp_dir().join(format!("koru-km-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let ruta = tmp.join("koru.db");
        {
            let db = Db::open(ruta.clone()).unwrap();
            let c = db.conn.lock().unwrap();
            let plan: Vec<String> = c
                .prepare(&format!("EXPLAIN QUERY PLAN {RELLENO_KILLMAILS}"))
                .unwrap()
                .query_map([], |r| r.get::<_, String>(3))
                .unwrap()
                .collect::<Result<_, _>>()
                .unwrap();
            assert!(plan.iter().any(|p| p.contains("idx_km_sin_victima")), "el relleno no usa su índice: {plan:?}");
            let raw = r#"{"victim":{"character_id":11,"corporation_id":22}}"#;
            c.execute("INSERT INTO killmails (killmail_id, character_id, raw) VALUES (1, 7, ?1)", [raw]).unwrap();
            c.execute(
                "INSERT INTO killmails (killmail_id, character_id, raw, victim_character_id, victim_corporation_id) VALUES (2, 7, ?1, 5, 6)",
                [raw],
            )
            .unwrap();
        }
        let db = Db::open(ruta).unwrap();
        let v: Vec<(i64, Option<i64>, Option<i64>)> = db
            .conn
            .lock()
            .unwrap()
            .prepare("SELECT killmail_id, victim_character_id, victim_corporation_id FROM killmails ORDER BY killmail_id")
            .unwrap()
            .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .unwrap()
            .collect::<Result<_, _>>()
            .unwrap();
        assert_eq!(v, vec![(1, Some(11), Some(22)), (2, Some(5), Some(6))], "se rellena la que falta; la otra, intacta");
        drop(db);
        let _ = std::fs::remove_dir_all(&tmp);
    }
}

#[cfg(test)]
mod medir_sobre_copia {
    use super::*;

    /// ⏱ SOLO A MANO y sobre una COPIA de la base (nunca la real: `bitacora` escribe desbloqueos).
    /// Ignorado por defecto. Cronometra las funciones que retenían el candado al arrancar, con el
    /// SQLite de Koru (medido el 28-11: `bitacora` ~700 ms y `bitacora_series` ~660 ms, casi todo en
    /// la serie negra; tras su arreglo, ~190 y ~146):
    ///     KORU_COPIA_BD=<copia> cargo test --release medir_sobre_copia -- --ignored --nocapture
    /// Solo imprime nombres de función y milisegundos.
    #[test]
    #[ignore]
    fn cronometrar_agregados_del_arranque() {
        let Ok(ruta) = std::env::var("KORU_COPIA_BD") else {
            panic!("falta KORU_COPIA_BD: la ruta de una COPIA de la base");
        };
        let db = Db::open(PathBuf::from(ruta)).unwrap();
        // Con KORU_VOLCAR=<carpeta>, deja lo que devuelven en JSON: para comparar antes y después de
        // tocar una de estas funciones (la prueba de mismo resultado del 28-11).
        if let Ok(dir) = std::env::var("KORU_VOLCAR") {
            std::fs::write(format!("{dir}/bitacora.json"), serde_json::to_string(&db.bitacora(None).unwrap()).unwrap()).unwrap();
            std::fs::write(format!("{dir}/bitacora_series.json"), serde_json::to_string(&db.bitacora_series(None).unwrap()).unwrap()).unwrap();
        }
        for vuelta in 1..=3 {
            let t = std::time::Instant::now();
            let _ = db.bitacora(None).unwrap();
            let a = t.elapsed().as_secs_f64() * 1000.0;
            let t = std::time::Instant::now();
            let _ = db.bitacora_series(None).unwrap();
            let b = t.elapsed().as_secs_f64() * 1000.0;
            let t = std::time::Instant::now();
            let _ = db.pvp_stats_global().unwrap();
            let c = t.elapsed().as_secs_f64() * 1000.0;
            println!("vuelta {vuelta}: bitacora {a:.0} ms · bitacora_series {b:.0} ms · pvp_stats_global {c:.0} ms");
        }
    }
}

#[cfg(test)]
mod tests_caducar_escalaciones {
    use super::*;

    fn bd(nombre: &str) -> (std::path::PathBuf, Db) {
        let tmp = std::env::temp_dir().join(format!("koru-cad-{nombre}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&tmp);
        std::fs::create_dir_all(&tmp).unwrap();
        let db = Db::open(tmp.join("koru.db")).unwrap();
        // Sin espera: si alguien pide escribir con la BD cogida por otro, que falle YA, que es justo
        // lo que se mira aquí (con los 5 s de rusqlite el test tardaría 5 s en decir lo mismo).
        db.conn.lock().unwrap().busy_timeout(std::time::Duration::ZERO).unwrap();
        (tmp, db)
    }

    fn meter(db: &Db, modo: &str, estado: &str, caduca: &str) -> i64 {
        let c = db.conn.lock().unwrap();
        c.execute(
            "INSERT INTO escalaciones (modo, estado, abierta_at, caduca_at) VALUES (?1, ?2, '2000-01-01T00:00:00+00:00', ?3)",
            [modo, estado, caduca],
        )
        .unwrap();
        c.last_insert_rowid()
    }

    /// ★ Sin nada vencido, NO pide el bloqueo de escritura: con otra conexión escribiendo (y sin
    /// espera), la de antes fallaba con «database is locked»; esta solo lee y contesta 0.
    #[test]
    fn sin_nada_vencido_no_escribe() {
        let (tmp, db) = bd("sin");
        meter(&db, "propia", "pendiente", "2999-01-01T00:00:00+00:00"); // aún no caduca
        meter(&db, "venta", "en_venta", "2000-01-02T00:00:00+00:00"); // vencida, pero vendida
        meter(&db, "propia", "hecha", "2000-01-02T00:00:00+00:00"); // vencida, pero cerrada
        let otra = rusqlite::Connection::open(tmp.join("koru.db")).unwrap();
        otra.execute_batch("BEGIN IMMEDIATE").unwrap();
        let r = db.escalaciones_caducar();
        otra.execute_batch("ROLLBACK").unwrap();
        assert_eq!(r.unwrap(), 0, "sin nada que caducar no hay que pedir escritura");
        drop(otra);
        drop(db);
        let _ = std::fs::remove_dir_all(&tmp);
    }

    /// Con algo vencido SÍ escribe (la lectura no esconde la escritura que toca): con la BD cogida
    /// por otro, falla y se ve; soltada, marca solo la propia pendiente vencida, con su hora de cierre.
    #[test]
    fn con_algo_vencido_marca_solo_esa() {
        let (tmp, db) = bd("con");
        let futura = meter(&db, "propia", "pendiente", "2999-01-01T00:00:00+00:00");
        let vencida = meter(&db, "propia", "pendiente", "2000-01-02T00:00:00+00:00");
        let vendida = meter(&db, "venta", "en_venta", "2000-01-02T00:00:00+00:00");
        let otra = rusqlite::Connection::open(tmp.join("koru.db")).unwrap();
        otra.execute_batch("BEGIN IMMEDIATE").unwrap();
        assert!(db.escalaciones_caducar().is_err(), "con una vencida tiene que intentar escribir");
        otra.execute_batch("ROLLBACK").unwrap();
        drop(otra);
        assert_eq!(db.escalaciones_caducar().unwrap(), 1);
        let estado = |id: i64| -> (String, Option<String>) {
            db.conn
                .lock()
                .unwrap()
                .query_row("SELECT estado, cerrada_at FROM escalaciones WHERE id = ?1", [id], |r| Ok((r.get(0)?, r.get(1)?)))
                .unwrap()
        };
        assert_eq!(estado(vencida), ("caducada".into(), Some("2000-01-02T00:00:00+00:00".into())));
        assert_eq!(estado(futura).0, "pendiente");
        assert_eq!(estado(vendida).0, "en_venta");
        assert_eq!(db.escalaciones_caducar().unwrap(), 0, "la segunda vez ya no queda nada");
        drop(db);
        let _ = std::fs::remove_dir_all(&tmp);
    }
}
