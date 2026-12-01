//! ★ FALLAR EL CAMINO A PROPÓSITO, para VER en pantalla el arreglo del «Camino: fallo» (01-12).
//!
//! APAGADO POR DEFECTO, como `medir_arranque`. Solo se enciende con la variable de entorno
//! `KORU_FALLAR_CAMINO` al lanzar Koru, y solo con uno de estos dos valores exactos:
//!  · `primera` → `plan_paradas_empezadas` y `plan_intel_set` fallan cada uno en SU primera llamada
//!    y después van bien. Con el arreglo, la pastilla NO pasa por ámbar (lo reintentan solos).
//!  · `siempre` → los dos fallan siempre. A los ~8 s sale «Camino: fallo» en ámbar, y el tooltip lo
//!    dice provocado.
//! Cualquier otro valor la deja APAGADA, y lo dice por stderr al arrancar: un `Primera` o un `1` que
//! no hacen nada sin decirlo harían creer a quien prueba que el arreglo funciona.
//!
//! Apagada, `comprobar` devuelve `Ok` sin tocar nada (ni el contador): ninguna línea de
//! comportamiento cambia. La decisión (qué valor, qué llamada) está en `modo_de` y `toca_fallar`, puras
//! y con sus tests.
//!
//! El error dice que es PROVOCADO, para que el tooltip no se confunda con un fallo real.

use crate::error::{AppError, AppResult};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::OnceLock;

const VARIABLE: &str = "KORU_FALLAR_CAMINO";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Modo {
    Apagada,
    Primera,
    Siempre,
}

/// Los dos comandos que alimentan el camino del vigilante. Cada uno lleva SU cuenta de llamadas:
/// «primera» es la primera de cada uno, no la primera de los dos.
#[derive(Debug, Clone, Copy)]
pub enum Comando {
    ParadasEmpezadas,
    IntelSet,
}

impl Comando {
    fn nombre(self) -> &'static str {
        match self {
            Comando::ParadasEmpezadas => "plan_paradas_empezadas",
            Comando::IntelSet => "plan_intel_set",
        }
    }
    fn contador(self) -> &'static AtomicU64 {
        static EMPEZADAS: AtomicU64 = AtomicU64::new(0);
        static INTEL_SET: AtomicU64 = AtomicU64::new(0);
        match self {
            Comando::ParadasEmpezadas => &EMPEZADAS,
            Comando::IntelSet => &INTEL_SET,
        }
    }
}

/// El valor de la variable → el modo. Solo `primera` y `siempre`, exactos; lo demás, apagada.
pub fn modo_de(valor: Option<&str>) -> Modo {
    match valor {
        Some("primera") => Modo::Primera,
        Some("siempre") => Modo::Siempre,
        _ => Modo::Apagada,
    }
}

/// ¿Falla la llamada número `n` (desde 0) de un comando?
pub fn toca_fallar(modo: Modo, n: u64) -> bool {
    match modo {
        Modo::Apagada => false,
        Modo::Primera => n == 0,
        Modo::Siempre => true,
    }
}

static MODO: OnceLock<Modo> = OnceLock::new();

/// Leída UNA vez, como `medir_arranque::activa`.
fn modo() -> Modo {
    *MODO.get_or_init(|| modo_de(std::env::var(VARIABLE).ok().as_deref()))
}

/// Al principio de `run()`: si está encendida (o puesta con un valor que no vale), lo dice.
pub fn inicio() {
    match modo() {
        Modo::Primera => eprintln!(
            "[fallar_camino] ENCENDIDA ({VARIABLE}=primera): plan_paradas_empezadas y plan_intel_set fallan en su primera llamada"
        ),
        Modo::Siempre => eprintln!(
            "[fallar_camino] ENCENDIDA ({VARIABLE}=siempre): plan_paradas_empezadas y plan_intel_set fallan siempre"
        ),
        Modo::Apagada => {
            if let Ok(v) = std::env::var(VARIABLE) {
                eprintln!("[fallar_camino] {VARIABLE}={v:?} no es «primera» ni «siempre»: APAGADA, no se provoca nada");
            }
        }
    }
}

/// Lo primero de cada uno de los dos comandos. Apagada: `Ok` y nada más.
pub fn comprobar(cmd: Comando) -> AppResult<()> {
    let m = modo();
    if m == Modo::Apagada {
        return Ok(());
    }
    let n = cmd.contador().fetch_add(1, Ordering::SeqCst);
    if toca_fallar(m, n) {
        let valor = if m == Modo::Primera { "primera" } else { "siempre" };
        return Err(AppError::Other(format!(
            "fallo provocado con {VARIABLE}={valor} ({}, llamada {})",
            cmd.nombre(),
            n + 1
        )));
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn solo_dos_valores_la_encienden() {
        assert_eq!(modo_de(None), Modo::Apagada, "sin la variable, apagada");
        assert_eq!(modo_de(Some("primera")), Modo::Primera);
        assert_eq!(modo_de(Some("siempre")), Modo::Siempre);
        for v in ["", "1", "Primera", "SIEMPRE", " primera", "primera ", "si", "true"] {
            assert_eq!(modo_de(Some(v)), Modo::Apagada, "«{v}» no la enciende");
        }
    }

    #[test]
    fn que_llamada_falla() {
        // Apagada: ninguna, ni la primera.
        assert!((0..50).all(|n| !toca_fallar(Modo::Apagada, n)));
        // «primera»: la primera y ninguna más.
        assert!(toca_fallar(Modo::Primera, 0));
        assert!((1..50).all(|n| !toca_fallar(Modo::Primera, n)));
        // «siempre»: todas.
        assert!((0..50).all(|n| toca_fallar(Modo::Siempre, n)));
    }
}
