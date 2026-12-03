//! Industria: jobs del personaje + mining ledger. Lectura en vivo (cacheada).

use super::EsiClient;
use crate::db::{Db, NameCount};
use crate::error::{AppError, AppResult};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;

/* ---------- Industry jobs ---------- */

/// Un trabajo de industria tal como lo da ESI.
///
/// Hasta hoy solo se leían siete campos porque la vista era «qué tengo en el horno» y nada más.
/// Los que faltaban son justo los del DINERO: `cost` (lo que costó instalarlo), `successful_runs`
/// (cuántas salieron bien en una invención) y `probability`. Sin ellos se puede decir que
/// fabricaste algo, pero no si te salió a cuenta — que es todo F3.
#[derive(Debug, Clone, Deserialize)]
pub struct JobRaw {
    pub job_id: i64,
    #[serde(default)]
    pub installer_id: Option<i64>,
    #[serde(default)]
    pub facility_id: Option<i64>,
    #[serde(default)]
    pub station_id: Option<i64>,
    #[serde(default)]
    pub activity_id: i64,
    #[serde(default)]
    pub blueprint_id: Option<i64>,
    #[serde(default)]
    pub blueprint_type_id: i64,
    #[serde(default)]
    pub blueprint_location_id: Option<i64>,
    #[serde(default)]
    pub output_location_id: Option<i64>,
    #[serde(default)]
    pub product_type_id: Option<i64>,
    #[serde(default)]
    pub runs: i64,
    #[serde(default)]
    pub licensed_runs: Option<i64>,
    #[serde(default)]
    pub successful_runs: Option<i64>,
    #[serde(default)]
    pub probability: Option<f64>,
    #[serde(default)]
    pub cost: Option<f64>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(default)]
    pub duration: Option<i64>,
    #[serde(default)]
    pub start_date: Option<String>,
    #[serde(default)]
    pub end_date: Option<String>,
    #[serde(default)]
    pub pause_date: Option<String>,
    #[serde(default)]
    pub completed_date: Option<String>,
    #[serde(default)]
    pub completed_character_id: Option<i64>,
}

/// Un trabajo se considera TERMINADO cuando ya no puede dar más producto.
/// `ready` NO entra: el job acabó su tiempo pero el producto sigue sin entregar, y en la vista
/// «qué tengo en el horno» es precisamente lo que hay que ir a recoger.
pub fn job_is_finished(status: Option<&str>) -> bool {
    matches!(status, Some("delivered") | Some("cancelled") | Some("reverted"))
}

/// Nombre legible de la actividad de industria.
pub fn activity_name(id: i64) -> &'static str {
    match id {
        1 => "Manufacturing",
        3 => "Research TE",
        4 => "Research ME",
        5 => "Copying",
        7 => "Reverse Engineering",
        8 => "Invention",
        9 => "Reactions",
        _ => "Otra",
    }
}

/// Descarga los trabajos de industria **incluyendo los completados** y los GUARDA.
///
/// ⚠️ `include_completed=true` no es un detalle: con `false` ESI solo devuelve los activos, que es
/// lo que se pedía hasta hoy, y así el histórico era imposible. Con `true` ESI mira **90 días
/// atrás y ni uno más**, así que todo lo que no se guarde en esa ventana se pierde para siempre
/// — de ahí que esto viva en el `auto_sync` y no solo al abrir la sección.
///
/// Devuelve la lista completa (activos y terminados) para que quien la llame filtre lo que
/// quiera enseñar; los `delivered` que ya estaban guardados se reescriben iguales, que es gratis.
pub async fn sync_jobs(
    esi: &EsiClient,
    db: &Db,
    character_id: i64,
    token: &str,
) -> AppResult<Vec<JobRaw>> {
    let path = format!("/characters/{character_id}/industry/jobs/?include_completed=true");
    let jobs = match esi
        .get_cached::<Vec<JobRaw>>(db, character_id, &path, Some(token))
        .await
    {
        Ok(v) => v,
        Err(AppError::NotFound) => Vec::new(),
        Err(e) => return Err(e),
    };
    for j in &jobs {
        db.upsert_industry_job(
            character_id,
            j.job_id,
            j.installer_id,
            j.facility_id,
            j.station_id,
            j.activity_id,
            j.blueprint_id,
            j.blueprint_type_id,
            j.blueprint_location_id,
            j.output_location_id,
            j.product_type_id,
            j.runs,
            j.licensed_runs,
            j.successful_runs,
            j.probability,
            j.cost,
            j.status.as_deref(),
            j.duration,
            j.start_date.as_deref(),
            j.end_date.as_deref(),
            j.pause_date.as_deref(),
            j.completed_date.as_deref(),
            j.completed_character_id,
        )?;
    }
    Ok(jobs)
}

/* ---------- Índices de coste de industria (F1b: el dinero) ---------- */

/// Un índice de coste por actividad ("manufacturing", "invention", "reaction"…).
#[derive(Debug, Clone, Deserialize)]
pub struct CostIndex {
    #[serde(default)]
    pub activity: String,
    #[serde(default)]
    pub cost_index: f64,
}

/// Índices de coste de un sistema (`/industry/systems/`, **público, sin scope**).
/// Es la pieza que faltaba para F1b: el coste BRUTO de un job = VEO × índice del sistema.
/// Verificado contra el juego (fixture, un sistema de seguridad nula): manufacturing ≈ 9,98 % → 279.893 × 0,0998 = 27.938.
#[derive(Debug, Clone, Deserialize)]
pub struct IndustrySystemRaw {
    #[serde(default)]
    pub solar_system_id: i64,
    #[serde(default)]
    pub cost_indices: Vec<CostIndex>,
}

/// Todos los sistemas con sus índices. Sin token; ESI lo cachea ~1h y `get_cached` respeta el ETag,
/// así que refrescar es casi gratis (los 304 no cuestan).
pub async fn fetch_industry_indices(
    esi: &EsiClient,
    db: &Db,
) -> AppResult<Vec<IndustrySystemRaw>> {
    match esi
        .get_cached::<Vec<IndustrySystemRaw>>(db, 0, "/industry/systems/", None)
        .await
    {
        Ok(v) => Ok(v),
        Err(AppError::NotFound) => Ok(Vec::new()),
        Err(e) => Err(e),
    }
}

/* ---------- Blueprints (F1a: los ME/TE REALES, no estimados) ---------- */

/// Un blueprint del personaje (`/characters/{id}/blueprints/`, scope `read_blueprints` de R4).
/// Convenciones de ESI que NO son obvias:
/// - `quantity`: **-1 = BPO** (original), **-2 = BPC** (copia); >0 = pila de BPCs apiladas.
/// - `runs`: **-1 = BPO** (infinitas); en un BPC son las carreras que le quedan.
/// Sin este endpoint el planner tendría que ADIVINAR el ME y mentiría en todo el árbol.
#[derive(Debug, Clone, Deserialize)]
pub struct BlueprintRaw {
    pub item_id: i64,
    #[serde(default)]
    pub type_id: i64,
    #[serde(default)]
    pub location_id: i64,
    #[serde(default)]
    pub location_flag: Option<String>,
    #[serde(default)]
    pub quantity: i64,
    #[serde(default)]
    pub time_efficiency: i64,
    #[serde(default)]
    pub material_efficiency: i64,
    #[serde(default)]
    pub runs: i64,
}

/// Página de ESI para blueprints (máximo del endpoint).
const BP_PAGE: usize = 1000;

/// Todos los blueprints del personaje, RECORRIENDO PÁGINAS.
/// ⚠️ ESI pagina este endpoint de 1.000 en 1.000 y `get_cached` no mira `x-pages`: sin este bucle,
/// un industrial con 2.000+ planos veía solo los primeros 1.000 y Koru le mentía en silencio
/// (cazado en vivo: la biblioteca decía 1.022 y el juego 2.305). Cada página tiene su propia
/// entrada de caché/ETag, así que los refrescos siguen siendo baratos.
pub async fn fetch_blueprints(
    esi: &EsiClient,
    db: &Db,
    character_id: i64,
    token: &str,
) -> AppResult<Vec<BlueprintRaw>> {
    let mut out: Vec<BlueprintRaw> = Vec::new();
    for page in 1..=30u32 {
        let path = format!("/characters/{character_id}/blueprints/?page={page}");
        let batch = match esi
            .get_cached::<Vec<BlueprintRaw>>(db, character_id, &path, Some(token))
            .await
        {
            Ok(v) => v,
            Err(AppError::NotFound) => break,
            // Si falla la PRIMERA página es un error real (sin scope, red…); en las siguientes,
            // nos quedamos con lo que ya tenemos en vez de perderlo todo.
            Err(e) => {
                if page == 1 {
                    return Err(e);
                }
                break;
            }
        };
        let n = batch.len();
        out.extend(batch);
        if n < BP_PAGE {
            break; // última página (incluye la vacía de después del final)
        }
    }
    Ok(out)
}

/* ---------- Mining ledger ---------- */

#[derive(Debug, Clone, Deserialize)]
pub struct MiningEntry {
    #[serde(default)]
    pub date: Option<String>,
    #[serde(default)]
    pub solar_system_id: Option<i64>,
    pub type_id: i64,
    #[serde(default)]
    pub quantity: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct MiningRow {
    pub date: Option<String>,
    pub system_id: Option<i64>,
    pub type_id: i64,
    pub type_name: Option<String>,
    pub quantity: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct MiningSummary {
    pub total_units: i64,
    pub entries: i64,
    pub top_ores: Vec<NameCount>,
    pub recent: Vec<MiningRow>,
}

/// Sincroniza el mining ledger de ESI (90 días) a la BD local, acumulando histórico.
/// Devuelve cuántas entradas se guardaron/actualizaron.
pub async fn sync_mining(
    esi: &EsiClient,
    db: &Db,
    character_id: i64,
    token: &str,
) -> AppResult<usize> {
    let mut count = 0usize;
    for page in 1..=100u32 {
        let path = format!("/characters/{character_id}/mining/?page={page}");
        let items: Vec<MiningEntry> =
            match esi.get_cached(db, character_id, &path, Some(token)).await {
                Ok(v) => v,
                Err(AppError::NotFound) => break,
                Err(_) => break,
            };
        if items.is_empty() {
            break;
        }
        let n = items.len();
        for e in &items {
            if let (Some(date), Some(sid)) = (e.date.as_deref(), e.solar_system_id) {
                db.upsert_mining(character_id, date, sid, e.type_id, e.quantity)?;
                count += 1;
            }
        }
        if n < 1000 {
            break;
        }
    }
    db.touch_last_sync(character_id)?;
    Ok(count)
}

/// Agrega el mining ledger por SISTEMA (cantidad total minada por sistema), para el mapa.
pub async fn mining_by_system(
    esi: &EsiClient,
    db: &Db,
    character_id: i64,
    token: &str,
) -> AppResult<HashMap<i64, i64>> {
    let mut by_sys: HashMap<i64, i64> = HashMap::new();
    for page in 1..=100u32 {
        let path = format!("/characters/{character_id}/mining/?page={page}");
        let items: Vec<MiningEntry> =
            match esi.get_cached(db, character_id, &path, Some(token)).await {
                Ok(v) => v,
                Err(AppError::NotFound) => break,
                Err(_) => break,
            };
        if items.is_empty() {
            break;
        }
        let n = items.len();
        for e in &items {
            if let Some(sid) = e.solar_system_id {
                *by_sys.entry(sid).or_insert(0) += e.quantity;
            }
        }
        if n < 1000 {
            break;
        }
    }
    Ok(by_sys)
}

/// Descarga el mining ledger (paginado) y agrega por tipo de mineral.
pub async fn mining_summary(
    esi: &EsiClient,
    db: &Db,
    character_id: i64,
    token: &str,
) -> AppResult<MiningSummary> {
    let mut all: Vec<MiningEntry> = Vec::new();
    for page in 1..=100u32 {
        let path = format!("/characters/{character_id}/mining/?page={page}");
        let items: Vec<MiningEntry> =
            match esi.get_cached(db, character_id, &path, Some(token)).await {
                Ok(v) => v,
                Err(AppError::NotFound) => break,
                Err(e) => {
                    eprintln!("mining página {page} falló: {e}");
                    break;
                }
            };
        if items.is_empty() {
            break;
        }
        let n = items.len();
        all.extend(items);
        if n < 1000 {
            break;
        }
    }

    let mut by_type: HashMap<i64, i64> = HashMap::new();
    let mut total_units = 0i64;
    for e in &all {
        *by_type.entry(e.type_id).or_insert(0) += e.quantity;
        total_units += e.quantity;
    }

    let mut top: Vec<NameCount> = by_type
        .into_iter()
        .map(|(id, count)| NameCount {
            id,
            count,
            name: None,
            region: None,
        })
        .collect();
    top.sort_by(|a, b| b.count.cmp(&a.count));
    top.truncate(15);

    // Ordenar entradas por fecha desc y quedarnos con las 50 recientes.
    all.sort_by(|a, b| b.date.cmp(&a.date));
    let recent: Vec<MiningRow> = all
        .iter()
        .take(50)
        .map(|e| MiningRow {
            date: e.date.clone(),
            system_id: e.solar_system_id,
            type_id: e.type_id,
            type_name: None,
            quantity: e.quantity,
        })
        .collect();

    Ok(MiningSummary {
        total_units,
        entries: all.len() as i64,
        top_ores: top,
        recent,
    })
}
