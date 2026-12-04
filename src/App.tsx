import { aplicarSondeo, fusionarRefresh, type TarjetaPos } from "./posiciones";
import { loadJson } from "./staticJson";
import { PlanEstudiosView } from "./planEstudios";
import { NotasVista } from "./notasVista";
import { Fragment, useEffect, useRef, useState } from "react";
import { agrupar, conectado, filtrar, repartir, UMBRAL_RECOGER } from "./listaPersonajes";
import { OverlaySettings, IntelSettings } from "./overlaySettings";
import { loadNewEden } from "./neweden";
import { Ticker } from "./ticker";
import { invoke } from "@tauri-apps/api/core";
import { emit, listen } from "@tauri-apps/api/event";
// `revealItemInDir` se queda: abre el explorador de archivos, que es otra cosa y sí funciona.
// Los enlaces web van por `openExternal` (ver ese fichero para el porqué).
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { save, open as openDialog, message, confirm as dialogConfirm } from "@tauri-apps/plugin-dialog";
import { getLang, tr, setLang as setI18nLang, type Lang } from "./i18n";
import "./App.css";
import { fmtAgo, fmtSp, fmtBytes, typeIcon } from "./format";
import { FitsView } from "./fit";
import { MapView } from "./map";
import { CazadorView } from "./cazador";
import { EscalacionesView } from "./escalaciones";
import { PvpView } from "./pvp";
import { NetworthViewC, WalletViewC } from "./wallet";
import { RateoView } from "./rateo";
import { MineriaView, FactionalSection, AbyssalsSection, CrabSection } from "./pve";
import { ContactosView } from "./contactos";
import { ResumenView } from "./resumen";
import { ActividadView } from "./actividad";
import { IndustryView } from "./industry";
import { REINTENTOS_ARRANQUE } from "./arranque";
import { BattlesView, RivalsView, WingmatesView } from "./rivals";
import { FlotasView, TICK_SEG, type OpEstado, type Roster, type OpPlayback } from "./flotas";
import { SocialView } from "./social";
import { OpsView } from "./ops";
import { FichaPiloto } from "./fichaPiloto";
import { GuiaInicio } from "./guia";
import { FabricadorSection } from "./fabricador";
import { PedidosSection } from "./pedidos";
import { FabricacionSection } from "./fabricacion";
import { useSondaImagenes } from "./sondaImagenes";
import { useVigiaCampanas } from "./vigiaCampanas";
import { pistasActivas, setPistasActivas } from "./pista";
import { CharHeader, SkillsView, GlobalSkillsView } from "./personaje";
import { PlanetologiaView } from "./planetologia";
import { BitacoraView, ACH_UI } from "./bitacora";
import { DiarioView } from "./diario";
import { CampanasView } from "./campanas";
import { FreelanceView } from "./freelance";
import { LogisView } from "./logis";
import { NavesView } from "./naves";
import { InventarioView } from "./inventario";
import { ReconView } from "./recon";
import { GamelogControl, gamelogScan } from "./gamelogControl";
import { MedalTexturesControl } from "./medalsControl";
import { AnsiblexControl } from "./ansiblexControl";
import { SovUpgradesControl } from "./sovUpgradesControl";
import { ExplorationView } from "./exploration";
import { ExplorationLogView } from "./explorationLog";
import { WhatsNew, AppVersionTag } from "./whatsnew";
import { LealtadView } from "./lealtad";
import { playUnlock, ensureNotifPerm } from "./sound";
import { ComercioView } from "./comercio";
import { AssetsView } from "./assets";
import { SectionArt } from "./sectionArt";
import {
  FEATURES,
  SCOPE,
  CAPS,
  KM_LIMIT,
  AUTO_SYNC_MS,
  POSITION_POLL_MS,
  NAV,
  TAB_HEAD,
} from "./constants";
import type { Tab, MapOverlay } from "./constants";
/** Lo que queda en la carpeta de datos antigua. Espejo de `datadir::CarpetaVieja` (Rust).
 *  `en_uso` es la clave: si está puesto, la mudanza NO se hizo y esa carpeta tiene los datos
 *  vivos — ahí no se ofrece borrar nada. */
type CarpetaVieja = {
  existe: boolean;
  ruta: string;
  bytes: number;
  ficheros: number;
  tiene_bd: boolean;
  en_uso: boolean;
};
import { openExternal, setOpenExternalFallback } from "./openExternal";
import { ThemePicker } from "./themePicker";
import { estadoReconstruccion, escucharReconstruccion } from "./reconstruirIntel";
import { shipForSection } from "./sectionShips";
import type {
  IntelFolderScan,
  Character,
  LoginOutcome,
  CharacterCard,
  KillmailRow,
  PvpStats,
  PvpTrendPoint,
  WalletView,
  WalletSeries,
  NetworthView,
  SkillsSummary,
  GlobalSkills,
  AssetsSummary,
  AssetDetail,
  JobView,
  SysActivity,
  Battle,
  Rivals,
  Wingmates,
  AssetSystem,
  IntelStatus,
  PiSystem,
  SovSystem,
  FwSystem,
  Incursion,
  ServerStatus,
  Bitacora,
  BitacoraUnlockEvent,
  MarketOrder,
  Planet,
  RattingDetail,
  SpecialRatsResult,
  CharacterDetail,
  FactionalView as FactionalData,
  AbyssalsData,
  PaperSeries,
  ImportResult,
  ContactRow,
  StandingRow,
  WhConn,
  IntelLine,
  IntelConfig,
  MutedSystem,
  PositionUpdate,
  Note,
  UbicacionMotivo,
} from "./types";

// Nave insignia de fondo por pestaña (patrón "carta de la Agencia", ver <SectionArt>). typeIDs
// verificados contra type_names_es.json. Las que no estén aquí simplemente no llevan fondo.

/* El fondo de nave de cada sección se ha mudado a `sectionShips.tsx`, porque ya no depende solo de
   la sección: **sigue a la facción del tema**. Ver el porqué y las tablas allí. */


/* ---------- relojes/contadores aislados (tic propio para NO re-renderizar toda la app) ---------- */
// Hook de "ahora" con su propio intervalo, encapsulado en componentes pequeños de la barra de estado.
function useNow(intervalMs: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
function EveClock() {
  const now = useNow(1000);
  return (
    <span className="sb-badge" title={tr("Hora EVE (UTC)")}>
      🕓 {new Date(now).toISOString().substring(11, 16)} EVE
    </span>
  );
}
/** Cuenta atrás para el downtime diario de Tranquility (11:00 UTC). */
function DowntimeBadge() {
  const now = useNow(30_000);
  const d = new Date(now);
  const utcMins = d.getUTCHours() * 60 + d.getUTCMinutes();
  const dtStart = 11 * 60; // 11:00 UTC
  // Durante la ventana típica de DT (~15 min) lo señalamos en vivo.
  if (utcMins >= dtStart && utcMins < dtStart + 15) {
    return (
      <span className="sb-badge" title={tr("Downtime diario de Tranquility (11:00 UTC)")}>
        {tr("Downtime en curso")}
      </span>
    );
  }
  const minsTo = (dtStart - utcMins + 1440) % 1440;
  const h = Math.floor(minsTo / 60);
  const m = minsTo % 60;
  return (
    <span className="sb-badge" title={tr("Cuenta atrás para el downtime diario (11:00 UTC)")}>
      DT {h > 0 ? `${h}h ${m}m` : `${m}m`}
    </span>
  );
}
/** «próxima en 22 min», y en segundos el último minuto. ⚠️ Antes decía «próxima 22:04» (mm:ss), que
 *  se lee como una HORA del reloj y es una cuenta atrás. Frase entera por idioma. Si ya tocaba y
 *  aún no ha empezado, «en 0 s»: no se inventa un número negativo. */
function proximaEn(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const en = getLang() === "en";
  if (s < 60) return en ? `next in ${s} s` : `próxima en ${s} s`;
  const m = Math.floor(s / 60);
  return en ? `next in ${m} min` : `próxima en ${m} min`;
}
function SyncBadge({ lastSync, autoBusy }: { lastSync: number | null; autoBusy: boolean }) {
  const now = useNow(1000);
  return (
    <span className="sb-badge" title={tr("Estado de la sincronización automática")}>
      <span className={`sb-dot ${autoBusy ? "busy" : ""}`} />
      {autoBusy
        ? tr("Sincronizando…")
        : lastSync
          ? `${tr("Sync")} ${fmtAgo(now - lastSync)} · ${proximaEn(lastSync + AUTO_SYNC_MS - now)}`
          : tr("Sin sincronizar")}
    </span>
  );
}
/** ★★ LOS TRABAJOS LARGOS DEL INTEL, VISIBLES DESDE CUALQUIER SITIO (2026-09-08, idea suya).
 *
 *  *«tarda mucho en completarse jajaja pero lo entiendo, tal vez podemos poner una barra de progreso
 *  que aparezca abajo… por si alguien le da al botón»*. Rehacer los avistamientos son ~20 minutos
 *  sobre 827.000 líneas: si te vas de Ajustes, hasta hoy no había NADA que dijera que sigue
 *  trabajando. Y una operación larga sin señal no se lee como lenta, se lee como rota — es la misma
 *  lección del «Leyendo… 100 %» clavado y la del icono de bandeja que desaparece.
 *
 *  No cuesta maquinaria nueva: el estado ya vivía en el módulo (`escucharReconstruccion`), y vivía
 *  ahí precisamente porque salirse de la pestaña dejaba el proceso sin testigo.
 *
 *  Solo se pinta cuando hay algo en marcha: una barra permanente al 0 % es ruido en una barra de
 *  estado que ya lleva seis cosas. */
function ReconBadge() {
  const [e, setE] = useState(estadoReconstruccion);
  useEffect(() => escucharReconstruccion(setE), []);
  if (!e.activo) return null;
  const que = e.que === "aprender" ? tr("Aprendiendo nombres") : tr("Rehaciendo avistamientos");
  return (
    <span className="sb-badge" title={tr("Un trabajo del intel en marcha. Puedes seguir usando Koru.")}>
      <span className="sb-dot busy" />
      {que} {e.progreso}%
    </span>
  );
}
function LastSyncText({ lastSync }: { lastSync: number }) {
  const now = useNow(15000); // resolución de minutos: 15s sobra
  return <>{`${tr("Listo · última sincronización")} ${fmtAgo(now - lastSync)}`}</>;
}

/* ---------- app ---------- */
function App() {
  const [characters, setCharacters] = useState<Character[]>([]);
  // Con la hora de confirmación de su posición (solo del frontend): ver `src/posiciones.ts`.
  const [cards, setCards] = useState<Record<number, TarjetaPos>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feature, setFeature] = useState("core");
  const [loginOpen, setLoginOpen] = useState(false); // panel "conceder acceso" colapsable
  const [settingsOpen, setSettingsOpen] = useState(false); // panel ⚙️ Ajustes (con pestañas)
  const [settingsTab, setSettingsTab] = useState<
    "inicio" | "copias" | "logs" | "mapa" | "medallas" | "intel"
  >("copias");
  /** Guía de inicio pedida a mano desde Ajustes. Sin esto, el panel de bienvenida desaparece para
   *  siempre en cuanto añades un personaje: quien lo cerró sin leerlo, o quien aquel día no quiso
   *  configurar nada, no tenía forma de volver a él. */
  const [guiaAbierta, setGuiaAbierta] = useState(false);
  const bienvenidaRef = useRef<HTMLDivElement | null>(null);
  /** Copia local del interruptor de pistas, solo para que la etiqueta de Ajustes se actualice al
   *  pulsarla. La verdad vive en `localStorage` y la leen las propias pistas. */
  const [pistas, setPistas] = useState(pistasActivas());
  /** «Mantener Koru en marcha». `null` = todavía no se ha preguntado al sistema.
   *
   *  ⚠️ El estado NO se guarda aquí: la verdad la tiene el registro de arranque del sistema
   *  operativo, y esto es solo el reflejo. Si alguien quita Koru del arranque desde fuera, al
   *  volver a abrir Ajustes el interruptor lo dirá — y no al revés. */
  const [enMarcha, setEnMarcha] = useState<boolean | null>(null);
  useEffect(() => {
    invoke<boolean>("autostart_get")
      .then(setEnMarcha)
      .catch(() => setEnMarcha(false));
  }, []);
  /** La guía se pinta ARRIBA del contenido, que con la vista bajada queda fuera de pantalla: pulsas
   *  el botón, no ves nada y das por hecho que no funciona (pasó en la primera prueba). Se lleva la
   *  vista hasta ella. Va en un efecto y no en el propio clic porque en ese instante el panel aún
   *  no existe en el DOM — el efecto corre ya con él pintado, sin depender de un temporizador. */
  useEffect(() => {
    if (!guiaAbierta) return;
    bienvenidaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [guiaAbierta]);
  const settingsBtnRef = useRef<HTMLButtonElement>(null);
  const settingsPanelRef = useRef<HTMLDivElement>(null);
  // La lista entera de personajes, tras el «+N» de la barra (con más de UMBRAL_RECOGER). Se abre y
  // se cierra con el MISMO mecanismo que Ajustes (clic fuera y Esc): ver el efecto de `settingsOpen`.
  const [pjlOpen, setPjlOpen] = useState(false);
  const [pjlQ, setPjlQ] = useState("");
  const pjlBtnRef = useRef<HTMLButtonElement>(null);
  const pjlPanelRef = useRef<HTMLDivElement>(null);
  const pjlInputRef = useRef<HTMLInputElement>(null);
  // Importador de histórico CSV (corptools) — vive en ⚙️ Ajustes para no tenerlo siempre a mano.
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [importErr, setImportErr] = useState<string | null>(null);
  // Posición calculada del popup (fixed) para que nunca se salga del viewport, caiga donde
  // caiga el botón ⚙️ (la topbar se reordena en ventanas estrechas).
  const [settingsPos, setSettingsPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const [dbInfo, setDbInfo] = useState<{ path: string; size: number; heredada: boolean } | null>(null);
  /** Fase 3 de la mudanza de carpeta: lo que queda en la carpeta antigua (`carpeta_vieja_info`). */
  const [vieja, setVieja] = useState<CarpetaVieja | null>(null);
  const [viejaConfirma, setViejaConfirma] = useState(false);
  /** Bytes liberados por el último borrado. `null` = no se ha borrado en esta sesión. */
  const [viejaLiberados, setViejaLiberados] = useState<number | null>(null);
  const [lastBackup, setLastBackup] = useState<number | null>(() => {
    const v = localStorage.getItem("koru-last-backup");
    return v ? Number(v) : null;
  });
  // Copias automáticas (config persistida en localStorage).
  const [autoBkEnabled, setAutoBkEnabled] = useState<boolean>(
    () => localStorage.getItem("koru-autobackup-enabled") === "1"
  );
  const [autoBkDir, setAutoBkDir] = useState<string | null>(
    () => localStorage.getItem("koru-autobackup-dir")
  );
  const [autoBkFreq, setAutoBkFreq] = useState<string>(
    () => localStorage.getItem("koru-autobackup-freq") || "daily"
  );
  const [autoBkKeep, setAutoBkKeep] = useState<number>(
    () => Number(localStorage.getItem("koru-autobackup-keep") ?? 7)
  );
  const [autoBkLast, setAutoBkLast] = useState<number | null>(() => {
    const v = localStorage.getItem("koru-autobackup-last");
    return v ? Number(v) : null;
  });
  const ranStartupBackup = useRef(false);
  // Estado del servidor EVE (Tranquility)
  // ---- MODO GRÁFICO COMPATIBLE (Linux) ----
  // Este aviso es LA PRUEBA DE QUE LA INTERFAZ SE HA PINTADO. `ui_lista` borra la marca que dejó
  // el Rust al arrancar; si el arranque anterior murió con la ventana en blanco, la marca seguía
  // ahí y esta vez se han encendido las variables de compatibilidad. Ver `src-tauri/src/graphics.rs`.
  //
  // ⚠️ Va en un `useEffect` sin dependencias A PROPÓSITO, y tiene que ser de los primeros: es lo
  // único que distingue «arrancó» de «arrancó y además se ve».
  const [modoSeguro, setModoSeguro] = useState(false);
  useEffect(() => {
    invoke("ui_lista").catch(() => {});
    invoke<boolean>("grafico_modo_seguro")
      .then(setModoSeguro)
      .catch(() => {});
  }, []);

  const [serverStatus, setServerStatus] = useState<ServerStatus | null>(null);
  const [serverOffline, setServerOffline] = useState(false);
  /** ★ ¿Llega el WebView al servidor de imágenes de EVE? Ver `sondaImagenes.ts`: un piloto con el
   *  `.exe` no veía ni un icono y Koru no decía nada. */
  const sondaImagenes = useSondaImagenes();
  /** ★ Campaña militar nueva o completada → aviso nativo, aunque no estés en Campañas. */
  useVigiaCampanas();
  useEffect(() => {
    const load = () =>
      invoke<ServerStatus>("get_server_status")
        .then((s) => {
          setServerStatus(s);
          setServerOffline(false);
        })
        .catch(() => {
          setServerStatus(null);
          setServerOffline(true);
        });
    load();
    const id = window.setInterval(load, 120_000); // refresco cada 2 min
    return () => window.clearInterval(id);
  }, []);
  // Auto-actualización
  const [updateVersion, setUpdateVersion] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  /** La actualización la arrancó Koru solo al abrirse, no un clic. Solo cambia lo que se enseña. */
  const [autoActualizando, setAutoActualizando] = useState(false);
  const pendingUpdate = useRef<Update | null>(null);
  useEffect(() => {
    // Comprueba si hay una versión más nueva publicada en Releases.
    // Defensa en capas: al arrancar + cada 6h + al recuperar el foco de la ventana.
    // En cuanto encuentra una, deja de comprobar (pendingUpdate ya seteado).
    //
    // ★★ Y EL CHEQUEO DEL FOCO VA LIMITADO A UNO POR DÍA (UTC). No es por ahorrar red: es porque
    //    **cada comprobación es la métrica de adopción del proyecto**. El actualizador pide
    //    `latest.json` de la release, y el contador de descargas de ese fichero en GitHub es de
    //    donde sale la columna `pings_dia` del panel. No hay telemetría ninguna: el número lo
    //    cuenta GitHub.
    //
    //    El problema era el evento `focus`. Un jugador multiboxeando hace alt-tab del juego a Koru
    //    decenas de veces por sesión, y **cada vuelta era un ping**. Eso convertía la cifra en algo
    //    sin techo: medía «cuántas veces te has pasado a mirar Koru», no cuánta gente lo usa. Con
    //    el tope diario, los otros dos disparadores quedan acotados (1 por arranque + 4 como mucho
    //    por el intervalo de 6 h) y la columna vuelve a poder interpretarse.
    //
    //    ⚠️ LO QUE **NO** SE TOCA, a propósito: el chequeo del ARRANQUE. Es el que hace que una
    //    release recién publicada llegue a la gente en minutos —se vio en la v0.51.0— y eso vale
    //    más que la pureza de la métrica. Si algún día hiciera falta un recuento limpio de clientes
    //    únicos por día, el cambio es mover `run(true)` a `run()`: se gana la cifra exacta y se
    //    pierde el aviso el mismo día. No se ha hecho porque hoy la agilidad importa más.
    //
    //    El día va en UTC, igual que `snapshot_date` del panel y que el contador de GitHub. Con la
    //    fecha local, un cliente en UTC+13 cambiaría de día en otro momento que el contador y el
    //    tope no cuadraría con lo que se mide.
    const CLAVE_DIA = "koru-update-check-dia";
    const diaUTC = () => new Date().toISOString().slice(0, 10);
    let cancelled = false;
    const run = async (siempre = false, enArranque = false) => {
      if (pendingUpdate.current) return; // ya hay una actualización pendiente
      if (!siempre) {
        try {
          if (localStorage.getItem(CLAVE_DIA) === diaUTC()) return; // ya se comprobó hoy
        } catch {
          /* sin localStorage (modo privado, almacenamiento bloqueado): comprobar como antes.
             Perder la métrica es preferible a perder el aviso de actualización. */
        }
      }
      try {
        const update = await check();
        // Se apunta DESPUÉS de que la petición haya salido: si falló, no cuenta como comprobada y
        // se reintentará. Marcarla antes dejaría a un cliente sin red un día entero sin mirar.
        try {
          localStorage.setItem(CLAVE_DIA, diaUTC());
        } catch {
          /* da igual: solo se pierde el tope de hoy */
        }
        if (!cancelled && update) {
          pendingUpdate.current = update;
          setUpdateVersion(update.version);
          // ★★ SOLO EN EL ARRANQUE SE INSTALA SOLA. Decisión suya (2026-09-16): solo se puede dar
          //    soporte de verdad a la última versión, y quien ignora el botón se queda sin los
          //    arreglos. Con gente llegando de otras corps, «¿qué versión tienes?» como primera
          //    pregunta de cada soporte es un peaje que no hace falta pagar.
          //
          //    🚨 PERO NUNCA A MITAD DE SESIÓN, y el motivo es propio de Koru: el aviso de intel
          //    es una función EN TIEMPO REAL de la que la gente depende para no morir. Reiniciar
          //    la app mientras alguien vigila el local es el peor momento de toda la aplicación.
          //    El arranque es el único momento seguro; los chequeos de las 6 h y del foco siguen
          //    siendo el botón de siempre, y los pulsa el usuario cuando puede.
          //
          //    Si falla, `handleUpdate` deja el error a la vista y suelta `updating`, así que se
          //    cae al botón en vez de bloquear la app. La red de seguridad ya existía.
          if (enArranque) void handleUpdate({ auto: true });
        }
      } catch {
        // sin conexión / sin endpoint: ignorar silenciosamente
      }
    };
    run(true, true); // al arrancar: SIEMPRE, sin tope, y con instalación automática
    const id = setInterval(() => run(true), 6 * 60 * 60 * 1000); // cada 6 horas, acotado de por sí
    const onFocus = () => run(); // al volver el foco: como mucho una vez al día
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(id);
      window.removeEventListener("focus", onFocus);
    };
  }, []);
  /** Descarga, instala y reinicia. `auto` = la disparó el arranque, no un clic.
   *
   *  La diferencia no es de comportamiento: es lo que se le DICE al usuario. Una actualización que
   *  él ha pedido no necesita explicarse; una que empieza sola sí, porque va a cerrar la app en
   *  unos segundos y en Linux son 85 MB de AppImage. Un congelado silencioso mientras eso baja se
   *  lee como que Koru se ha colgado — y quien lo abrió para vigilar el intel se merece saber que
   *  no puede contar con él durante medio minuto. */
  async function handleUpdate(opts?: { auto?: boolean }) {
    const update = pendingUpdate.current;
    if (!update) return;
    setUpdating(true);
    if (opts?.auto) setAutoActualizando(true);
    try {
      await update.downloadAndInstall();
      await relaunch();
    } catch (e) {
      setError(String(e));
      setUpdating(false);
      // Se suelta la marca del automático: a partir de aquí manda el botón, como siempre.
      setAutoActualizando(false);
    }
  }

  // Calcula la posición del popup de Ajustes anclándolo al botón pero recortándolo al
  // viewport (así no se corta por ningún borde, esté el ⚙️ a la derecha o haya bajado de fila).
  function computeSettingsPos() {
    const btn = settingsBtnRef.current;
    if (!btn) return;
    const r = btn.getBoundingClientRect();
    const width = Math.min(300, window.innerWidth - 16);
    let left = r.right - width; // alinear borde derecho del popup con el del botón
    left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
    setSettingsPos({ top: r.bottom + 4, left, width });
  }
  function openSettings() {
    computeSettingsPos();
    setSettingsOpen(true);
    // Cargar ruta/tamaño de la BD para mostrarlos en el menú.
    invoke<{ path: string; size: number; heredada: boolean }>("db_info")
      .then(setDbInfo)
      .catch(() => setDbInfo(null));
    // Fase 3 de la mudanza: qué queda en la carpeta antigua. Se pide AL ABRIR Ajustes y no al
    // arrancar, porque pesar un árbol de ficheros no tiene por qué pasar en el arranque para un
    // cartel que casi nadie va a mirar.
    setViejaConfirma(false);
    setViejaLiberados(null);
    invoke<CarpetaVieja>("carpeta_vieja_info")
      .then(setVieja)
      .catch(() => setVieja(null));
  }

  /** Borra la carpeta antigua. Las guardas están en Rust (`datadir::borrar_vieja`); aquí solo se
   *  refresca lo que se enseña y se dice el resultado. El mensaje de éxito da los MB liberados:
   *  un borrado silencioso deja al usuario sin saber si pasó algo. */
  async function borrarVieja() {
    try {
      const bytes = await invoke<number>("carpeta_vieja_borrar");
      setViejaConfirma(false);
      setVieja(await invoke<CarpetaVieja>("carpeta_vieja_info"));
      // ★ La confirmación va AQUÍ, en el panel, y no al toast global. Su propio comentario dice que
      //   el color del toast es la señal más fuerte de la app —hostiles en local— y gastarla en
      //   «carpeta borrada» la devalúa para cuando de verdad importe. Además esto se lee donde el
      //   usuario está mirando, que es el panel que acaba de cambiar.
      setViejaLiberados(bytes);
    } catch (e) {
      // El error de Rust viene EN CLARO a propósito (ver `borrar_vieja`): quien pulsa un botón
      // destructivo y no ve nada, lo vuelve a pulsar.
      setError(String(e));
      setViejaConfirma(false);
    }
  }
  async function handleOpenDataFolder() {
    try {
      if (dbInfo?.path) await revealItemInDir(dbInfo.path);
    } catch (e) {
      setError(String(e));
    }
  }

  // --- Copias automáticas ---
  function setAutoBk(key: string, value: string) {
    localStorage.setItem(`koru-autobackup-${key}`, value);
  }
  async function chooseAutoBkDir() {
    try {
      const dir = await openDialog({
        title: tr("Elegir carpeta de copias automáticas"),
        directory: true,
        multiple: false,
      });
      if (dir && typeof dir === "string") {
        setAutoBkDir(dir);
        setAutoBk("dir", dir);
      }
    } catch (e) {
      setError(String(e));
    }
  }
  // Dispara una copia automática si está activada, hay carpeta y toca según la frecuencia.
  // Se evalúa al arrancar y cada hora. Errores (carpeta no disponible) se ignoran en silencio.
  useEffect(() => {
    if (!autoBkEnabled || !autoBkDir) return;
    const isDue = (now: number) => {
      if (autoBkFreq === "startup") return !ranStartupBackup.current;
      const interval = autoBkFreq === "weekly" ? 7 * 864e5 : 864e5; // semanal o diario
      return !autoBkLast || now - autoBkLast >= interval;
    };
    const run = async () => {
      const now = Date.now();
      if (!isDue(now)) return;
      try {
        await invoke<string>("auto_backup", { dir: autoBkDir, keep: autoBkKeep });
        ranStartupBackup.current = true;
        setAutoBk("last", String(now));
        setAutoBkLast(now);
        // refleja también en "Última copia" del menú
        localStorage.setItem("koru-last-backup", String(now));
        setLastBackup(now);
      } catch {
        // carpeta inaccesible (nube sin montar, USB fuera…): reintentará en la próxima vuelta
      }
    };
    run();
    const id = window.setInterval(run, 60 * 60 * 1000); // re-evaluar cada hora
    return () => window.clearInterval(id);
  }, [autoBkEnabled, autoBkDir, autoBkFreq, autoBkKeep, autoBkLast]);
  // Recalcular si cambia el tamaño de la ventana con el menú abierto.
  useEffect(() => {
    if (!settingsOpen) return;
    const on = () => computeSettingsPos();
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [settingsOpen]);
  // Cerrar el panel al hacer clic fuera o con Escape. Antes era un desplegable pequeño; ahora ocupa
  // media pantalla, así que necesita una salida clara además de volver a pulsar el ⚙️.
  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (settingsPanelRef.current?.contains(t) || settingsBtnRef.current?.contains(t)) return;
      setSettingsOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && setSettingsOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [settingsOpen]);

  // La lista de personajes: igual que Ajustes, se cierra al pulsar fuera o con Esc.
  useEffect(() => {
    if (!pjlOpen) return;
    // Al abrir, el foco al buscador: con veinte personajes se busca, no se recorre.
    pjlInputRef.current?.focus();
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (pjlPanelRef.current?.contains(t) || pjlBtnRef.current?.contains(t)) return;
      setPjlOpen(false);
    };
    const onEsc = (e: KeyboardEvent) => e.key === "Escape" && setPjlOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [pjlOpen]);

  // --- Copia de seguridad / restauración del histórico local ---
  // Exporta la BD (un único .sqlite3) o la restaura desde un backup. Todo el histórico vive
  // solo en local, así que esto es el "seguro" del modelo local-first.
  async function handleBackup() {
    setSettingsOpen(false);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const dest = await save({
        title: tr("Crear copia de seguridad"),
        defaultPath: `koru-backup-${today}.sqlite3`,
        filters: [{ name: "Koru backup", extensions: ["sqlite3"] }],
      });
      if (!dest) return; // cancelado
      const written = await invoke<string>("backup_db", { dest });
      const now = Date.now();
      localStorage.setItem("koru-last-backup", String(now));
      setLastBackup(now);
      await message(`${tr("Copia de seguridad creada")}:\n${written}`, { title: "Koru", kind: "info" });
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleRestore() {
    setSettingsOpen(false);
    try {
      const src = await openDialog({
        title: tr("Restaurar copia de seguridad"),
        multiple: false,
        directory: false,
        filters: [{ name: "Koru backup", extensions: ["sqlite3"] }],
      });
      if (!src || typeof src !== "string") return; // cancelado
      const ok = await dialogConfirm(tr("Esto reemplazará TODOS tus datos actuales. ¿Seguro?"), {
        title: tr("Restaurar copia de seguridad"),
        kind: "warning",
      });
      if (!ok) return;
      // restore_db deja la copia en staging y reinicia la app para aplicarla (la BD no se
      // puede reemplazar en caliente). El proceso se reinicia, así que no esperamos respuesta.
      //
      // ★ Si la copia la hizo una versión de Koru que declara una rotura que ésta no entiende,
      // `restore_db` NO restaura: devuelve «INCOMPATIBLE|quién|esquema» y aquí se convierte en una
      // decisión del usuario. Se para aquí y no al arrancar porque restaurar SOBRESCRIBE datos
      // buenos: si la copia no se lee del todo, se queda sin las dos cosas.
      try {
        await invoke("restore_db", { src });
      } catch (e) {
        const m = String(e).match(/INCOMPATIBLE\|(.*)\|(.*)/);
        if (!m) throw e;
        const seguir = await dialogConfirm(
          tr("Esta copia la hizo Koru") +
            ` ${m[1]} ` +
            tr(
              "y trae un formato que esta versión no conoce del todo. Si la restauras, puede que no se lea entera — y reemplazará tus datos actuales. Lo recomendable es actualizar Koru primero.",
            ),
          { title: tr("Copia de una versión más nueva"), kind: "warning" },
        );
        if (!seguir) return;
        await invoke("restore_db", { src, forzar: true });
      }
    } catch (e) {
      setError(String(e));
    }
  }

  async function doImportCsv() {
    const sel = await openDialog({
      title: tr("Importar CSV de wallet (corptools)"),
      filters: [{ name: "CSV", extensions: ["csv"] }],
      multiple: false,
      directory: false,
    });
    if (!sel || typeof sel !== "string") return;
    setImporting(true);
    setImportErr(null);
    setImportResult(null);
    try {
      const res = await invoke<ImportResult>("import_wallet_csv", { path: sel });
      setImportResult(res);
      loadTab(subject, tab, true); // refresca la vista actual (wallet/patrimonio) en segundo plano
    } catch (e) {
      setImportErr(String(e));
    } finally {
      setImporting(false);
    }
  }

  // Tema visual seleccionable (persistido en local). "nebula" = por defecto.
  // "ambiente" (N1-d) = dinámico: tiñe según la seguridad del sistema del personaje activo.
  const [theme, setTheme] = useState<string>(
    // Por defecto, el tema de KORU (decisión de RoGiz7, 2026-08-12): es el único que se pinta con
    // TUS datos —cambia con la seguridad del sistema donde estés— así que es la mejor primera
    // impresión de lo que hace la app. Solo afecta a instalaciones nuevas: quien ya eligió tema lo
    // tiene guardado en localStorage y no se le toca.
    () => localStorage.getItem("koru-theme") || "ambiente"
  );
  // Índice sistema→seguridad del SDE local; solo se carga si el tema ambiental está activo.
  const [neSec, setNeSec] = useState<Map<number, number> | null>(null);
  useEffect(() => {
    if (theme !== "ambiente" || neSec) return;
    loadNewEden()
      .then((ne) => {
        const m = new Map<number, number>();
        for (const s of ne.systems) m.set(s.id, s.s);
        setNeSec(m);
      })
      .catch(() => {});
  }, [theme, neSec]);
  // Idioma (ES por defecto), persistido en local. tr() traduce textos de "chrome".
  const [lang, setLang] = useState<Lang>(
    () => (localStorage.getItem("koru-lang") as Lang) || "es"
  );
  useEffect(() => {
    localStorage.setItem("koru-lang", lang);
    document.documentElement.lang = lang;
    // ★ Y ADEMÁS se lo decimos a Rust, que es quien escribe las notificaciones NATIVAS (PI,
    // Bitácora, el aviso de la bandeja). Sin esto Rust no tiene forma de saber el idioma y salían
    // todas en castellano aunque tuvieras Koru en inglés. Se manda también en el primer render,
    // no solo al cambiar, para que una instalación que nunca toca el selector quede declarada.
    // Si falla no se avisa a nadie: lo peor que pasa es una notificación en el otro idioma, y
    // molestar con un error por eso sería peor que el problema.
    invoke("idioma_set", { lang }).catch(() => {});
  }, [lang]);
  setI18nLang(lang); // fija el idioma activo a nivel de módulo → todas las vistas usan tr()

  // Sujeto activo: "global" (por defecto) o el id de un personaje. Filtro central.
  const [subject, setSubject] = useState<number | "global">("global");
  const [tab, setTab] = useState<Tab>("bitacora");

  // Aplica el tema al <html>. Con "ambiente" (N1-d) el data-theme se calcula según la
  // seguridad del sistema donde está el sujeto activo (en Global, el 1º con ubicación).
  useEffect(() => {
    let t = theme;
    if (theme === "ambiente") {
      const cid =
        subject !== "global"
          ? subject
          : characters.find((c) => cards[c.character_id]?.system_id != null)?.character_id;
      const sysId = cid != null ? cards[cid]?.system_id : null;
      const sec = sysId != null && neSec ? neSec.get(sysId) : undefined;
      t =
        sysId == null || !neSec
          ? "nebula" // sin ubicación (o SDE aún cargando): neutro
          : sec === undefined
          ? "ambient-wh" // no está en k-space → wormhole/Pochven
          : sec >= 0.45
          ? "ambient-high"
          : sec > 0.0
          ? "ambient-low"
          : "ambient-null";
    }
    if (t === "nebula") document.documentElement.removeAttribute("data-theme");
    else document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem("koru-theme", theme);
  }, [theme, subject, cards, characters, neSec]);
  const [sectionBusy, setSectionBusy] = useState(false);
  const [progress, setProgress] = useState<{ processed: number; page: number } | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [mapOverlay, setMapOverlay] = useState<MapOverlay>("ubicacion");

  // Datos del sujeto activo (unificados).
  const [stats, setStats] = useState<PvpStats | null>(null);
  const [pvpTrend, setPvpTrend] = useState<PvpTrendPoint[] | null>(null);
  const [assetsDetail, setAssetsDetail] = useState<AssetDetail[] | null>(null);
  const [marketOrders, setMarketOrders] = useState<MarketOrder[] | null>(null);
  const [planets, setPlanets] = useState<Planet[] | null>(null);
  const [bitacoraData, setBitacoraData] = useState<Bitacora | null>(null);
  const [ratting, setRatting] = useState<RattingDetail | null>(null);
  const [specialRats, setSpecialRats] = useState<SpecialRatsResult | null>(null);
  const [walletData, setWalletData] = useState<WalletView | null>(null);
  const [walletSeries, setWalletSeries] = useState<WalletSeries | null>(null);
  const [networthData, setNetworthData] = useState<NetworthView | null>(null);
  const [skillsData, setSkillsData] = useState<SkillsSummary | null>(null); // por personaje
  const [charDetail, setCharDetail] = useState<CharacterDetail | null>(null); // header rico
  const [factionalData, setFactionalData] = useState<FactionalData | null>(null);
  const [abyssalsData, setAbyssalsData] = useState<AbyssalsData | null>(null);
  const [paperSeries, setPaperSeries] = useState<PaperSeries | null>(null);
  // Piloto a preseleccionar en la sección Cazador (puente desde la ficha del mapa).
  const [cazadorPilot, setCazadorPilot] = useState<string | null>(null);
  // Petición de "pintar rastro en el mapa" desde la sección Cazador (nonce fuerza re-disparo).
  const [mapTrackReq, setMapTrackReq] = useState<{ name: string; nonce: number } | null>(null);
  // Petición de CENTRAR un sistema en el mapa desde otra sección (fase 2 del centrado).
  const [mapFocusReq, setMapFocusReq] = useState<{ sysId: number; nonce: number } | null>(null);
  // Hermano del anterior, para pedir RUTA en vez de foco. Ver `irARuta`.
  const [mapRutaReq, setMapRutaReq] = useState<{ sysId: number; nonce: number } | null>(null);
  const [mapPlanReq, setMapPlanReq] = useState<{ planId: number; nonce: number } | null>(null);
  // E4: el reproductor de una op sobre el mapa. El payload lo arma el visor con lo ya cargado.
  const [opPlayback, setOpPlayback] = useState<OpPlayback | null>(null);
  /** Aviso que hay que abrir en la ficha del mapa, pedido desde el overlay. El `nonce` es lo que
   *  permite volver a pedir EL MISMO aviso: sin él, pinchar dos veces el mismo no haría nada. */
  /** Ref a `changeTab` (definido más abajo) para el listener del aviso flotante. Se declara aquí,
   *  antes del efecto que la usa, aunque se rellene después: el cuerpo del listener corre mucho
   *  más tarde. Ver el porqué de la ref junto a `autoSyncRef`. */
  const changeTabRef = useRef<(t: Tab) => void>(() => {});
  const [mapIntelReq, setMapIntelReq] = useState<{
    sysId: number;
    sysName: string;
    ts: number;
    author: string;
    message: string;
    nonce: number;
  } | null>(null);
  const [contactsData, setContactsData] = useState<ContactRow[] | null>(null);
  const [standingsData, setStandingsData] = useState<StandingRow[] | null>(null);
  const [gSkills, setGSkills] = useState<GlobalSkills | null>(null); // global (otra forma)
  const [assetsData, setAssetsData] = useState<AssetsSummary | null>(null);
  const [jobsData, setJobsData] = useState<JobView[] | null>(null);
  const [mapData, setMapData] = useState<SysActivity[] | null>(null);
  const [assetsMap, setAssetsMap] = useState<Map<number, number> | null>(null);
  const [miningMap, setMiningMap] = useState<Map<number, number> | null>(null);
  const [piMap, setPiMap] = useState<Map<number, PiSystem> | null>(null);
  const [sovMap, setSovMap] = useState<Map<number, SovSystem> | null>(null);
  const [fwMap, setFwMap] = useState<Map<number, FwSystem> | null>(null);
  const [incursions, setIncursions] = useState<Incursion[] | null>(null);
  const [theraConns, setTheraConns] = useState<WhConn[] | null>(null);
  const [assetQuery, setAssetQuery] = useState(""); // búsqueda prefijada de Assets (p. ej. desde el mapa)
  // --- Intel en vivo (logs de chat) ---
  const [intelLines, setIntelLines] = useState<IntelLine[]>([]);
  const [intelAvailChannels, setIntelAvailChannels] = useState<string[]>([]);
  /** El motivo por el que no hay canales, cuando lo hay. `null` = se pudo leer la carpeta.
   *  Distinguir «he mirado y no hay» de «no he podido mirar» es la diferencia entre un cartel que
   *  ayuda y uno que acusa a la carpeta equivocada. */
  const [intelChannelsError, setIntelChannelsError] = useState<string | null>(null);
  const [intelScan, setIntelScan] = useState<IntelFolderScan | null>(null);
  const [intelFolder, setIntelFolder] = useState<string>(() => localStorage.getItem("koru-intel-folder") || "");
  const [intelChannels, setIntelChannels] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("koru-intel-channels") || "[]");
    } catch {
      return [];
    }
  });
  const [intelRecency, setIntelRecency] = useState<number>(() => Number(localStorage.getItem("koru-intel-recency") ?? 30));
  const [intelAlertJumps, setIntelAlertJumps] = useState<number>(() => Number(localStorage.getItem("koru-intel-alert") ?? 5));
  const [intelSound, setIntelSound] = useState<boolean>(() => localStorage.getItem("koru-intel-sound") !== "0");
  const [intelSoundChoice, setIntelSoundChoice] = useState<string>(() => localStorage.getItem("koru-intel-sound-choice") || "double");
  const [intelSoundFile, setIntelSoundFile] = useState<string>(() => localStorage.getItem("koru-intel-sound-file") || "");
  const [intelAnchors, setIntelAnchors] = useState<number[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("koru-intel-anchors") || "[]");
    } catch {
      return [];
    }
  });
  // Sistemas silenciados. Se limpian los ya caducados AL CARGAR: si no, la lista de Ajustes se
  // llenaría de silencios muertos que confunden («¿por qué sale ahí si ya no calla?»).
  const [intelMuted, setIntelMuted] = useState<MutedSystem[]>(() => {
    try {
      const raw: MutedSystem[] = JSON.parse(localStorage.getItem("koru-intel-muted") || "[]");
      const now = Date.now();
      return raw.filter((m) => m.until_ms == null || m.until_ms > now);
    } catch {
      return [];
    }
  });
  const [intelOnlyRange, setIntelOnlyRange] = useState<boolean>(() => localStorage.getItem("koru-intel-onlyrange") === "1");
  // Minutos que vive un avistamiento en el RASTRO del mapa. Separado de `recency` (que gradúa la
  // opacidad de los avisos) porque son dos preguntas distintas: cuánto tiempo un aviso sigue siendo
  // relevante, y cuánto rastro pasado quieres ver detrás del objetivo. 0 = sin caducidad.
  const [intelTrailMin, setIntelTrailMin] = useState<number>(() =>
    Number(localStorage.getItem("koru-intel-trailmin") ?? 60),
  );
  // Interruptor maestro "Intel en vivo": si está ON, el vigilante sigue corriendo aunque mires otras
  // secciones de Koru (no depende de tener abierta la capa intel del mapa). Persistido.
  const [intelLive, setIntelLive] = useState<boolean>(() => {
    const v = localStorage.getItem("koru-intel-live");
    if (v != null) return v === "1";
    // Migración: quien ya tenía canales configurados → activado por defecto.
    try {
      return (JSON.parse(localStorage.getItem("koru-intel-channels") || "[]") as string[]).length > 0;
    } catch {
      return false;
    }
  });
  function toggleIntelLive(v?: boolean) {
    setIntelLive((prev) => {
      const nv = v ?? !prev;
      localStorage.setItem("koru-intel-live", nv ? "1" : "0");
      return nv;
    });
  }
  // Aviso flotante global (toast): visible en cualquier sección cuando salta intel. El sonido y la
  // notificación nativa los dispara MapView/Rust; aquí solo mostramos el toast.
  const [globalAlert, setGlobalAlert] = useState<{ text: string; kind: "intel" | "pi" | "nota" } | null>(
    null,
  );
  const globalAlertTimer = useRef<number | null>(null);
  // kind decide el destino del clic y el estilo: "intel" → mapa/intel (rojo), "pi" → Planetología (ámbar).
  // ⚠️ EL `kind` NO ES DECORACIÓN. El rojo de `intel` es la señal más fuerte de la app —hostiles
  // en local— y gastarla en «compra cristales» la devalúa para cuando de verdad importe. Es el
  // mismo criterio que gobierna el overlay: cada aviso con su peso. Una nota va en `nota`, sin
  // rojo y con su propio destino al pinchar.
  function showGlobalAlert(text: string, kind: "intel" | "pi" | "nota" = "intel") {
    setGlobalAlert({ text, kind });
    if (globalAlertTimer.current) window.clearTimeout(globalAlertTimer.current);
    globalAlertTimer.current = window.setTimeout(() => setGlobalAlert(null), 12000);
  }
  // Al ARRANCAR: colocar el overlay SOLO si el jugador lo dejó encendido. Colocarlo aquí evita
  // que quien lo dejó encendido ayer se lo encuentre hoy donde Tauri decida, que en una ventana
  // sin bordes puede ser fuera de la pantalla útil.
  //
  // ⚠️ CORREGIDO 2026-11-04: aquí decía «la ventana ya no se declara en tauri.conf.json». Es
  // FALSO, y lo era desde hace tiempo —`overlay` sigue declarada ahí, y ahora `minimapa`
  // también—: era un resto del intento de crearla bajo demanda que hubo que abandonar (ver
  // `overlay_enable`). Un comentario que miente es peor que no tener comentario, porque manda a
  // buscar la ventana donde no está. Lo que sí sigue siendo verdad es el fondo: un WebView2
  // oculto cuesta memoria igual, y crear estas ventanas a demanda sigue en el backlog.
  useEffect(() => {
    if (localStorage.getItem("koru-overlay") !== "1") return;
    invoke("overlay_enable", {
      enabled: true,
      monitor: Number(localStorage.getItem("koru-overlay-mon") ?? 0),
      corner: localStorage.getItem("koru-overlay-corner") ?? "tr",
      margin: Number(localStorage.getItem("koru-overlay-margin") ?? 24),
    }).catch(() => {});
  }, []);

  // ★ PUBLICAR TUS PILOTOS, para la ventana del MINIMAPA. Esa ventana no tiene el estado de
  // App, así que lo que necesita tiene que VIAJAR: el evento para lo vivo y localStorage para
  // cuando la ventana abre DESPUÉS (misma webview, mismo origen, mismo almacén).
  //
  // Lo demás NO se publica, a propósito: las ANCLAS ya viven en `koru-intel-anchors` y la
  // ventana las lee sola, y los AVISOS llegan por el mismo `intel-alert` que emite Rust, que en
  // Tauri v2 alcanza a todas las ventanas. Cuantos menos canales, menos cosas que desincronizar.
  //
  // ★★ QUIÉN CUENTA ES LA REGLA DEL INTEL, copiada de `map.tsx` y no inventada aquí: encendido
  //    en «Pilotos que cuentan para la proximidad» y no desconectado. Si ahí no cuenta, en el
  //    minimapa tampoco — un ajuste, no dos. Y lo de «conectado» no es un adorno: ESI devuelve la
  //    última posición conocida aunque el piloto lleve horas fuera, así que sin ese filtro el
  //    minimapa pintaría un fantasma donde no hay nadie.
  useEffect(() => {
    let apagados = new Set<number>();
    try {
      apagados = new Set(JSON.parse(localStorage.getItem("koru-intel-pilots-off") || "[]") as number[]);
    } catch {
      apagados = new Set();
    }
    const pilotos = Object.values(cards)
      .filter((c) => c.system_id != null && c.online !== false && !apagados.has(c.character_id))
      .map((c) => ({ sys: c.system_id as number, nombre: c.name }));
    localStorage.setItem("koru-pilotos", JSON.stringify(pilotos));
    void emit("koru-pilotos", pilotos);
  }, [cards]);

  // Al ARRANCAR, lo mismo que el overlay: encender el minimapa solo si el jugador lo dejó
  // encendido, y ponerlo donde lo dejó.
  useEffect(() => {
    if (localStorage.getItem("koru-minimapa") !== "1") return;
    let pos: { x: number; y: number } | null = null;
    try {
      pos = JSON.parse(localStorage.getItem("koru-minimapa-pos") ?? "null");
    } catch {
      pos = null;
    }
    invoke("minimapa_enable", {
      enabled: true,
      lado: Number(localStorage.getItem("koru-minimapa-lado") ?? 250),
      x: pos?.x ?? null,
      y: pos?.y ?? null,
    }).catch((e) => console.error("[minimapa] no arrancó:", e));
  }, []);
  // Clic en el aviso FLOTANTE (ventana overlay): Rust ya ha traído esta ventana al frente, y aquí
  // solo queda llevar al jugador donde le interesa — la capa de intel del mapa. El `sys_id` viaja
  // en el evento por si más adelante queremos centrar el mapa en ese sistema exacto.
  useEffect(() => {
    const un = listen<{
      sys_id: number;
      system: string;
      ts_ms: number;
      author: string;
      message: string;
    }>("overlay-goto-system", (e) => {
      // PRIMERO la pestaña, luego la capa. `handleOverlayChange` solo cambia la capa del mapa, y
      // si estabas en Bitácora (que es la pestaña de entrada) el mapa NI SIQUIERA está montado:
      // el scroll de abajo no encontraba `.map-wrap` y la ficha del aviso no llegaba a verse.
      // Por la ref, porque este efecto tiene deps vacías: llamando a `changeTab` directamente se
      // usaría el `subject` del primer render y cargaría el mapa del sujeto equivocado.
      changeTabRef.current("mapa");
      handleOverlayChange("intel");
      setMapIntelReq({
        sysId: e.payload.sys_id,
        sysName: e.payload.system,
        ts: e.payload.ts_ms,
        author: e.payload.author,
        message: e.payload.message,
        nonce: Date.now(),
      });
      window.setTimeout(
        () => document.querySelector(".map-wrap")?.scrollIntoView({ behavior: "smooth", block: "start" }),
        60,
      );
    });
    return () => {
      un.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Sembrar carpeta por defecto la primera vez.
  useEffect(() => {
    if (!intelFolder) {
      invoke<string>("default_chatlogs_dir")
        .then((d) => {
          if (d) {
            setIntelFolder(d);
            localStorage.setItem("koru-intel-folder", d);
          }
        })
        .catch(() => {});
    }
  }, []);
  // AL ARRANCAR, decirle al Rust dónde va el overlay. El hilo de intel vive en Rust y no puede leer
  // el `localStorage`, así que sin esto la colocación guardada no existía para él hasta que abrías
  // Ajustes: reiniciabas y el aviso volvía al monitor principal. Los ajustes son del navegador y
  // hay que empujárselos una vez.
  useEffect(() => {
    if (localStorage.getItem("koru-overlay") !== "1") return;
    void invoke("overlay_place", {
      monitor: Number(localStorage.getItem("koru-overlay-mon") ?? 0),
      corner: localStorage.getItem("koru-overlay-corner") ?? "tr",
      margin: Number(localStorage.getItem("koru-overlay-margin") ?? 24),
    }).catch(() => {});
  }, []);

  // Canales disponibles para el selector.
  //
  // ⚠️ ESTO ESTABA ATADO A QUE LA CAPA INTEL DEL MAPA ESTUVIERA ACTIVA, y era el fallo de verdad
  // detrás de «no se encontraron canales» (2026-08-18). Si abrías Ajustes viniendo de cualquier
  // otra pantalla, no se llamaba a nada: la lista se quedaba vacía y el panel afirmaba que no había
  // canales **cuando lo cierto es que no se había mirado**. Se reprodujo con la carpeta correcta en
  // dos máquinas distintas, y nos costó una tarde de diagnóstico persiguiendo rutas y permisos.
  //
  // La condición era una optimización: ahorrarse un `read_dir` mientras no hiciera falta. Ahorraba
  // microsegundos y costaba una afirmación falsa en pantalla.
  useEffect(() => {
    if (!intelFolder) return;
    invoke<IntelFolderScan>("intel_channels", { folder: intelFolder })
      .then((r) => {
        setIntelAvailChannels(r.channels);
        setIntelScan(r);
        setIntelChannelsError(null);
      })
      .catch((e) => {
        setIntelAvailChannels([]);
        setIntelScan(null);
        setIntelChannelsError(String(e));
      });
  }, [intelFolder]);
  // El intel lo vigila ahora un hilo en Rust (start_intel_watch en MapView): emite el evento
  // "intel-lines" que escuchamos aquí para pintar mapa/feed, sin polling JS (no se ralentiza
  // minimizado). Las alertas + notificación nativa las dispara el propio hilo de Rust.
  // ★★ Y DE PASO SE GUARDAN, CRUDAS (`intel_line`). Idea de RoGiz7: hasta ahora Koru guardaba la
  // CONCLUSIÓN (`intel_sightings`: quién, dónde, cuándo) y tiraba el HECHO. Como esa tabla solo se
  // escribe con INSERT OR IGNORE y no tiene un solo DELETE, cada equivocación del troceador se
  // quedaba dentro para siempre y sin forma de rehacerla — una línea que decía «Lucy Lee 1» quedó
  // archivada como «Lucy Lee». Con la línea guardada, arreglar el troceador alcanza hacia atrás.
  //
  // Va AQUÍ y no en el hilo de Rust a propósito: el aviso lo dispara el vigilante, así que escribir
  // por este otro camino **no le añade ni un paso a la alerta**. Ver `intel_record_lines`.
  const intelGuardadasRef = useRef<Set<string>>(new Set());
  const intelGuardarAvisadoRef = useRef(false);
  useEffect(() => {
    const un = listen<IntelLine[]>("intel-lines", (e) => {
      setIntelLines(e.payload);
      // El vigilante reenvía su ventana entera en cada vuelta, así que sin este filtro mandaríamos
      // las mismas líneas cada 3 s. La base de datos las ignoraría igual (la clave las deduplica),
      // pero es trabajo y bloqueo de conexión a cambio de nada.
      const nuevas = e.payload.filter((l) => {
        const k = `${l.channel}|${l.ts_ms}|${l.author}|${l.message}`;
        if (intelGuardadasRef.current.has(k)) return false;
        intelGuardadasRef.current.add(k);
        return true;
      });
      if (nuevas.length === 0) return;
      if (intelGuardadasRef.current.size > 6000) {
        intelGuardadasRef.current = new Set(
          [...intelGuardadasRef.current].slice(-3000),
        );
      }
      // Se manda TODO, también lo que no tiene pilotos: un `clear` o un `WH` son intel de pleno
      // derecho, y sin la línea entera no se puede reconstruir nada después.
      // ⚠️ NO se traga el error. Un `.catch(() => {})` aquí dejaría la tabla vacía sin que nada lo
      // dijera, y la única pista sería una tabla que no crece — exactamente el fallo silencioso que
      // llevamos toda la sesión persiguiendo. Se avisa UNA vez para no llenar la consola.
      invoke<number>("intel_record_lines", { lines: nuevas }).catch((err) => {
        if (!intelGuardarAvisadoRef.current) {
          intelGuardarAvisadoRef.current = true;
          console.error("[intel_line] no se pudieron guardar las líneas:", err);
        }
      });
    });
    return () => {
      un.then((f) => f());
    };
  }, []);
  // Estado REAL del vigilante (lo publica el hilo de Rust en cada vuelta). El panel lo enseña para
  // que un intel muerto NO se vea igual que un intel en calma: ese fue el fallo de fondo.
  const [intelStatus, setIntelStatus] = useState<IntelStatus | null>(null);
  useEffect(() => {
    const tick = () => {
      invoke<IntelStatus>("get_intel_status").then(setIntelStatus).catch(() => {});
    };
    tick();
    const t = window.setInterval(tick, 3000);
    return () => window.clearInterval(t);
  }, []);
  // SONDEO DE POSICIÓN (cada 30 s, solo conectados).
  //
  // Antes de esto, `cards` solo se pedía al arrancar, al hacer login y al hacer logout: la posición
  // de tus pilotos era una foto del momento de abrir Koru. De esa foto colgaba TODO —los puntos del
  // mapa, los saltos del feed de intel y el contexto del aviso flotante—, así que un jugador que
  // llevara horas volando veía distancias medidas desde donde estaba al arrancar. No daba error:
  // daba un número creíble.
  //
  // 30 s porque un salto tarda menos de un minuto en importar, y la caché de `/location/` en ESI es
  // de 5 s: el dato está fresco al otro lado. El coste lo acota Rust (mira `/online/` primero y
  // resuelve nombres solo cuando alguien cambia de sistema).
  useEffect(() => {
    const sondear = () => {
      invoke<PositionUpdate[]>("poll_positions")
        .then((ps) => {
          if (ps.length === 0) return;
          // Lo de siempre, más la hora de confirmación de cada uno: ver `aplicarSondeo`.
          setCards((prev) => aplicarSondeo(prev, ps, Date.now()));
          // ★ N2 del motor humano: notas que han saltado por llegar aquí. Rust ya las marcó (y
          // cerró las de «una vez»), así que esto solo las enseña. Van en la misma respuesta que
          // la posición a propósito: el aviso no puede llegar desincronizado del salto que lo
          // provocó. La regla del overlay se respeta — esto se queda DENTRO de Koru: una nota de
          // «compra cristales» es cosa de estar atracado, y el overlay es para lo que pasa
          // mientras vuelas. Ver documentacion/SPEC_MOTOR_HUMANO.md.
          for (const p of ps) {
            if (!p.fired_notes?.length) continue;
            const donde = p.system_name ? ` · ${p.system_name}` : "";
            const textos = p.fired_notes.slice(0, 2).map((n) => n.body);
            const extra = p.fired_notes.length > 2 ? ` +${p.fired_notes.length - 2}` : "";
            playUnlock();
            showGlobalAlert(`📄 ${tr("Nota")}${donde}: ${textos.join(" · ")}${extra}`, "nota");
          }
        })
        // ⚠️ Antes era `.catch(() => {})`: si el sondeo fallaba, las posiciones se quedaban como
        //    estaban, sin ninguna señal. De momento solo deja rastro; que la pantalla lo diga queda
        //    para otro día (ver el HANDOFF).
        .catch((e) => console.error("[posiciones] el sondeo de posiciones falló; se siguen enseñando las de antes:", e));
    };
    sondear();
    const t = window.setInterval(sondear, POSITION_POLL_MS);
    return () => window.clearInterval(t);
  }, []);

  // Login: Koru no ha podido abrir ningún navegador (pasa en Linux cuando no hay manejador de
  // `https` registrado). NO es un error: el listener del callback sigue esperando, así que basta
  // con que el usuario abra el enlace a mano y el login termina igual.
  // Se copia al portapapeles directamente porque la URL es larguísima y seleccionarla de un cuadro
  // es justo lo que nadie quiere hacer cuando algo ya le ha fallado.
  const [manualUrl, setManualUrl] = useState<string | null>(null);
  const [loginUrl, setLoginUrl] = useState<string | null>(null);

  // Si un enlace externo no se puede abrir (sin navegador en el sistema), `openExternal` ya lo ha
  // copiado al portapapeles; aquí solo se avisa. Mismo principio que el login: nunca dejar un clic
  // sin respuesta.
  useEffect(() => {
    setOpenExternalFallback(() =>
      showGlobalAlert(tr("No se pudo abrir el navegador. El enlace está copiado."), "pi"),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const un = listen<string>("sso-login-url", (e) => setLoginUrl(e.payload));
    return () => {
      un.then((f) => f());
    };
  }, []);

  // Planetología: alarma de extractores (auto_sync ya lanzó la notificación nativa; aquí el toast).
  useEffect(() => {
    const un = listen<string>("pi-alert", (e) => showGlobalAlert(`⛏️ PI: ${e.payload}`, "pi"));
    return () => {
      un.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Bitácora: logros nuevos detectados en auto_sync (Rust ya lanzó la notificación nativa).
  // Aquí sonamos la fanfarria y mostramos un toast con los nombres (el catálogo vive en TS).
  useEffect(() => {
    void ensureNotifPerm(); // que la notif nativa del SO (la dispara Rust) tenga permiso
    const LEVELS = ["", "Bronce", "Plata", "Oro"];
    const un = listen<BitacoraUnlockEvent>("bitacora-unlock", (e) => {
      const list = e.payload?.unlocks ?? [];
      if (list.length === 0) return;
      const parts = list.slice(0, 3).map((u) => {
        const ui = ACH_UI[u.id];
        const name = ui ? tr(ui.label) : u.id;
        const icon = ui?.icon ?? "🏅";
        const lvl = tr(LEVELS[u.level] ?? "");
        return `${icon} ${name}${lvl ? ` (${lvl})` : ""}`;
      });
      const extra = list.length > 3 ? ` +${list.length - 3}` : "";
      const text = `🏅 ${tr("¡Logro desbloqueado!")} ${parts.join(" · ")}${extra}`;
      playUnlock();
      showGlobalAlert(text);
    });
    return () => {
      un.then((f) => f());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  function setIntelCfg(patch: {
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
  }) {
    if (patch.channels !== undefined) {
      setIntelChannels(patch.channels);
      localStorage.setItem("koru-intel-channels", JSON.stringify(patch.channels));
    }
    if (patch.recency !== undefined) {
      setIntelRecency(patch.recency);
      localStorage.setItem("koru-intel-recency", String(patch.recency));
    }
    if (patch.alertJumps !== undefined) {
      setIntelAlertJumps(patch.alertJumps);
      localStorage.setItem("koru-intel-alert", String(patch.alertJumps));
    }
    if (patch.sound !== undefined) {
      setIntelSound(patch.sound);
      localStorage.setItem("koru-intel-sound", patch.sound ? "1" : "0");
    }
    if (patch.folder !== undefined) {
      setIntelFolder(patch.folder);
      localStorage.setItem("koru-intel-folder", patch.folder);
    }
    if (patch.anchors !== undefined) {
      setIntelAnchors(patch.anchors);
      localStorage.setItem("koru-intel-anchors", JSON.stringify(patch.anchors));
    }
    if (patch.muted !== undefined) {
      setIntelMuted(patch.muted);
      localStorage.setItem("koru-intel-muted", JSON.stringify(patch.muted));
    }
    if (patch.onlyRange !== undefined) {
      setIntelOnlyRange(patch.onlyRange);
      localStorage.setItem("koru-intel-onlyrange", patch.onlyRange ? "1" : "0");
    }
    if (patch.trailMin !== undefined) {
      setIntelTrailMin(patch.trailMin);
      localStorage.setItem("koru-intel-trailmin", String(patch.trailMin));
    }
    if (patch.soundChoice !== undefined) {
      setIntelSoundChoice(patch.soundChoice);
      localStorage.setItem("koru-intel-sound-choice", patch.soundChoice);
    }
    if (patch.soundFile !== undefined) {
      setIntelSoundFile(patch.soundFile);
      localStorage.setItem("koru-intel-sound-file", patch.soundFile);
    }
  }
  async function pickIntelSound() {
    try {
      const f = await openDialog({
        title: "Sonido de alerta",
        multiple: false,
        filters: [{ name: "Audio", extensions: ["wav", "mp3", "ogg", "flac", "m4a", "aac"] }],
      });
      if (f && typeof f === "string") setIntelCfg({ soundFile: f, soundChoice: "custom" });
    } catch (e) {
      setError(String(e));
    }
  }
  /** ---- DIAGNÓSTICO PARA SOPORTE ----
   *  El Rust reúne el entorno (sistema, sesión, GPU, cómo se instaló) y AQUÍ se le añade el estado
   *  de Koru — pero **solo contadores y sí/no**, jamás contenido: cuántos personajes, no quiénes;
   *  cuántos canales, no cuáles. Ver el aviso de privacidad en `src-tauri/src/diagnostico.rs`. */
  /** El modal es genérico (título + aviso + texto) porque lo usan DOS cosas: el diagnóstico de
   *  soporte y la sonda de flotas. Las dos generan un texto para pegar, y las dos lo enseñan antes
   *  de copiar — nada va al portapapeles a ciegas. */
  const [diag, setDiag] = useState<{ titulo: string; nota: string; texto: string } | null>(null);
  const [diagCopiado, setDiagCopiado] = useState(false);

  /** ---- SONDA DE FLOTAS (experimento, no feature) ----
   *  Pregunta a ESI si un miembro que NO es el FC puede leer la lista de miembros. De esa respuesta
   *  depende que «con quién vuelas» se pueda construir o haya que deducirlo de otra cosa. Se
   *  pregunta ANTES de diseñar nada: ver `config::scopes::FLOTA`. */
  async function probarFlota() {
    const cid =
      typeof subject === "number"
        ? subject
        : characters.find((c) => c.scopes?.includes("esi-fleets.read_fleet.v1"))?.character_id;
    if (!cid) {
      setError(
        tr("Elige primero un personaje (o concédele el scope de flotas desde «Añadir personaje»)."),
      );
      return;
    }
    // Comprobar el scope ANTES de llamar. ESI contesta 401 y ahí acaba la historia, pero el 401 no
    // dice CÓMO se arregla.
    //
    // 🚨 ESTE TEXTO DECÍA LO CONTRARIO DE LO QUE PASA, y no era un comentario rancio: era el
    //    CONSEJO que se le daba al usuario. Afirmaba que «Set completo» NO trae el scope de flotas
    //    y que había que concederlo suelto — pero `FLOTA` entró en `core_v1()` el 2026-08-19
    //    (config.rs) y desde entonces el set completo SÍ lo trae. Seguir aquel paso a paso era
    //    peor que no hacer nada: un login granular **reemplaza** los scopes, así que el personaje
    //    se quedaba SOLO con el de flotas y perdía todo lo demás. Cazado el 2026-09-16 tirando del
    //    hilo de la etiqueta del botón, que seguía diciendo «experimento».
    //    ➡️ La lección, que es la de siempre en este proyecto: **un cartel que da instrucciones
    //    envejece peor que uno que da información**, porque el usuario las ejecuta.
    const quien = characters.find((c) => c.character_id === cid);
    if (quien && !quien.scopes?.includes("esi-fleets.read_fleet.v1")) {
      setDiag({
        titulo: `🛰 ${tr("Sonda de flotas")}`,
        nota: tr("Todavía no se ha preguntado nada a ESI: falta un paso previo."),
        texto:
          `${quien.name} ${tr("no tiene el scope esi-fleets.read_fleet.v1.")}\n\n` +
          `${tr("«Set completo» SÍ lo incluye desde agosto de 2026. Si este personaje no lo tiene, es que inició sesión antes de esa fecha o con un acceso suelto.")}\n\n` +
          `1. ${tr("Barra superior → «＋ Conceder acceso» → Acceso a: «Set completo (recomendado)» → Iniciar sesión.")}\n` +
          `2. ${tr("⚠️ No uses un acceso suelto para esto: un login granular REEMPLAZA los scopes del personaje y le quitaría los demás.")}\n\n` +
          `${tr("Scopes que tiene ahora")}: ${quien.scopes?.length ?? 0}`,
      });
      setDiagCopiado(false);
      return;
    }
    try {
      const r = await invoke<{
        character_id: number;
        steps: { path: string; status: number; resumen: string }[];
        observado: string;
      }>("probe_fleet", { characterId: cid });
      const cuerpo = r.steps
        .map((s) => `${s.status}  ${s.path}\n      ${s.resumen}`)
        .join("\n");
      setDiag({
        titulo: `🛰 ${tr("Sonda de flotas")}`,
        nota: tr(
          "No lleva la lista de miembros: solo cuántos son y qué campos trae cada uno, que es lo único que hace falta para decidir. Tampoco se envía a ningún sitio.",
        ),
        texto: `${cuerpo}\n\n${r.observado}`,
      });
      setDiagCopiado(false);
    } catch (e) {
      setError(String(e));
    }
  }
  async function abrirDiagnostico() {
    // ---- Lo que SOLO sabe el navegador, y que en Windows es casi todo lo útil ----
    // El `userAgent` trae en una línea la versión de Windows Y la de WebView2 (`Edg/…`), que es el
    // dato número uno cuando algo falla en Windows: el motor lo actualiza el sistema por su cuenta,
    // así que dos usuarios con la misma Koru pueden tener motores distintos.
    const ua = navigator.userAgent;
    const motor = /Edg\/([\d.]+)/.exec(ua)?.[1] ?? /Chrome\/([\d.]+)/.exec(ua)?.[1] ?? "?";
    const so = /\(([^)]+)\)/.exec(ua)?.[1] ?? "";
    // Pantallas y escalado: el fallo del overlay de esta semana era exactamente de esto, y no
    // teníamos forma de saberlo sin preguntar.
    let pantallas = `${window.screen.width}×${window.screen.height} @${window.devicePixelRatio}x`;
    try {
      const ms = await invoke<{ width: number; height: number; is_primary: boolean }[]>("overlay_monitors");
      if (ms.length > 0) {
        pantallas = `${ms.length} · ${ms
          .map((m) => `${m.width}×${m.height}${m.is_primary ? "*" : ""}`)
          .join(" ")} @${window.devicePixelRatio}x`;
      }
    } catch {
      // El overlay puede no existir todavía; con lo del navegador basta.
    }
    const estado: [string, string][] = [
      ["Motor", `WebView ${motor}`],
      ["Plataforma", so],
      ["Pantallas", pantallas],
      ["Personajes", String(characters.length)],
      ["Carpeta de intel", intelFolder ? "definida" : "sin definir"],
      ["Canales detectados", String(intelAvailChannels.length)],
      ["Canales vigilados", String(intelChannels.length)],
      ["Overlay", localStorage.getItem("koru-overlay") === "1" ? "encendido" : "apagado"],
      ["Idioma", localStorage.getItem("koru-lang") ?? "es"],
      ["Tema", localStorage.getItem("koru-theme") ?? "(por defecto)"],
    ];
    try {
      const r = await invoke<{ texto: string }>("diagnostico", { estado });
      setDiag({
        titulo: `🩺 ${tr("Diagnóstico para soporte")}`,
        nota: tr(
          "Esto es TODO lo que se comparte. No incluye nombres de personaje, corporación, sistemas ni rutas con tu nombre de usuario. No se envía a ningún sitio: lo copias tú y lo pegas donde quieras.",
        ),
        texto: r.texto,
      });
      setDiagCopiado(false);
    } catch (e) {
      setError(String(e));
    }
  }

  async function pickIntelFolder() {
    try {
      const dir = await openDialog({ title: "Carpeta de Chatlogs", directory: true, multiple: false });
      if (dir && typeof dir === "string") setIntelCfg({ folder: dir });
    } catch (e) {
      setError(String(e));
    }
  }
  const [factionStd, setFactionStd] = useState<Map<number, number> | null>(null); // faction_id -> standing
  const [agentSystems, setAgentSystems] = useState<Map<number, number> | null>(null); // sys_id -> nivel del mejor agente
  const [myCorpSystems, setMyCorpSystems] = useState<Map<number, number> | null>(null); // sys_id -> nº de tus corps NPC (LP) con estación
  const [agentDetails, setAgentDetails] = useState<Map<number, { id: number; name: string; level: number }[]> | null>(null); // sys_id -> tus agentes ahí
  const [corpDetails, setCorpDetails] = useState<Map<number, { id: number; name: string; lp: number }[]> | null>(null); // sys_id -> tus corps (LP) ahí
  const [rivalsData, setRivalsData] = useState<Rivals | null>(null);
  const [wingData, setWingData] = useState<Wingmates | null>(null);
  /** Ventana de «Con quién vuelas» en días (0 = todo). Vive en App porque la recarga la hace
   *  el mismo efecto que carga la sección: el filtrado es del backend. */
  const [wingDias, setWingDias] = useState(0);
  const [battlesData, setBattlesData] = useState<Battle[] | null>(null);

  // Tabla de killmails paginada/filtrada
  const [kmRows, setKmRows] = useState<KillmailRow[]>([]);
  const [kmTotal, setKmTotal] = useState(0);
  const [kmKind, setKmKind] = useState<"all" | "kill" | "loss">("all");
  const [kmOffset, setKmOffset] = useState(0);

  // Auto-sincronización
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [autoBusy, setAutoBusy] = useState(false);

  const isGlobal = subject === "global";
  // ★ Qué personajes van en la fila de arriba y cuáles tras el «+N». La regla es pura y está probada
  //   aparte (`listaPersonajes.ts` + `scripts/verificar_lista_personajes.mjs`).
  const pjlReparto = repartir(
    characters,
    (id) => cards[id],
    isGlobal ? null : subject,
    (id) => {
      const c = characters.find((x) => x.character_id === id);
      return !!c && CAPS.some((cap) => !c.scopes.includes(cap.scope));
    },
    UMBRAL_RECOGER,
  );
  const pjlRecoge = pjlReparto.recogidos.length > 0;

  async function loadKillmails(subj: number | "global", kind: "all" | "kill" | "loss", offset: number) {
    try {
      const characterId = subj === "global" ? null : subj;
      const page = await invoke<{ rows: KillmailRow[]; total: number }>("get_killmails", {
        characterId,
        kind,
        offset,
        limit: KM_LIMIT,
      });
      setKmRows(page.rows);
      setKmTotal(page.total);
      setKmOffset(offset);
      setKmKind(kind);
    } catch (e) {
      setError(String(e));
    }
  }

  // ★★ EL ARRANQUE ES UNA CARRERA Y LA PERDÍAMOS EN SILENCIO (2026-11-11).
  //
  // El `setup()` de Rust muda la carpeta si toca, abre la BD, lee el sello y prepara el cliente
  // HTTP ANTES de registrar el AppState. La webview ya está viva mientras tanto y llamando. Si una
  // llamada llega antes del `manage()`, Tauri contesta «state not managed» — y esto hacía
  // `setError` y se acababa ahí: la lista de personajes se quedaba VACÍA PARA SIEMPRE, porque
  // nadie vuelve a llamar a `refresh()` por su cuenta.
  //
  // Lo que el usuario ve entonces es Koru sin sus personajes. Y lo que hace es pulsar «Conceder
  // acceso», que es de lo poco que vuelve a pasar por aquí — con lo que los personajes reaparecen
  // y concluye que ha tenido que volver a loguear. Su token estaba intacto todo el rato. Es casi
  // seguro el origen de los avisos de «al abrir Koru tengo que loguear otra vez», y encaja con que
  // pase sobre todo tras una autoactualización: ese es el arranque más frío posible —ejecutable
  // recién escrito, caché de disco vacía y el antivirus mirándolo— o sea el `setup()` más lento.
  //
  // Ya nos mordió en agosto con el tester de Linux y lo dejamos a medias: entonces se arregló el
  // MENSAJE del cartel de Ubicación, no la causa.
  //
  // ➡️ Que el backend tarde un momento en estar listo NO es un error, es un arranque. Se reintenta
  // con espera creciente (~7,75 s en total) y el cartel solo sale si después de todo sigue sin ir.

  async function refresh() {
    let ultimo: unknown = null;
    for (let intento = 0; intento < REINTENTOS_ARRANQUE; intento++) {
      try {
        const list = await invoke<Character[]>("list_characters");
        setCharacters(list);
        // Salió bien: el backend está en pie, así que un cartel de hace un momento ya no describe
        // nada. Se limpia — dejarlo puesto fue justo lo que nos hizo dudar de un Koru que
        // funcionaba.
        setError(null);
        invoke<CharacterCard[]>("get_character_cards")
          // Con la posición anterior conservada si la nueva llega sin sistema, y la hora de cuándo
          // se confirmó cada una: ver `fusionarRefresh` en posiciones.ts.
          .then((cs) => setCards((prev) => fusionarRefresh(prev, cs, Date.now())))
          // Antes `.catch(() => {})`. Un `refresh()` fallido no confirma a nadie (no toca nada); que
          // al menos deje rastro, como el sondeo de posiciones.
          .catch((e) => console.error("[tarjetas] get_character_cards falló; se quedan las tarjetas de antes:", e));
        return;
      } catch (e) {
        ultimo = e;
        if (intento === REINTENTOS_ARRANQUE - 1) break;
        // 250, 500, 1000, 2000, 4000 ms. Corto al principio para que un arranque normal no se note
        // y largo al final para no rendirse en una máquina lenta.
        await new Promise((r) => setTimeout(r, 250 * 2 ** intento));
      }
    }
    setError(String(ultimo));
  }

  function resetData() {
    setStats(null);
    setPvpTrend(null);
    setAssetsDetail(null);
    setMarketOrders(null);
    setPlanets(null);
    setBitacoraData(null);
    setRatting(null);
    setWalletData(null);
    setWalletSeries(null);
    setSkillsData(null);
    setCharDetail(null);
    setFactionalData(null);
    setAbyssalsData(null);
    setPaperSeries(null);
    setContactsData(null);
    setStandingsData(null);
    setGSkills(null);
    setAssetsData(null);
    setJobsData(null);
    setMapData(null);
    setAssetsMap(null);
    setMiningMap(null);
    setPiMap(null);
    setFactionStd(null);
    setAgentSystems(null);
    setMyCorpSystems(null);
    setAgentDetails(null);
    setCorpDetails(null);
    setRivalsData(null);
    setBattlesData(null);
  }

  async function loadAssetsMap(subj: number | "global") {
    try {
      const rows =
        subj === "global"
          ? await invoke<AssetSystem[]>("get_assets_map_global")
          : await invoke<AssetSystem[]>("get_assets_map", { characterId: subj });
      const m = new Map<number, number>();
      for (const r of rows) m.set(r.system_id, r.count);
      setAssetsMap(m);
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadMiningMap(subj: number | "global") {
    try {
      const rows =
        subj === "global"
          ? await invoke<AssetSystem[]>("get_mining_map_global")
          : await invoke<AssetSystem[]>("get_mining_map", { characterId: subj });
      const m = new Map<number, number>();
      for (const r of rows) m.set(r.system_id, r.count);
      setMiningMap(m);
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadPiMap(subj: number | "global") {
    try {
      const rows =
        subj === "global"
          ? await invoke<PiSystem[]>("get_pi_map_global")
          : await invoke<PiSystem[]>("get_pi_map", { characterId: subj });
      const m = new Map<number, PiSystem>();
      for (const r of rows) m.set(r.system_id, r);
      setPiMap(m);
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadSov() {
    try {
      const rows = await invoke<SovSystem[]>("get_sov_systems");
      const m = new Map<number, SovSystem>();
      for (const r of rows) m.set(r.system_id, r);
      setSovMap(m);
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadFw() {
    try {
      const rows = await invoke<FwSystem[]>("get_fw_systems");
      const m = new Map<number, FwSystem>();
      for (const r of rows) m.set(r.solar_system_id, r);
      setFwMap(m);
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadIncursions() {
    try {
      setIncursions(await invoke<Incursion[]>("get_incursions"));
    } catch (e) {
      setError(String(e));
    }
  }

  async function loadThera() {
    try {
      setTheraConns(await invoke<WhConn[]>("get_thera_connections"));
    } catch (e) {
      setError(String(e));
    }
  }

  // Standings con facciones NPC del personaje activo (para la capa de standings del mapa).
  async function loadFactionStd(subj: number | "global") {
    if (subj === "global") {
      setFactionStd(new Map());
      return;
    }
    try {
      const rows = await invoke<StandingRow[]>("get_standings", { characterId: subj });
      const m = new Map<number, number>();
      for (const r of rows) if (r.kind === "faction") m.set(r.id, r.standing);
      setFactionStd(m);
    } catch {
      setFactionStd(new Map());
    }
  }

  // Sistemas donde tienes agentes (de tus standings tipo "agent") → color por nivel (agents.json del SDE).
  async function loadMyAgents(subj: number | "global") {
    if (subj === "global") {
      setAgentSystems(new Map());
      setAgentDetails(new Map());
      return;
    }
    try {
      const rows = await invoke<StandingRow[]>("get_standings", { characterId: subj });
      // ⚠️ `agents.json` son 525 KB y esta función corre en CADA cambio de personaje: se bajaba
      // entero cada vez. Por staticJson va una sola vez por sesión, y la comparte con Misiones.
      const meta = await loadJson<Record<string, { s: number; l: number }>>("/agents.json", {});
      const m = new Map<number, number>();
      const det = new Map<number, { id: number; name: string; level: number }[]>();
      for (const r of rows) {
        if (r.kind !== "agent") continue;
        const a = meta[String(r.id)];
        if (!a || a.s == null) continue;
        m.set(a.s, Math.max(m.get(a.s) ?? 0, a.l ?? 0));
        const list = det.get(a.s) ?? [];
        list.push({ id: r.id, name: r.name ?? `Agente ${r.id}`, level: a.l ?? 0 });
        det.set(a.s, list);
      }
      setAgentSystems(m);
      setAgentDetails(det);
    } catch {
      setAgentSystems(new Map());
      setAgentDetails(new Map());
    }
  }

  // Sistemas donde tus corps NPC con LP tienen estaciones (dónde gastar LP / operan tus agentes).
  async function loadMyCorps(subj: number | "global") {
    if (subj === "global") {
      setMyCorpSystems(new Map());
      setCorpDetails(new Map());
      return;
    }
    try {
      const lp = await invoke<{ corporation_id: number; corporation_name: string | null; loyalty_points: number }[]>(
        "get_loyalty",
        { characterId: subj },
      );
      const data = await loadJson<Record<string, { s: number[]; f: number | null }>>(
        "/npc_corp_systems.json",
        {},
      );
      const m = new Map<number, number>();
      const det = new Map<number, { id: number; name: string; lp: number }[]>();
      for (const c of lp) {
        const info = data[String(c.corporation_id)];
        if (!info) continue;
        const nm = c.corporation_name ?? `Corp ${c.corporation_id}`;
        for (const sid of info.s) {
          m.set(sid, (m.get(sid) ?? 0) + 1);
          const list = det.get(sid) ?? [];
          list.push({ id: c.corporation_id, name: nm, lp: c.loyalty_points });
          det.set(sid, list);
        }
      }
      setMyCorpSystems(m);
      setCorpDetails(det);
    } catch {
      setMyCorpSystems(new Map());
      setCorpDetails(new Map());
    }
  }

  function handleOverlayChange(o: MapOverlay) {
    setMapOverlay(o);
    if (o === "assets" && !assetsMap) loadAssetsMap(subject);
    if (o === "mineria" && !miningMap) loadMiningMap(subject);
    if (o === "pi" && !piMap) loadPiMap(subject);
    if (o === "soberania" && !sovMap) loadSov();
    if (o === "fw" && !fwMap) loadFw();
    if (o === "incursion" && !incursions) loadIncursions();
    if (o === "wormholes" && !theraConns) loadThera();
    if (o === "standings" && !factionStd) loadFactionStd(subject);
    if (o === "agentes" && !agentSystems) loadMyAgents(subject);
    if (o === "corps_npc" && !myCorpSystems) loadMyCorps(subject);
  }

  async function loadMap(subj: number | "global") {
    try {
      const d =
        subj === "global"
          ? await invoke<SysActivity[]>("get_pvp_map_global")
          : await invoke<SysActivity[]>("get_pvp_map", { characterId: subj });
      setMapData(d);
    } catch (e) {
      setError(String(e));
    }
  }

  /* ---- GRABADOR DE FLOTAS ----
   *
   *  El intervalo vive AQUÍ y no en la sección a propósito: una grabación no puede pararse porque
   *  el usuario se vaya a mirar el mapa — que además es justo lo que va a hacer durante una op.
   *  Si Koru se cierra, el sondeo para y el hueco queda declarado en `ticks`, que es lo honesto:
   *  fingir que se grabó lo que no se miró sería peor que el hueco. */
  const [opEstado, setOpEstado] = useState<OpEstado | null>(null);
  const [opBusy, setOpBusy] = useState(false);
  const [opErr, setOpErr] = useState<string | null>(null);
  // La flota en vivo para el mapa: el roster ENTERO (quién, nave, sistema), refrescado con cada
  // sondeo. Vive AQUÍ y no en el mapa por lo mismo que el intervalo de grabación: la op no es del
  // mapa. Con esto el mapa pinta los anillos verdes Y llena su pestaña «Flota» — una sola fuente.
  const [fleetRoster, setFleetRoster] = useState<Roster | null>(null);
  useEffect(() => {
    if (!opEstado?.grabando) {
      setFleetRoster(null); // sin op no hay nada: vacío honesto, no el eco de la op anterior
      return;
    }
    invoke<Roster>("fleet_op_roster", { opId: opEstado.op_id })
      .then(setFleetRoster)
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opEstado?.grabando, opEstado?.op_id, opEstado?.ticks]);

  // Al arrancar: ¿quedó una grabación abierta? Si Koru se cerró a mitad de una op, la op sigue viva
  // y hay que retomarla, no perderla.
  useEffect(() => {
    invoke<[number, number, number] | null>("fleet_op_activa")
      .then((a) => {
        if (!a) return;
        const [op_id, fleet_id, boss_id] = a;
        setOpEstado({
          op_id,
          fleet_id,
          boss_id,
          grabando: true,
          miembros: 0,
          cambios: 0,
          sistemas: 0,
          ticks: 0,
          aviso: null,
        });
      })
      .catch((e) => console.warn("fleet_op_activa", e));
  }, []);

  useEffect(() => {
    if (!opEstado?.grabando) return;
    const op = opEstado.op_id;
    let vivo = true;
    const tic = async () => {
      try {
        const r = await invoke<OpEstado>("fleet_op_tick", { opId: op });
        if (!vivo) return;
        setOpEstado(r);
        setOpErr(null);
      } catch (e) {
        // NO se traga: un sondeo que falla en silencio deja una grabación que parece viva y está
        // muerta. Se enseña y se sigue intentando — un fallo de red no debe cerrar la op.
        if (vivo) setOpErr(String(e));
      }
    };
    void tic(); // primer sondeo ya, para que la sección no nazca vacía
    const id = window.setInterval(tic, TICK_SEG * 1000);
    return () => {
      vivo = false;
      window.clearInterval(id);
    };
    // Solo depende del id de la op: meter `opEstado` entero reiniciaría el intervalo en cada sondeo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opEstado?.op_id, opEstado?.grabando]);

  async function opStart(characterId: number, name: string) {
    setOpBusy(true);
    setOpErr(null);
    try {
      setOpEstado(
        await invoke<OpEstado>("fleet_op_start", {
          characterId,
          name: name || null,
        }),
      );
    } catch (e) {
      setOpErr(String(e));
    } finally {
      setOpBusy(false);
    }
  }

  async function opStop() {
    if (!opEstado) return;
    setOpBusy(true);
    try {
      await invoke("fleet_op_stop", { opId: opEstado.op_id });
      setOpEstado({ ...opEstado, grabando: false });
    } catch (e) {
      setOpErr(String(e));
    } finally {
      setOpBusy(false);
    }
  }

  /** Recarga «Con quién vuelas» con otra ventana.
   *
   *  Existe en vez de dejar que lo haga el efecto de la sección por una razón concreta: `loadTab`
   *  leería `wingDias` del CIERRE anterior y pediría la ventana vieja — el clásico «he pulsado 1 año
   *  y me ha salido lo de antes», que además parecería un fallo del backend. Aquí el valor viaja
   *  como argumento y no hay estado desfasado que valga. */
  async function loadWingmates(d: number) {
    setWingDias(d);
    setWingData(null);
    setSectionBusy(true);
    try {
      setWingData(
        await invoke<Wingmates>("get_wingmates", {
          characterId: subject === "global" ? null : subject,
          desdeDias: d > 0 ? d : null,
        }),
      );
    } catch (e) {
      setError(String(e));
    } finally {
      setSectionBusy(false);
    }
  }

  // `silent` = refresco en segundo plano (tras un sync): NO muestra el skeleton de carga ni
  // borra/lanza errores, para no resetear scroll/selección ni interrumpir al usuario.
  async function loadTab(subj: number | "global", t: Tab, silent = false) {
    if (!silent) {
      setError(null);
      setSectionBusy(true);
    }
    try {
      if (subj === "global") {
        if (t === "pvp") {
          setStats(await invoke<PvpStats>("get_pvp_stats_global"));
          setPvpTrend(await invoke<PvpTrendPoint[]>("get_pvp_trend_global"));
        }
        if (t === "rivales") setRivalsData(await invoke<Rivals>("get_rivals", { characterId: null }));
        if (t === "vuelas")
          setWingData(
            await invoke<Wingmates>("get_wingmates", {
              characterId: null,
              desdeDias: wingDias > 0 ? wingDias : null,
            }),
          );
        if (t === "batallas") setBattlesData(await invoke<Battle[]>("get_battles", { characterId: null }));
        if (t === "patrimonio") setNetworthData(await invoke<NetworthView>("get_networth_global"));
        if (t === "wallet") {
          setWalletData(await invoke<WalletView>("get_wallet_global"));
          invoke<WalletSeries>("get_wallet_series_global").then(setWalletSeries).catch(() => {});
        }
        if (t === "skills") setGSkills(await invoke<GlobalSkills>("get_skills_global"));
        if (t === "assets") {
          // ★ EN PARALELO, no en serie. El detalle no necesita el resumen para nada, pero estaba
          // esperándolo: la sección se hacía esperar a sí misma. Y cada uno PINTA EN CUANTO LLEGA,
          // así los KPI de arriba salen sin aguardar a la tabla, que es la parte gorda.
          // (El wallet, tres líneas más arriba, ya lo hacía bien: aquí solo se iguala.)
          const pRes = invoke<AssetsSummary>("get_assets_global");
          const pDet = invoke<AssetDetail[]>("get_assets_detail_global");
          pRes.then(setAssetsData);
          pDet.then(setAssetsDetail);
          await Promise.all([pRes, pDet]);
        }
        if (t === "comercio") setMarketOrders(await invoke<MarketOrder[]>("get_market_orders_global"));
        if (t === "planetologia") setPlanets(await invoke<Planet[]>("get_planets_global"));
        if (t === "bitacora")
          setBitacoraData(await invoke<Bitacora>("get_bitacora", { characterId: null }));
        if (t === "rateo") {
          setRatting(await invoke<RattingDetail>("get_ratting_global"));
          setSpecialRats(null);
          invoke<SpecialRatsResult>("get_special_rats", { characterId: null })
            .then(setSpecialRats)
            .catch(() => setSpecialRats(null));
          // Papeles (estimado): serie global; el inventario por ubicación es por personaje (null en global).
          setAbyssalsData(null);
          invoke<PaperSeries>("get_paper_series_global")
            .then(setPaperSeries)
            .catch(() => setPaperSeries(null));
        }
        if (t === "industria") {
          setJobsData(await invoke<JobView[]>("get_industry_global"));
        }
      } else {
        const characterId = subj;
        if (t === "pvp") {
          setStats(await invoke<PvpStats>("get_pvp_stats", { characterId }));
          setPvpTrend(await invoke<PvpTrendPoint[]>("get_pvp_trend", { characterId }));
        }
        if (t === "rivales") setRivalsData(await invoke<Rivals>("get_rivals", { characterId }));
        if (t === "vuelas")
          setWingData(
            await invoke<Wingmates>("get_wingmates", {
              characterId,
              desdeDias: wingDias > 0 ? wingDias : null,
            }),
          );
        if (t === "batallas") setBattlesData(await invoke<Battle[]>("get_battles", { characterId }));
        if (t === "patrimonio") setNetworthData(await invoke<NetworthView>("get_networth", { characterId }));
        if (t === "wallet") {
          setWalletData(await invoke<WalletView>("get_wallet", { characterId }));
          invoke<WalletSeries>("get_wallet_series", { characterId })
            .then(setWalletSeries)
            .catch(() => {});
        }
        if (t === "skills") {
          setSkillsData(await invoke<SkillsSummary>("get_skills", { characterId }));
          invoke<CharacterDetail>("get_character_detail", { characterId })
            .then(setCharDetail)
            .catch(() => setCharDetail(null));
        }
        if (t === "assets") {
          // Mismo cambio que en la vista global: en paralelo y pintando cada uno al llegar.
          const pRes = invoke<AssetsSummary>("get_assets", { characterId });
          const pDet = invoke<AssetDetail[]>("get_assets_detail", { characterId });
          pRes.then(setAssetsData);
          pDet.then(setAssetsDetail);
          await Promise.all([pRes, pDet]);
        }
        if (t === "comercio") setMarketOrders(await invoke<MarketOrder[]>("get_market_orders", { characterId }));
        if (t === "planetologia") setPlanets(await invoke<Planet[]>("get_planets", { characterId }));
        if (t === "bitacora")
          setBitacoraData(await invoke<Bitacora>("get_bitacora", { characterId }));
        if (t === "rateo") {
          setRatting(await invoke<RattingDetail>("get_ratting", { characterId }));
          setSpecialRats(null);
          invoke<SpecialRatsResult>("get_special_rats", { characterId })
            .then(setSpecialRats)
            .catch(() => setSpecialRats(null));
          // Papeles (estimado): serie + inventario por ubicación (get_abyssals acumula el snapshot diario).
          invoke<PaperSeries>("get_paper_series", { characterId })
            .then(setPaperSeries)
            .catch(() => setPaperSeries(null));
          invoke<AbyssalsData>("get_abyssals", { characterId })
            .then(setAbyssalsData)
            .catch(() => setAbyssalsData(null));
        }
        if (t === "factional")
          setFactionalData(await invoke<FactionalData>("get_factional", { characterId }));
        if (t === "abyssals") {
          setAbyssalsData(await invoke<AbyssalsData>("get_abyssals", { characterId }));
          invoke<PaperSeries>("get_paper_series", { characterId })
            .then(setPaperSeries)
            .catch(() => setPaperSeries(null));
        }
        if (t === "contactos") {
          setContactsData(await invoke<ContactRow[]>("get_contacts", { characterId }));
          invoke<StandingRow[]>("get_standings", { characterId })
            .then(setStandingsData)
            .catch(() => setStandingsData([]));
        }
        if (t === "industria") {
          const c = characters.find((x) => x.character_id === subj);
          if (c?.scopes.includes(SCOPE.jobs))
            setJobsData(await invoke<JobView[]>("get_industry", { characterId }));
        }
      }
    } catch (e) {
      if (!silent) setError(String(e));
    } finally {
      if (!silent) setSectionBusy(false);
    }
  }

  // Titular PvP (para el dock), se carga siempre al cambiar de sujeto aunque la pestaña no sea PvP.
  async function loadHeadline(subj: number | "global") {
    try {
      const s =
        subj === "global"
          ? await invoke<PvpStats>("get_pvp_stats_global")
          : await invoke<PvpStats>("get_pvp_stats", { characterId: subj });
      setStats(s);
    } catch {
      /* silencioso */
    }
  }

  function changeSubject(subj: number | "global") {
    setSubject(subj);
    resetData();
    // resetData acaba de vaciar TODO el estado → lo «visitado» ya no tiene datos detrás. Sin esta
    // línea, volver a una pestaña tras cambiar de sujeto refrescaría en silencio sobre la nada.
    tabsVisitadas.current.clear();
    loadMap(subj);
    loadHeadline(subj);
    loadTab(subj, tab);
    if (tab === "pvp") loadKillmails(subj, kmKind, 0);
    if (mapOverlay === "standings") loadFactionStd(subj);
    if (mapOverlay === "agentes") loadMyAgents(subj);
    if (mapOverlay === "corps_npc") loadMyCorps(subj);
  }

  /** Pestañas ya visitadas con el sujeto actual. Volver a una NO enseña el esqueleto de carga:
   *  se refresca en SILENCIO con los datos de la última visita delante (mismo `silent` que usa el
   *  auto-sync). El esqueleto solo tiene sentido cuando aún no hay nada que enseñar — y el
   *  parpadeo de `sectionBusy` re-renderizaba el árbol entero dos veces, mapa de 5.000 nodos
   *  incluido: era LO LENTO de cambiar de pestaña, no los datos. */
  const tabsVisitadas = useRef(new Set<string>());
  function changeTab(t: Tab) {
    setTab(t);
    if (t === "pvp") loadKillmails(subject, kmKind, 0);
    const clave = `${subject}:${t}`;
    const silencioso = tabsVisitadas.current.has(clave);
    tabsVisitadas.current.add(clave);
    loadTab(subject, t, silencioso);
  }

  /** LA FICHA DE PILOTO — se abre desde cualquier sitio donde haya un nombre (roster de ops,
   *  Con quién vuelas, Social…). Estado a nivel App porque los llamantes viven en secciones
   *  distintas y la ficha es UNA (mismo patrón que verEnMapa). */
  const [fichaPiloto, setFichaPiloto] = useState<{ name: string; id?: number | null } | null>(null);
  const abrirFicha = (name: string, id?: number | null) => setFichaPiloto({ name, id });

  /** Ir a Social CON UNA PERSONA (deep-link desde la ficha): salta a la sección y le pasa el
   *  nombre para que filtre la lista y abra el 1:1 si existe. Mismo patrón que `mapFocusReq`:
   *  petición con nonce, porque la sección puede montarse DESPUÉS de pedirlo y una petición
   *  perdida en silencio es peor que ninguna. */
  const [socialFocusReq, setSocialFocusReq] = useState<{ nombre: string; nonce: number } | null>(
    null,
  );
  function verEnSocial(nombre: string) {
    changeTab("social");
    setSocialFocusReq({ nombre, nonce: Date.now() });
  }

  /** «Ver en el mapa» desde cualquier sección: salta a la pestaña Mapa y centra el sistema
   *  (focusSystem, con su animación y su pulso). El scroll arriba es porque el mapa vive en la
   *  parte alta del stage y las tablas de las secciones suelen dejarte abajo. */
  function verEnMapa(sysId: number) {
    changeTab("mapa");
    setMapFocusReq({ sysId, nonce: Date.now() });
    window.setTimeout(
      () => document.querySelector(".section-header")?.scrollIntoView({ behavior: "smooth", block: "start" }),
      60,
    );
  }

  /** «Ver el plan en el mapa» desde Escalaciones: abre el plan entero en Navegación (orden,
   *  márgenes, arrastre). Ver `planReq` en map.tsx.
   *  ⚠️ SIN `changeTab`: el mapa y Navegación viven en el stage, montados siempre encima de la
   *     sección. Cambiar a «mapa» hacía desaparecer Escalaciones de debajo, y es justo la que se
   *     quiere tener a mano mientras se mira el plan. Cambiar de sección no cargaba nada del mapa
   *     (`loadTab` no tiene rama «mapa»), así que no hay nada que se deje de cargar. */
  function irAPlan(planId: number) {
    setMapPlanReq({ planId, nonce: Date.now() });
    irANavegacion();
  }
  /** «Trazar la ruta hasta ahí» desde Escalaciones: abre el planificador con el destino puesto —sus
   *  saltos, el intel que haya EN esa ruta y el zKill de cada sistema; ver `rutaReq` en map.tsx— y
   *  deja la sección debajo, como `irAPlan`. Hasta el 28-11 cambiaba a «mapa» como `verEnMapa`; su
   *  único llamante es Escalaciones. */
  function irARuta(sysId: number) {
    setMapRutaReq({ sysId, nonce: Date.now() });
    irANavegacion();
  }
  /** Lleva la vista hasta Navegación. ⚠️ La sección no existe hasta que el mapa enciende la Ruta
   *  (efecto de `planReq` / `rutaReq` y otro render), así que se reintenta unos frames en vez de un
   *  `setTimeout` a ojo. Si al final no aparece, se dice en consola: un botón que no lleva a ningún
   *  sitio sin decir nada es el fallo que no se ve. */
  function irANavegacion(intento = 0) {
    const nav = document.querySelector(".nav-section");
    if (nav) {
      nav.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (intento < 30) {
      window.requestAnimationFrame(() => irANavegacion(intento + 1));
      return;
    }
    console.error("[escalaciones] Navegación no apareció tras abrir el plan o la ruta: no se pudo llevar la vista hasta ella.");
  }

  // Latidos de datos: las vistas piden parte de sus datos con `invoke` propio, y esos efectos
  // solo se relanzaban al cambiar de sujeto/sección — la gráfica abierta se quedaba congelada
  // aunque el auto-sync o un escaneo trajeran datos nuevos. Estos contadores van en las deps de
  // esos efectos: sube el contador → la vista abierta se refresca sola. Dos fuentes, dos ticks.
  const [syncTick, setSyncTick] = useState(0); // tras cada auto-sync (datos ESI)
  const [glTick, setGlTick] = useState(0); // tras cada escaneo de gamelogs completado

  async function runAutoSync() {
    if (autoBusy) return;
    setAutoBusy(true);
    try {
      const r = await invoke<{
        killmails: number;
        wallet: number;
        mining: number;
        prices: number;
        snapshots: number;
        jobs: number;
        contracts: number;
        pi_programs: number;
        asset_events: number; // I1 inventario: cambios grabados (lo normal es 0)
        fired_notes?: Note[]; // N2b: notas que esperaban una llegada
        fired_steps?: {
          step_id: number;
          step_body: string;
          note_id: number;
          note_body: string;
          type_id: number;
          /** >1 = llegó, pero varias tareas lo esperaban y NO se tocó ninguna. */
          candidatos: number;
          /** Lo que pedía la tarea y lo que hay ahora. `completa` = ya llega, y se tachó. */
          qty: number;
          tiene: number;
          completa: boolean;
        }[];
        errors?: string[];
      }>("auto_sync");
      // Errores parciales (antes se tragaban): visibles en consola para diagnóstico.
      if (r.errors?.length) console.warn("auto_sync con errores:", r.errors);
      // N2b: llegó lo que alguien esperaba. Mismo toast azul que las notas de llegada — un
      // recordatorio tuyo no es una amenaza, y el rojo se reserva para lo que puede matarte.
      if (r.fired_notes?.length) {
        const textos = r.fired_notes.slice(0, 2).map((n) => n.body);
        const extra = r.fired_notes.length > 2 ? ` +${r.fired_notes.length - 2}` : "";
        playUnlock();
        showGlobalAlert(`📄 ${tr("Ya está aquí")}: ${textos.join(" · ")}${extra}`, "nota");
      }
      // ★ N4 fase 2: tareas de un proyecto tachadas solas al llegar el objeto. Dos avisos
      // distintos a propósito: uno dice lo que Koru HA HECHO, el otro dice lo que NO ha podido
      // hacer. Mezclarlos convertiría «no supe a cuál apuntarlo» en «ya está resuelto».
      if (r.fired_steps?.length) {
        const hechas = r.fired_steps.filter((f) => f.candidatos <= 1 && f.completa);
        const ambiguas = r.fired_steps.filter((f) => f.candidatos > 1);
        // Va llegando, pero aún no son todas. Se dice el avance y no se tacha nada: dar por
        // cumplido lo que solo está a medias es justo el error que hace inútil un proyecto.
        const parciales = r.fired_steps.filter((f) => f.candidatos <= 1 && !f.completa);
        if (hechas.length) {
          playUnlock();
          const t = hechas.slice(0, 2).map((f) => `${f.step_body} (${f.note_body})`);
          const mas = hechas.length > 2 ? ` +${hechas.length - 2}` : "";
          showGlobalAlert(`✅ ${tr("Tachado del proyecto")}: ${t.join(" · ")}${mas}`, "nota");
        }
        for (const p of parciales) {
          showGlobalAlert(
            `📦 ${p.step_body} (${p.note_body}): ${p.tiene}/${p.qty}`,
            "nota",
          );
        }
        for (const a of ambiguas) {
          showGlobalAlert(
            `❔ ${tr("Ha llegado algo que esperaban VARIAS tareas: elige tú a cuál apuntarlo")
              .replace("VARIAS", String(a.candidatos))}`,
            "nota",
          );
        }
      }
      setLastSync(Date.now());
      // refrescar la vista actual con lo nuevo, en segundo plano (sin skeleton ni resetear scroll)
      loadHeadline(subject);
      loadMap(subject);
      loadTab(subject, tab, true);
      setSyncTick((t) => t + 1); // y las peticiones internas de la vista abierta (minería, tops…)
      void tailGamelog(); // el gamelog también late (ver abajo); en segundo plano, no bloquea el sync
      // SOCIAL: mantener fresco lo que él ya abrió. El PRIMER escaneo es un botón a propósito
      // (leer conversaciones privadas es un acto deliberado); una vez dado ese paso, refrescar en
      // cada sync es mantenimiento — y barato: con social_file+mtime solo se decodifica lo nuevo.
      if (intelFolder && localStorage.getItem("koru-social-scanned") === "1") {
        invoke("social_scan", { folder: intelFolder }).catch(() => {});
      }
    } catch (e) {
      setError(String(e));
    } finally {
      setAutoBusy(false);
    }
  }

  /** Cola del gamelog tras cada auto-sync.
   *
   *  POR QUÉ: ESI se sincroniza solo cada 30 min, pero el gamelog SOLO se leía al pulsar «Escanear»
   *  en Ajustes. Resultado: las vistas mezclaban un Total de ESI fresco con líneas de gamelog
   *  viejas, y eso no daba error — daba un **0 creíble**. RoGiz7 lo cazó minando: 1,98M m³ de ESI
   *  ese día y «Crítico (gamelog): 0», leído como «no tuviste críticos» cuando era «no lo he
   *  mirado». Misma enfermedad que el intel mudo, otra vista.
   *
   *  Es barato porque `scan_gamelogs` ya es INCREMENTAL (parse-once + tail por offset): los ficheros
   *  sin bytes nuevos se saltan por mtime+size, así que la pasada normal no lee los 6,6 GB.
   *
   *  TRES PUERTAS, y ninguna es cosmética:
   *   1. Sin carpeta configurada → nada. No adivinamos dónde están sus logs.
   *   2. Sin escaneo previo (`get_gamelog_status` = 0) → nada. El PRIMERO sí lee todo el histórico
   *      (40 min) y eso lo pide él, no se lo lanzamos por sorpresa.
   *   3. Con reparse pendiente → nada. Una migración de datos deja marcado un parse limpio que se
   *      hace «en el próximo escaneo»: si el próximo escaneo lo dispara el sync, una release nueva
   *      te tira 40 min de reescaneo en mitad de una partida. El incremental es automático;
   *      **el reparse entero lo pides tú**, desde Ajustes.
   *
   *  La carpeta se lee de `localStorage` a propósito: es donde vive (`koru-gamelog-folder`), y por
   *  eso esto va aquí y no en `auto_sync` — Rust no puede leerla. */
  async function tailGamelog() {
    if (gamelogScan.running) return; // el de Ajustes está en marcha: escriben los mismos offsets
    const folder = localStorage.getItem("koru-gamelog-folder");
    if (!folder) return; // puerta 1
    gamelogScan.running = true;
    try {
      if (!(await invoke<number>("get_gamelog_status"))) return; // puerta 2
      if (await invoke<boolean>("get_logi_reparse_pending")) return; // puerta 3
      const r = await invoke<{ files_scanned: number }>("scan_gamelogs", { folder });
      // Solo refrescamos si de verdad entraron bytes nuevos: `files_scanned` cuenta los ficheros que
      // traían algo (los que no cambian salen por mtime+size antes de contarse).
      if (r.files_scanned > 0) {
        setGlTick((t) => t + 1);
        loadTab(subject, tab, true);
      }
    } catch (e) {
      // No molestamos con un modal por esto, pero tampoco se traga: un fallo mudo aquí es
      // exactamente el bug que veníamos a matar.
      console.warn("cola del gamelog tras el sync:", e);
    } finally {
      gamelogScan.running = false;
    }
  }

  // Ref siempre apuntando al runAutoSync actual (para que el timer use el sujeto/pestaña vigentes).
  const autoSyncRef = useRef(runAutoSync);
  autoSyncRef.current = runAutoSync;
  // Mismo motivo para `changeTab`: lo llama el listener del aviso flotante, que se registra UNA vez
  // (deps vacías) y si no se quedaría con el sujeto del primer render.
  changeTabRef.current = changeTab;

  // Carga inicial: global por defecto + auto-sync.
  useEffect(() => {
    refresh();
    loadMap("global");
    loadHeadline("global");
    loadTab("global", "bitacora"); // Bitácora es ahora la landing por defecto
    loadKillmails("global", "all", 0);
    // ★ EL SYNC DE ARRANQUE ESPERA UN POCO, y no es una manía: está MEDIDO.
    //
    // El auto_sync recorre los nueve personajes pidiendo killmails, wallet, industria, PI y las
    // skills. Lanzado a la vez que la primera pantalla, tu petición compite con todo eso por la
    // conexión y por el límite de ESI. Entrar en Assets recién abierto Koru costaba 12,1 s; con el
    // sync ya terminado, 7,2 s. **Cinco segundos que no eran de la sección, eran de la carrera.**
    //
    // Doce segundos de espera no le quitan nada al sync —su intervalo normal es de media hora— y
    // se los devuelven enteros a lo primero que abre el usuario, sea la sección que sea.
    // 🚨 Y NO ALINEAR ESTO AL RELOJ. La fase del intervalo la pone CADA USUARIO al abrir Koru
    //    (arranque + 12 s), así que los sync de la gente caen repartidos por el reloj sin que
    //    nadie lo haya coordinado. Parece un detalle y es lo que nos mantiene fuera del problema
    //    que CCP nombró en su dev blog de agosto-2025: el rate limiting que están preparando
    //    apunta a los PICOS en la hora y la media hora, con `/assets/` recibiendo cinco veces su
    //    tráfico normal. Una app que sincronizara «en punto» sumaría a ese pico con todos sus
    //    usuarios a la vez.
    //    ⚠️ Así que si algún día a alguien le parece más limpio cuadrarlo a :00 y :30, ESO es
    //    exactamente lo que no hay que hacer. Sale bien hoy por un efecto lateral —el retraso de
    //    12 s se puso por rendimiento de la primera pantalla, no por repartir carga—, y lo que
    //    está bien por accidente se rompe por accidente.
    const primerSync = window.setTimeout(() => autoSyncRef.current(), 12_000);
    const sync = window.setInterval(() => autoSyncRef.current(), AUTO_SYNC_MS);
    return () => {
      window.clearTimeout(primerSync);
      window.clearInterval(sync);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleLogin(feat?: string) {
    const useFeat = typeof feat === "string" ? feat : feature;
    setBusy(true);
    setError(null);
    try {
      await invoke<LoginOutcome>("login", { feature: useFeat });
      await refresh();
      loadMap(subject);
      loadTab(subject, tab);
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleCancelLogin() {
    // El backend deja de esperar el callback (~0.4s) → el login() rechaza y se desbloquea la UI.
    try {
      await invoke("cancel_login");
    } catch {
      /* noop */
    }
  }

  /* ★★ CERRAR SESIÓN, EN DOS PASOS — decisión suya, y el modelo es el propio EVE.
   *
   *  El botón único de antes mezclaba dos deseos distintos: «que Koru deje de mirar a este alt» y
   *  «quiero que no quede rastro». Y encima hacía mal el segundo: borraba 10 de las 44 tablas con
   *  `character_id` y se dejaba 34 —assets, contratos, industria, PI, flotas, gamelogs…—, o sea
   *  que decía borrar tus datos y borraba una cuarta parte.
   *
   *  PASO 1 · retirar el acceso: se va el token, no se va ni una fila. Deja de sincronizar y su
   *  histórico se sigue viendo entero.
   *  PASO 2 · borrar sus datos: irreversible, y solo aparece cuando ya está desconectado. Ofrece
   *  copia de seguridad ANTES, y dice en claro lo que NO se lleva. */
  async function handleRevoke(id: number) {
    setError(null);
    try {
      await invoke("character_revoke", { characterId: id });
      await refresh();
    } catch (e) {
      setError(String(e));
    }
  }

  /** Personaje con el borrado definitivo pedido pero sin confirmar. `null` = nadie. */
  const [borrarId, setBorrarId] = useState<number | null>(null);

  async function handlePurge(id: number) {
    setError(null);
    try {
      const filas = await invoke<{ tabla: string; filas: number }[]>("character_purge", {
        characterId: id,
      });
      setBorrarId(null);
      if (subject === id) changeSubject("global");
      await refresh();
      // El informe NO es decoración: un borrado que no dice qué borró es exactamente el problema
      // que este cambio viene a arreglar. Si no salió ninguna fila, también se dice.
      const total = filas.reduce((a, f) => a + f.filas, 0);
      setDiag({
        titulo: `🗑️ ${tr("Datos borrados")}`,
        nota: `${total.toLocaleString()} ${tr("filas borradas en")} ${filas.length} ${tr("tablas")}`,
        texto:
          filas.map((f) => `${f.filas.toLocaleString().padStart(9)}  ${f.tabla}`).join("\n") ||
          tr("No había ninguna fila que borrar."),
      });
    } catch (e) {
      setError(String(e));
    }
  }

  /* Acciones PvP/Wallet sobre el personaje activo (id = subject cuando no es global) */
  async function handleSync(id: number) {
    setSectionBusy(true);
    setError(null);
    try {
      const n = await invoke<number>("sync_killmails", { characterId: id });
      await loadTab(id, "pvp");
      await loadMap(id);
      await loadKillmails(id, kmKind, 0);
      alert(`Sincronización completada. ${n} killmails nuevos.`);
    } catch (e) {
      setError(String(e));
    } finally {
      setSectionBusy(false);
    }
  }
  async function handleSyncFull(id: number) {
    setSectionBusy(true);
    setProgress({ processed: 0, page: 0 });
    setError(null);
    const start = Date.now();
    setElapsed(0);
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    const unlisten = await listen<[number, number]>("km_progress", (e) =>
      setProgress({ processed: e.payload[0], page: e.payload[1] })
    );
    try {
      const n = await invoke<number>("sync_killmails_full", { characterId: id });
      await loadTab(id, "pvp");
      await loadMap(id);
      await loadKillmails(id, kmKind, 0);
      alert(`Histórico sincronizado. ${n} killmails nuevos.`);
    } catch (e) {
      setError(String(e));
    } finally {
      unlisten();
      window.clearInterval(timer);
      setProgress(null);
      setSectionBusy(false);
    }
  }

  async function handleCancelSync() {
    try {
      await invoke("cancel_sync");
    } catch (e) {
      setError(String(e));
    }
  }
  async function handleReprocess(id: number) {
    setSectionBusy(true);
    setProgress({ processed: 0, page: 0 });
    setError(null);
    const unlisten = await listen<number>("reprocess_progress", (e) =>
      setProgress({ processed: e.payload, page: 0 })
    );
    try {
      const n = await invoke<number>("reprocess_killmails");
      await loadTab(id, "pvp");
      await loadMap(id);
      await loadKillmails(id, kmKind, 0);
      alert(`Reprocesados ${n} killmails (daño, final blow, nave víctima).`);
    } catch (e) {
      setError(String(e));
    } finally {
      unlisten();
      setProgress(null);
      setSectionBusy(false);
    }
  }

  async function handleExport(id: number, name: string) {
    setError(null);
    try {
      const csv = await invoke<string>("export_pvp_csv", { characterId: id });
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `pvp_${name}_${id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(String(e));
    }
  }

  async function handleSyncMining(id: number) {
    setSectionBusy(true);
    setError(null);
    try {
      const n = await invoke<number>("sync_mining", { characterId: id });
      setMiningMap(null); // se recargará si el overlay de minería está activo
      if (mapOverlay === "mineria") loadMiningMap(id);
      alert(`Minería sincronizada. ${n} entradas guardadas/actualizadas.`);
    } catch (e) {
      setError(String(e));
    } finally {
      setSectionBusy(false);
    }
  }

  async function handleSyncWallet(id: number) {
    setSectionBusy(true);
    setError(null);
    try {
      const n = await invoke<number>("sync_wallet", { characterId: id });
      await loadTab(id, "wallet");
      alert(`Wallet sincronizada. ${n} movimientos nuevos.`);
    } catch (e) {
      setError(String(e));
    } finally {
      setSectionBusy(false);
    }
  }

  const activeCharObj = isGlobal ? null : characters.find((x) => x.character_id === subject) ?? null;
  const subjectScopes = activeCharObj?.scopes ?? [];
  const subjectId = typeof subject === "number" ? subject : 0;
  // ★ POR QUÉ la capa Ubicación está vacía, MIRÁNDOLO en vez de suponerlo. El cartel viejo decía
  //   siempre «falta el permiso» y las otras dos causas se disfrazaban de esa; el tester de Linux
  //   lo "arregló" reconcediendo acceso, que funcionaba por un motivo distinto (forzar la recarga
  //   de tarjetas). Ver koru-ubicacion-vacia-tras-actualizar.
  const ubicacionMotivo: UbicacionMotivo = (() => {
    const lista = isGlobal ? Object.values(cards) : cards[subjectId] ? [cards[subjectId]] : [];
    if (lista.some((c) => c.system_id != null)) return "ok";
    if (lista.length === 0) return "cargando";
    const conScope = lista.filter((c) => c.scopes?.includes("esi-location.read_location.v1"));
    if (conScope.length === 0) return "sin-scope";
    if (conScope.every((c) => c.online === false)) return "desconectados";
    return "sin-posicion";
  })();
  const subjectName = isGlobal ? "Global" : activeCharObj?.name ?? `#${subject}`;

  // ----- Barra de estado: actividad en curso (log inferior) -----
  const isSyncingHistory = progress !== null;
  const working = isSyncingHistory || autoBusy || busy || sectionBusy;
  let statusText: string;
  let liveSync = false;
  if (isSyncingHistory) {
    statusText = `${tr("Sincronizando histórico…")} ${fmtSp(progress!.processed)} killmails${
      progress!.page > 0 ? ` (${tr("página")} ${progress!.page})` : ""
    } · ${elapsed}s — ${tr("no cierres la app")}`;
  } else if (autoBusy) {
    statusText = tr("Sincronizando datos…");
  } else if (busy) {
    statusText = tr("Esperando inicio de sesión con EVE…");
  } else if (sectionBusy) {
    statusText = tr("Cargando sección…");
  } else if (error) {
    statusText = error;
  } else if (lastSync) {
    statusText = tr("Listo");
    liveSync = true;
  } else {
    statusText = tr("Listo");
  }

  // La config de intel la consumen DOS sitios: el panel pequeño del mapa (lo de «ahora mismo»)
  // y la pestaña Ajustes → Intel (lo que se pone una vez). Se arma aquí una sola vez para que
  // no haya dos objetos que puedan divergir.
  const intelCfg: IntelConfig = {
    lines: intelLines,
    availChannels: intelAvailChannels,
    channelsError: intelChannelsError,
    scan: intelScan,
    channels: intelChannels,
    folder: intelFolder,
    recency: intelRecency,
    alertJumps: intelAlertJumps,
    sound: intelSound,
    anchors: intelAnchors,
    muted: intelMuted,
    onlyRange: intelOnlyRange,
    trailMin: intelTrailMin,
    soundChoice: intelSoundChoice,
    soundFile: intelSoundFile,
    live: intelLive,
    status: intelStatus,
    onToggleLive: () => toggleIntelLive(),
    onIntelAlert: showGlobalAlert,
    onClearAlert: () => setGlobalAlert(null),
    onConfig: setIntelCfg,
    onPickFolder: pickIntelFolder,
    onSetFolder: (dir: string) => setIntelCfg({ folder: dir }),
    onPickSound: pickIntelSound,
  };

  return (
    <main className="shell">
      {/* Un modo degradado que no se anuncia es un misterio para quien lo sufre y para quien da
          soporte: «a mí se me ve raro» sin saber por qué. Se dice una vez, arriba del todo, y se
          puede cerrar. */}
      {modoSeguro && (
        <div className="graf-aviso">
          <span>
            {tr(
              "Koru ha arrancado en modo gráfico compatible porque el intento anterior no llegó a mostrar la ventana. Todo funciona, pero el dibujado va por un camino más lento.",
            )}
          </span>
          <button className="sys-close" onClick={() => setModoSeguro(false)} title={tr("Entendido")}>
            ✕
          </button>
        </div>
      )}
      {/* Vista previa del diagnóstico. Se ENSEÑA antes de copiar a propósito: nada va al
          portapapeles a ciegas, y así se ve exactamente qué se comparte. */}
      {diag !== null && (
        <div className="modal-backdrop" onClick={() => setDiag(null)}>
          <div className="diag-modal" onClick={(e) => e.stopPropagation()}>
            <div className="intel-detail-head">
              <strong>{diag.titulo}</strong>
              <button className="sys-close" onClick={() => setDiag(null)}>✕</button>
            </div>
            <p className="small muted" style={{ margin: "0.2rem 0 0.5rem" }}>
              {diag.nota}
            </p>
            <textarea className="diag-texto" readOnly value={diag.texto} rows={14} />
            <div className="ida-btn-row">
              <button
                className="ida-btn ida-primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(diag.texto);
                    setDiagCopiado(true);
                  } catch {
                    // Sin permiso de portapapeles no se pierde nada: el texto está a la vista y
                    // se puede seleccionar a mano. Decirlo es mejor que un botón que no hace nada.
                    setDiagCopiado(false);
                    setError(tr("No se pudo copiar solo. Selecciona el texto y cópialo a mano."));
                  }
                }}
              >
                {diagCopiado ? `✓ ${tr("Copiado")}` : tr("Copiar")}
              </button>
              <button className="ida-btn" onClick={() => setDiag(null)}>
                {tr("Cerrar")}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* ----- BARRA SUPERIOR (antes rail) ----- */}
      <header className="topbar">
        <div className="tb-brand">
          <h1>Koru</h1>
          <span className="muted small">EVE · stats</span>
          <AppVersionTag />
        </div>

        <button
          className={`subject-global tb-global ${isGlobal ? "active" : ""}`}
          onClick={() => changeSubject("global")}
          title={tr("Vista global (todos los personajes)")}
        >
          🌌 {tr("Global")} <span className="muted">· {characters.length}</span>
        </button>

        <div className="tb-chars">
          {characters.length === 0 && <span className="muted small">{tr("Aún no hay personajes.")}</span>}
          {/* En el orden de `repartir` (alfabético sin mayúsculas), no en el de llegada. */}
          {pjlReparto.fila.map((id) => characters.find((c) => c.character_id === id)!).map((c) => {
            const card = cards[c.character_id];
            const sel = subject === c.character_id;
            const missing = CAPS.filter((cap) => !c.scopes.includes(cap.scope));
            return (
              <Fragment key={c.character_id}>
              <div
                className={`pj-chip ${sel ? "selected" : ""}`}
                onClick={() => changeSubject(c.character_id)}
                title={missing.length ? `${c.name} · falta acceso: ${missing.map((m) => m.label).join(", ")}` : c.name}
              >
                <img
                  className="pj-portrait"
                  src={`https://images.evetech.net/characters/${c.character_id}/portrait?size=64`}
                  alt={c.name}
                />
                {missing.length > 0 && <span className="pj-warn" title={tr("Falta acceso a alguna sección")}>!</span>}
                {/* Punto verde SOLO con `online === true` y solo cuando la fila está recogida: ahí
                    es lo que explica por qué está en la fila. `null` (no se sabe) no lleva punto. */}
                {pjlRecoge && conectado(card) && <span className="pjl-punto" title={tr("Conectado")} />}
                {/* nave actual (N1-b): mini-render en la esquina del chip */}
                {card?.ship_type_id != null && (
                  <img
                    className="pj-ship"
                    src={`https://images.evetech.net/types/${card.ship_type_id}/render?size=32`}
                    alt=""
                    title={card.ship_type_name ?? ""}
                    loading="lazy"
                  />
                )}
                {/* tarjeta expandida en hover */}
                <div className="pj-pop">
                  <img
                    className="pj-pop-portrait"
                    src={`https://images.evetech.net/characters/${c.character_id}/portrait?size=128`}
                    alt=""
                  />
                  <div className="pj-pop-info">
                    <strong className="mini-name">{c.name}</strong>
                    <div className="mini-line">
                      {card?.corporation_id && (
                        <img
                          className="corp-logo"
                          src={`https://images.evetech.net/corporations/${card.corporation_id}/logo?size=32`}
                          alt=""
                          title={card.corporation_name ?? ""}
                        />
                      )}
                      {card?.alliance_id && (
                        <img
                          className="corp-logo"
                          src={`https://images.evetech.net/alliances/${card.alliance_id}/logo?size=32`}
                          alt=""
                          title={card.alliance_name ?? ""}
                        />
                      )}
                      <span className="muted">{card?.corporation_name ?? "…"}</span>
                    </div>
                    <div className="mini-sys muted">
                      {card?.system_name ? `📍 ${card.system_name}` : ""}
                    </div>
                    {card?.ship_type_id != null && (
                      <div className="pj-pop-ship muted">
                        <img
                          src={`https://images.evetech.net/types/${card.ship_type_id}/render?size=64`}
                          alt=""
                          loading="lazy"
                        />
                        <span>
                          {card.ship_type_name ?? tr("Nave actual")}
                          {card.ship_name ? ` · “${card.ship_name}”` : ""}
                        </span>
                      </div>
                    )}
                    {missing.length > 0 && (
                      <div className="pj-missing">
                        <span className="small">⚠️ {tr("Falta acceso")}: {missing.map((m) => m.label).join(", ")}</span>
                        <button
                          className="pj-addscope"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLogin("core");
                          }}
                          title={tr("Volver a iniciar sesión con el set completo para conceder los scopes que faltan")}
                        >
                          {busy ? tr("Esperando login…") : tr("Añadir acceso")}
                        </button>
                      </div>
                    )}
                    {/* PASO 1 · mientras tiene acceso, lo único que se ofrece es desconectar. */}
                    {!c.sin_acceso && (
                      <button
                        className="danger pj-logout"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRevoke(c.character_id);
                        }}
                        title={tr(
                          "Koru deja de pedirle nada a EVE. Su histórico se queda entero y lo puedes seguir consultando.",
                        )}
                      >
                        {tr("Desconectar de EVE")}
                      </button>
                    )}
                    {/* PASO 2 · ya desconectado: se dice en qué estado está y se ofrece el borrado. */}
                    {c.sin_acceso && borrarId !== c.character_id && (
                      <div className="pj-missing pj-off">
                        <span className="small">
                          🔌 {tr("Desconectado. Su histórico sigue aquí y ya no sincroniza.")}
                        </span>
                        <button
                          className="danger pj-logout"
                          onClick={(e) => {
                            e.stopPropagation();
                            setBorrarId(c.character_id);
                          }}
                        >
                          {tr("Borrar sus datos")}
                        </button>
                      </div>
                    )}
                    {borrarId === c.character_id && (
                      <div className="pj-missing" onClick={(e) => e.stopPropagation()}>
                        <span className="small">
                          ⚠️ <strong>{tr("Esto no se puede deshacer.")}</strong>{" "}
                          {tr(
                            "Se borra todo lo que Koru guarda de este personaje: assets, contratos, industria, PI, wallet, minería, killmails, gamelogs, posición y estudios.",
                          )}
                        </span>
                        {/* Lo que NO se borra, dicho ANTES y no en la letra pequeña de después.
                            ⚠️ La primera redacción decía «no se borran las ops de flota que grabó»,
                            y prometía de más: la GRABACIÓN se queda (va por `boss_id`), pero sus
                            filas de dentro —`fleet_member_state` y `fleet_member_event`— sí llevan
                            `character_id` y el barrido se las lleva. Se lee como «la op queda
                            intacta» y no queda intacta. */}
                        <span className="small muted">
                          {tr(
                            "NO se borran tus conversaciones de Social ni las notas que le tengas puestas: eso es tuyo, no suyo. Las ops de flota que grabó tampoco se borran, pero él desaparece de dentro: su nave y sus movimientos se van con el resto.",
                          )}
                        </span>
                        <button onClick={handleBackup}>
                          {tr("Hacer copia de seguridad antes")}
                        </button>
                        <button
                          className="danger"
                          onClick={() => handlePurge(c.character_id)}
                        >
                          {tr("Borrar definitivamente")}
                        </button>
                        <button onClick={() => setBorrarId(null)}>{tr("Cancelar")}</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {/* El nombre del elegido, SIEMPRE a la vista: con veinte retratos redondos no se
                  sabía cuál estaba elegido. Largo, se corta con «…» y el completo va en el title. */}
              {sel && (
                <span className="pjl-nombre" title={c.name}>
                  {c.name}
                </span>
              )}
              </Fragment>
            );
          })}
          {pjlRecoge && (
            <div className="pjl-wrap">
              <button
                ref={pjlBtnRef}
                className={`pjl-mas ${pjlOpen ? "active" : ""}`}
                onClick={() => {
                  setPjlQ("");
                  setPjlOpen((v) => !v);
                }}
                title={
                  pjlReparto.avisoRecogidos
                    ? tr("Ver todos los personajes. A alguno de los recogidos le falta acceso a alguna sección.")
                    : tr("Ver todos los personajes")
                }
              >
                +{pjlReparto.recogidos.length}
                {/* Recoger no puede tapar un aviso: si un recogido tiene el «!», lo lleva el botón. */}
                {pjlReparto.avisoRecogidos && <span className="pj-warn pjl-warn">!</span>}
              </button>
              {pjlOpen && (
                <div className="pjl-panel" ref={pjlPanelRef}>
                  <input
                    ref={pjlInputRef}
                    className="pjl-buscar"
                    value={pjlQ}
                    placeholder={tr("Nombre, corp., sistema o nave")}
                    onChange={(e) => setPjlQ(e.target.value)}
                    onKeyDown={(e) => {
                      // Enter elige el PRIMERO de lo que se ve: los conectados van arriba.
                      if (e.key !== "Enter") return;
                      const g = agrupar(filtrar(characters, (id) => cards[id], pjlQ), (id) => cards[id]);
                      const primero = g.conectados[0] ?? g.resto[0];
                      if (primero) {
                        changeSubject(primero.character_id);
                        setPjlOpen(false);
                      }
                    }}
                  />
                  {(() => {
                    const g = agrupar(filtrar(characters, (id) => cards[id], pjlQ), (id) => cards[id]);
                    if (g.conectados.length === 0 && g.resto.length === 0) {
                      return <div className="muted small pjl-vacio">{tr("Ningún personaje coincide.")}</div>;
                    }
                    const fila = (c: (typeof characters)[number]) => {
                      const card = cards[c.character_id];
                      const falta = CAPS.some((cap) => !c.scopes.includes(cap.scope));
                      return (
                        <div
                          key={c.character_id}
                          className={`pjl-fila ${subject === c.character_id ? "selected" : ""}`}
                          onClick={() => {
                            changeSubject(c.character_id);
                            setPjlOpen(false);
                          }}
                        >
                          <span className="pjl-retrato">
                            <img src={`https://images.evetech.net/characters/${c.character_id}/portrait?size=64`} alt="" />
                            {conectado(card) && <span className="pjl-punto" />}
                          </span>
                          <span className="pjl-datos">
                            <span className="pjl-fila-nombre">
                              {c.name}
                              {falta && (
                                <span className="pjl-fila-warn" title={tr("Falta acceso a alguna sección")}>
                                  {" "}!
                                </span>
                              )}
                            </span>
                            <span className="muted small">
                              {[card?.system_name, card?.ship_type_name].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        </div>
                      );
                    };
                    return (
                      <>
                        {g.conectados.length > 0 && (
                          <>
                            <div className="pjl-grupo">
                              {tr("Conectados")} · {g.conectados.length}
                            </div>
                            {g.conectados.map(fila)}
                          </>
                        )}
                        {g.resto.length > 0 && (
                          <>
                            {/* Sin nadie en «Conectados», el único grupo no es un «resto» de nada. */}
                            <div className="pjl-grupo">
                              {g.conectados.length > 0 ? tr("Resto") : tr("Todos")} · {g.resto.length}
                            </div>
                            {g.resto.map(fila)}
                          </>
                        )}
                      </>
                    );
                  })()}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="tb-spacer" />

        <select
          className="tb-theme"
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
          title={tr("Idioma")}
        >
          <option value="es">🇪🇸 ES</option>
          <option value="en">🇬🇧 EN</option>
        </select>

        {/* Desplegable PROPIO, no `<select>`: el nativo no admite `<img>` y los escudos de facción
            eran imposibles. Ver themePicker.tsx. */}
        <ThemePicker value={theme} onChange={setTheme} />

        {updateVersion && (
          <button
            className="tb-update"
            onClick={() => void handleUpdate()}
            disabled={updating}
            title={tr("Descargar e instalar la actualización y reiniciar")}
          >
            {updating ? tr("Actualizando…") : `⬇️ ${tr("Actualizar a")} v${updateVersion}`}
          </button>
        )}

        <button
          className="sync-now tb-sync"
          onClick={runAutoSync}
          disabled={autoBusy}
          title={tr("Sincronizar ahora")}
        >
          ⟳
        </button>

        <div className="tb-settings">
          <button
            ref={settingsBtnRef}
            className={`tb-settings-toggle ${settingsOpen ? "active" : ""}`}
            onClick={() => (settingsOpen ? setSettingsOpen(false) : openSettings())}
            title={tr("Ajustes")}
          >
            ⚙️
          </button>
          {settingsOpen && (
            <div
              className="tb-settings-panel"
              style={settingsPos ? { top: settingsPos.top } : undefined}
            >
              <div className="tb-settings-inner" ref={settingsPanelRef}>
                {/* Barra de pestañas: agrupa los seis bloques que antes iban apilados en un
                    desplegable estrecho. Cada uno tenía su tabla/opciones comprimidas; con el panel
                    ancho y por pestañas se leen bien. */}
                <div className="tb-settings-tabs" role="tablist">
                  {(
                    [
                      { k: "inicio", ic: "🧭", label: tr("Empezar") },
                      { k: "copias", ic: "💾", label: tr("Copias") },
                      { k: "logs", ic: "📜", label: tr("Logs de EVE") },
                      { k: "mapa", ic: "🗺️", label: tr("Mapa") },
                      { k: "medallas", ic: "🎖️", label: tr("Medallas") },
                      { k: "intel", ic: "📡", label: tr("Intel") },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.k}
                      role="tab"
                      className={`tb-settings-tab${settingsTab === t.k ? " active" : ""}`}
                      onClick={() => setSettingsTab(t.k)}
                    >
                      {t.ic} {t.label}
                    </button>
                  ))}
                </div>

                <div className="tb-settings-tabbody">
            {settingsTab === "inicio" && (
              <>
                <div className="tb-settings-title small muted">{tr("Primeros pasos")}</div>
                <button
                  className="tb-settings-item"
                  onClick={() => {
                    setGuiaAbierta(true);
                    setSettingsOpen(false);
                  }}
                >
                  <span className="tb-si-ic">🧭</span>
                  <span className="tb-si-tx">
                    <strong>{tr("Ver la guía de inicio")}</strong>
                    <span className="muted small">
                      {tr(
                        "Qué necesita Koru para funcionar y qué sabe hacer ya sin cuenta. Se puede abrir siempre, no solo la primera vez.",
                      )}
                    </span>
                  </span>
                </button>
                {/* El interruptor va en Ajustes y no dentro de la guía: es una preferencia, y las
                    preferencias se buscan aquí. */}
                <button
                  className="tb-settings-item"
                  onClick={() => {
                    const v = !pistas;
                    setPistasActivas(v);
                    setPistas(v);
                  }}
                >
                  <span className="tb-si-ic">{pistas ? "💡" : "🌑"}</span>
                  <span className="tb-si-tx">
                    <strong>
                      {pistas
                        ? tr("Pistas en las secciones: activadas")
                        : tr("Pistas en las secciones: apagadas")}
                    </strong>
                    <span className="muted small">
                      {tr(
                        "Una sola pista por sección, señalando lo que más cuesta encontrar. Al volver a activarlas reaparecen también las que hayas ido callando.",
                      )}
                    </span>
                  </span>
                </button>
                {/* ★ UN interruptor para dos comportamientos, y el texto los dice LOS DOS. Que la
                    X deje de cerrar es una sorpresa desagradable si no se avisa; avisada, es una
                    consecuencia de algo que has pedido tú. */}
                <button
                  className="tb-settings-item"
                  disabled={enMarcha === null}
                  onClick={() => {
                    const v = !enMarcha;
                    invoke<boolean>("autostart_set", { enabled: v })
                      // Se pinta lo que responde el SISTEMA, no lo que pedimos: si el cambio no
                      // cuajó (permisos, política, un antivirus), el interruptor se queda donde
                      // estaba en vez de mentir.
                      .then(setEnMarcha)
                      .catch((e) => {
                        // Y si falla, SE DICE. Un interruptor que vuelve solo a su sitio sin
                        // explicar nada es indistinguible de uno roto — y el motivo (permisos,
                        // política del equipo, o estar en compilación de desarrollo) es justo lo
                        // que necesita saber quien lo ha pulsado.
                        setEnMarcha(enMarcha);
                        setDiag({
                          titulo: `⚙️ ${tr("Mantener Koru en marcha")}`,
                          nota: tr("No se ha podido cambiar. El sistema respondió esto:"),
                          texto: String(e),
                        });
                      });
                  }}
                >
                  <span className="tb-si-ic">{enMarcha ? "🟢" : "⚪"}</span>
                  <span className="tb-si-tx">
                    <strong>
                      {enMarcha
                        ? tr("Mantener Koru en marcha: activado")
                        : tr("Mantener Koru en marcha: desactivado")}
                    </strong>
                    <span className="muted small">
                      {enMarcha
                        ? tr(
                            "Koru arranca con el sistema, directo a la bandeja y sin abrir ventana. El botón de cerrar lo esconde ahí en vez de salir: para salir del todo, botón derecho en el icono de la bandeja → Salir.",
                          )
                        : tr(
                            "Koru solo ve lo que pasa mientras está abierto: el intel, tu posición y los cambios de tus hangares dejan hueco cuando lo cierras, y ese hueco no se recupera. Activándolo arranca con el sistema y se queda en la bandeja, sin molestar.",
                          )}
                    </span>
                  </span>
                </button>
                {/* ★ PROBAR LOS AVISOS. Aquí porque es donde primero hacen falta —si Koru se
                    esconde, el aviso es lo único que te dice dónde ha ido—, pero sirve para
                    todos: los del intel salen por el mismo sitio. Separa las dos causas que se
                    confunden: que el sistema lo rechace, o que lo silencie. */}
                {/* ★ CUÁNTO LE PEDIMOS A ESI. Aquí y no escondido en un log porque la pregunta
                    «¿estamos apretando de más?» se la puede hacer cualquiera que use Koru con
                    muchos personajes, no solo nosotros. */}
                <button
                  className="tb-settings-item"
                  onClick={() => {
                    invoke<{
                      cache: number;
                      ok2xx: number;
                      nm304: number;
                      err4xx: number;
                      err5xx: number;
                      fichas: number;
                      minutos: number;
                      fichas_15min: number;
                      err_rutas: string[];
                    }>("esi_gasto")
                      .then((g) =>
                        setDiag({
                          titulo: `📡 ${tr("Cuánto le pedimos a EVE")}`,
                          nota: `${g.fichas_15min.toFixed(0)} ${tr("fichas por ventana de 15 min")} · ${g.minutos} ${tr("min en marcha")}`,
                          texto: [
                            `${String(g.cache).padStart(7)}  ${tr("servidas por la caché de Koru (no salieron)")}`,
                            `${String(g.ok2xx).padStart(7)}  ${tr("respuestas con datos nuevos")}  ×2`,
                            `${String(g.nm304).padStart(7)}  ${tr("«no ha cambiado» (ETag)")}  ×1`,
                            `${String(g.err4xx).padStart(7)}  ${tr("errores 4xx")}  ×5`,
                            `${String(g.err5xx).padStart(7)}  ${tr("errores 5xx")}  ×0`,
                            "",
                            `${String(g.fichas).padStart(7)}  ${tr("fichas gastadas en total")}`,
                            "",
                            // El «cuáles». Varias llamadas se tragan su error a propósito, así que
                            // sin esta lista los 4xx eran invisibles aunque fueran el mayor gasto.
                            ...(g.err_rutas.length
                                ? [`${tr("Lo que está fallando:")}`, ...g.err_rutas.map((r) => `   ${r}`), ""]
                                : []),
                            tr(
                              "CCP pone los topes entre 1.000 y 1.800 fichas por ventana de 15 minutos, y las fichas vuelven al cubo pasados esos 15 minutos. Ojo: la cifra de arriba es la MEDIA desde que arrancó Koru, no un pico.",
                            ),
                          ].join("\n"),
                        }),
                      )
                      .catch((e) => setError(String(e)));
                  }}
                >
                  <span className="tb-si-ic">📡</span>
                  <span className="tb-si-tx">
                    <strong>{tr("Cuánto le pedimos a EVE")}</strong>
                    <span className="muted small">
                      {tr(
                        "Peticiones que salen de verdad y lo que cuestan, para saber si Koru está apretando de más.",
                      )}
                    </span>
                  </span>
                </button>
                <button
                  className="tb-settings-item"
                  onClick={() => {
                    invoke("aviso_probar")
                      .then(() =>
                        setDiag({
                          titulo: `🔔 ${tr("Probar los avisos")}`,
                          nota: tr("Aviso enviado sin errores."),
                          texto: tr(
                            "Si NO ha aparecido nada junto al reloj, el aviso salió bien y es Windows quien lo está silenciando. Míralo en Configuración → Sistema → Notificaciones: que estén activadas, que Koru aparezca en la lista con el permiso puesto, y que no tengas el Modo Concentración encendido.",
                          ),
                        }),
                      )
                      .catch((e) =>
                        setDiag({
                          titulo: `🔔 ${tr("Probar los avisos")}`,
                          nota: tr("El sistema no ha aceptado el aviso. Respondió esto:"),
                          texto: String(e),
                        }),
                      );
                  }}
                >
                  <span className="tb-si-ic">🔔</span>
                  <span className="tb-si-tx">
                    <strong>{tr("Probar los avisos")}</strong>
                    <span className="muted small">
                      {tr(
                        "Manda un aviso de prueba al sistema. Si no lo ves aparecer, Koru te dice si lo rechazó el sistema o si lo está silenciando Windows.",
                      )}
                    </span>
                  </span>
                </button>
              </>
            )}
            {settingsTab === "intel" && (
              <>
                <IntelSettings intel={intelCfg} />
                <OverlaySettings />
              </>
            )}
            {settingsTab === "copias" && (
              <>
              <div className="tb-settings-title small muted">{tr("Datos y copia de seguridad")}</div>
              <button className="tb-settings-item" onClick={handleBackup}>
                <span className="tb-si-ic">💾</span>
                <span className="tb-si-tx">
                  <strong>{tr("Crear copia de seguridad")}</strong>
                  <span className="small muted">
                    {tr("Guarda TODO tu histórico local en un archivo: flotas y sus películas, Social, intel, PvP, wallet, minería, patrimonio, notas…")}
                  </span>
                </span>
              </button>
              <button className="tb-settings-item" onClick={handleRestore}>
                <span className="tb-si-ic">↺</span>
                <span className="tb-si-tx">
                  <strong>{tr("Restaurar copia de seguridad")}</strong>
                  <span className="small muted">
                    {tr("Reemplaza tus datos actuales por los de una copia y reinicia la app.")}
                  </span>
                </span>
              </button>
              {/* DIAGNÓSTICO. Va en «Datos» y no en un rincón de ayuda porque es lo primero que
                  se pide cuando algo falla, y quien lo necesita ya está nervioso.
                  ⚠️ NO ENVÍA NADA: genera el texto, lo enseña, y copiar lo decide el usuario. */}
              <button className="tb-settings-item" onClick={abrirDiagnostico}>
                <span className="tb-si-ic">🩺</span>
                <span className="tb-si-tx">
                  <strong>{tr("Diagnóstico para soporte")}</strong>
                  <span className="small muted">
                    {tr(
                      "Reúne los datos técnicos de tu equipo para pegarlos al pedir ayuda. Lo verás antes de copiarlo, y no se envía a ningún sitio.",
                    )}
                  </span>
                </span>
              </button>
              {/* SONDA DE FLOTAS. Está en Ajustes y no en una sección porque NO ES UNA FEATURE.
                  ★ CAMBIÓ DE OFICIO, no de código (2026-09-16). Nació como EXPERIMENTO: una
                  pregunta a ESI cuya respuesta decidía si «Flotas» se podía construir. Ese
                  comentario decía «cuando la conteste, este botón se va con ella» — y la contestó
                  el 2026-08-19 (solo el FC lee la lista de miembros; al miembro le dan 404) y el
                  pilar entero salió en la v0.46.0. Pero el botón se quedó **con el cartel del
                  experimento**, prometiendo que «todavía no hay ninguna sección que lo use» cuando
                  hacía semanas que la había. Se queda por dos motivos nuevos y de verdad:
                  1. **DIAGNÓSTICO DE SOPORTE.** ESI contesta 404 tanto si no tienes acceso como si
                     la flota no existe, así que Koru NO puede distinguirlos y ninguna pantalla
                     puede afirmar «no tienes permiso». La sonda sí lo distingue, porque la lanzas
                     sabiendo que estás en flota.
                  2. **CENTINELA.** Llama en crudo, sin caché y sin interpretar: si algún día ESI
                     cambia lo que deja leer, esto lo canta.
                  Y el texto dice ahora que no enseña nombres, que era una promesa REAL del código
                  (solo cuenta miembros y lista campos, nunca los `character_id` ajenos) que no
                  estaba dicha en ninguna parte. */}
              <button className="tb-settings-item" onClick={probarFlota}>
                <span className="tb-si-ic">🛰</span>
                <span className="tb-si-tx">
                  <strong>{tr("Sonda de flotas (diagnóstico)")}</strong>
                  <span className="small muted">
                    {tr(
                      "Estando en flota, pregunta a ESI qué te deja leer a ti. Solo el comandante puede leer la lista de miembros: si Flotas sale vacía, esto dice si es por eso o si algo falla. No enseña nombres.",
                    )}
                  </span>
                </span>
              </button>
              <button className="tb-settings-item" onClick={doImportCsv} disabled={importing}>
                <span className="tb-si-ic">📥</span>
                <span className="tb-si-tx">
                  <strong>
                    {importing ? tr("Importando…") : tr("Importar histórico (CSV corptools)")}
                  </strong>
                  <span className="small muted">
                    {tr("Backfillea años de wallet desde un export de corptools/Alliance Auth. No duplica al reimportar.")}
                  </span>
                </span>
              </button>
              {importErr && <div className="tb-settings-item-msg fits-err small">{importErr}</div>}
              {importResult && (
                <div className="tb-settings-item-msg small muted">
                  ✅ {fmtSp(importResult.imported)} {tr("movimientos nuevos")}
                  {importResult.skipped_dup > 0 &&
                    ` · ${fmtSp(importResult.skipped_dup)} ${tr("ya existían")}`}
                  {importResult.date_min &&
                    ` · ${importResult.date_min.slice(0, 10)} → ${importResult.date_max?.slice(0, 10)}`}
                </div>
              )}

              {/* Copias automáticas: la fila es carpeta + frecuencia + retención en una sola línea
                  (la ruta completa vive en el tooltip del botón). */}
              <div className="tb-settings-auto">
                <label className="tb-auto-toggle">
                  <input
                    type="checkbox"
                    checked={autoBkEnabled}
                    onChange={(e) => {
                      setAutoBkEnabled(e.target.checked);
                      setAutoBk("enabled", e.target.checked ? "1" : "0");
                    }}
                  />
                  <strong>{tr("Copias automáticas")}</strong>
                </label>
                {autoBkEnabled && (
                  <div className="tb-auto-body">
                    <button
                      className="tb-auto-pick"
                      onClick={chooseAutoBkDir}
                      title={autoBkDir || tr("Sin carpeta seleccionada")}
                    >
                      📁 {autoBkDir ? autoBkDir.split(/[\\/]/).filter(Boolean).pop() : tr("Elegir carpeta…")}
                    </button>
                    <select
                      className="tb-auto-sel"
                      title={tr("Frecuencia")}
                      value={autoBkFreq}
                      onChange={(e) => {
                        setAutoBkFreq(e.target.value);
                        setAutoBk("freq", e.target.value);
                      }}
                    >
                      <option value="daily">{tr("Diaria")}</option>
                      <option value="weekly">{tr("Semanal")}</option>
                      <option value="startup">{tr("Al abrir")}</option>
                    </select>
                    <select
                      className="tb-auto-sel"
                      title={tr("Copias a conservar")}
                      value={autoBkKeep}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setAutoBkKeep(v);
                        setAutoBk("keep", String(v));
                      }}
                    >
                      <option value={7}>7 {tr("copias")}</option>
                      <option value={14}>14 {tr("copias")}</option>
                      <option value={30}>30 {tr("copias")}</option>
                      <option value={0}>{tr("Todas")}</option>
                    </select>
                  </div>
                )}
              </div>

              <div className="tb-settings-foot">
                <div className="small muted">
                  {tr("Última copia")}:{" "}
                  {lastBackup ? fmtAgo(Date.now() - lastBackup) : tr("nunca")}
                </div>
                {dbInfo && (
                  <div className="small muted tb-settings-db" title={dbInfo.path}>
                    {dbInfo.path} · {fmtBytes(dbInfo.size)}
                  </div>
                )}
                {/* ★ Solo si la mudanza NO se hizo. Hasta la fase 2 este cartel habría salido a
                    TODO el mundo y no habría informado de nada; ahora significa que algo falló al
                    mover los datos, y hasta hoy eso solo se veía en la salida de errores. No es una
                    alarma: nada está roto, Koru sigue leyendo donde siempre. */}
                {dbInfo?.heredada && (
                  <div className="small muted">
                    {tr(
                      "Tus datos siguen en la carpeta antigua. No pasa nada: Koru los lee igual. Volverá a intentar moverlos al arrancar.",
                    )}
                  </div>
                )}
                <button
                  className="tb-settings-folder"
                  onClick={handleOpenDataFolder}
                  disabled={!dbInfo}
                >
                  📂 {tr("Abrir carpeta de datos")}
                </button>

                {/* ★★ FASE 3 DE LA MUDANZA: borrar la carpeta antigua.
                    La fase 2 la dejó intacta a propósito —es una copia de seguridad de antes de
                    mover nada— y esto es lo único que la borra. **Nunca automático**, y por eso
                    vive detrás de un botón en Ajustes y no en el arranque.
                    Solo aparece si de verdad hay algo que borrar y NO estamos leyendo de ahí: con
                    `en_uso`, la mudanza no se hizo y esa carpeta tiene los datos vivos. */}
                {/* Ya borrada en esta sesión: se dice lo que se liberó. Sin esto, pulsar y ver que
                    el panel desaparece no confirma nada — parece que se fue solo. */}
                {viejaLiberados != null && !vieja?.existe && (
                  <div className="small muted">
                    ✓ {tr("Carpeta antigua borrada")} · {fmtBytes(viejaLiberados)}{" "}
                    {tr("liberados")}
                  </div>
                )}
                {vieja?.existe && !vieja.en_uso && (
                  <div className="tb-vieja">
                    <div className="small muted" title={vieja.ruta}>
                      {tr("Carpeta antigua")}: {fmtBytes(vieja.bytes)} ·{" "}
                      {vieja.ficheros} {vieja.ficheros === 1 ? tr("fichero") : tr("ficheros")}
                      {vieja.tiene_bd && ` · ${tr("con una copia de tu base de datos")}`}
                    </div>
                    {!viejaConfirma ? (
                      <button className="tb-vieja-btn" onClick={() => setViejaConfirma(true)}>
                        🗑 {tr("Borrar la carpeta antigua")}
                      </button>
                    ) : (
                      <>
                        {/* ★ EL AVISO, decidido al diseñar la fase 2 y escrito aquí sin rebajarlo:
                            a partir de esto, una versión anterior a la 0.49 ya no encuentra los
                            datos. Y eso PASA — cuando algo falla, mucha gente reinstala la versión
                            que le funcionaba. Es el único camino que deja Koru vacío. */}
                        <div className="small tb-vieja-aviso">
                          {tr(
                            "Es tu copia de seguridad de antes de mover los datos. Si la borras y algún día instalas a mano una versión anterior a la 0.49, esa versión no encontrará tus datos.",
                          )}
                        </div>
                        <div className="tb-vieja-acciones">
                          <button className="tb-vieja-btn confirma" onClick={() => void borrarVieja()}>
                            {tr("Borrar")}
                          </button>
                          <button onClick={() => setViejaConfirma(false)}>{tr("Cancelar")}</button>
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>
              </>
            )}

            {settingsTab === "logs" && (
              /* Logs de EVE: carpeta + escaneo de gamelogs (logi / reconstrucción Fase C).
                 Al completar un escaneo, las gráficas del gamelog abiertas se refrescan solas. */
              <GamelogControl onScanned={() => setGlTick((t) => t + 1)} />
            )}

            {settingsTab === "mapa" && (
              /* Red de Ansiblex de la alianza: se PEGA (ESI no la publica) y el piloto confirma. Es
                 casi configuración fija, por eso vive en Ajustes. Las firmas del escáner, que cambian
                 cada día, tienen su propia sección «Exploración». */
              <>
                <AnsiblexControl />
                {/* ★ Mejoras de soberanía (2026-09-22): mismo trato, misma pestaña. */}
                <SovUpgradesControl />
              </>
            )}

            {settingsTab === "medallas" && (
              /* Medallas de corp pintadas: extraer texturas de la SharedCache del usuario. */
              <MedalTexturesControl />
            )}
                </div>

                {/* ★★ AVISO DE PROPIEDAD — lo exige la Developer License Agreement, §7.1.
                    Fijo, fuera de las pestañas, porque no depende de ninguna sección.

                    ⚠️ ESTO NO ES UNA COLETILLA DE CORTESÍA: la §7.1 obliga a mantener el aviso de
                    propiedad «sustancialmente» con la frase de marcas registradas. La versión
                    anterior decía «EVE Online © Fenris Creations (FC) — FC no respalda esta app»,
                    que es una buena práctica pero **le faltaba lo que pide la licencia**: «todos los
                    derechos reservados» y la frase que nombra las marcas. Es lo único del acuerdo
                    que se ve desde fuera sin leer el código, así que es lo primero que mirarían.

                    ★ LOS NOMBRES DE MARCA VAN LITERALES y fuera de `tr()`: «EVE», «EVE Online» y
                      «CCP» son marcas registradas y traducirlas sería alterarlas. Solo se traduce
                      la prosa que las rodea.

                    ★ DOS ENTIDADES A PROPÓSITO: el acuerdo está firmado con **CCP hf.** y ahí se
                      nombran las marcas; sus propias webs firman el copyright como **Fenris
                      Creations**. Se ponen las dos como aparecen en sus documentos, sin afirmar
                      nada sobre la relación entre ambas — que no me consta.

                    La última frase (que no nos respaldan) NO la pide la licencia: se mantiene
                    porque la §2.7 prohíbe presentarse como agente de ellos, y decirlo explícito es
                    la forma más corta de no dar lugar a dudas. */}
                <div className="tb-settings-legal small muted">
                  © Fenris Creations. {tr("Todos los derechos reservados.")} «EVE», «EVE Online»,
                  «CCP»{" "}
                  {tr(
                    "y todos los logotipos e imágenes relacionados son marcas comerciales o marcas registradas de CCP hf.",
                  )}{" "}
                  {tr(
                    "Koru Desktop es una aplicación de terceros: Fenris Creations no la respalda ni es responsable de ella.",
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <button
          className={`tb-intel-toggle${intelLive ? " on" : ""}`}
          onClick={() => toggleIntelLive()}
          title={tr("Mantener el intel activo aunque mires otras secciones. Es también el interruptor de los avisos: apagado, no suena ni notifica nada, tampoco el plan.")}
        >
          🚨 {tr("Intel en vivo")}: {intelLive ? tr("ON") : tr("OFF")}
        </button>

        <div className="tb-login">
          <button
            className={`tb-login-toggle ${loginOpen ? "active" : ""}`}
            onClick={() => setLoginOpen((v) => !v)}
            disabled={busy}
          >
            ＋ {tr("Conceder acceso")}
          </button>
          {loginOpen && (
            <div className="tb-login-pop">
              <label className="small">
                {tr("Acceso a")}:&nbsp;
                <select value={feature} onChange={(e) => setFeature(e.target.value)}>
                  {FEATURES.map((f) => (
                    <option key={f.key} value={f.key}>
                      {tr(f.label)}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={() => handleLogin()} disabled={busy}>
                {busy ? tr("Esperando login…") : tr("Iniciar sesión con EVE")}
              </button>
              {busy && (
                <button className="danger" onClick={handleCancelLogin}>
                  {tr("Cancelar login")}
                </button>
              )}
            </div>
          )}
        </div>

        {error && <p className="error tb-error">{error}</p>}
      </header>

      {/* ★★ ACTUALIZACIÓN AUTOMÁTICA AL ABRIR: un cartel que tapa, y es a propósito.
          Koru va a cerrarse en unos segundos y en Linux son 85 MB de AppImage. Sin esto, lo que ve
          el usuario es una app congelada que de repente desaparece — y quien la abrió para vigilar
          el intel tiene que saber que durante medio minuto no puede contar con ella.
          No lleva botón de cerrar a propósito: no hay nada que decidir, ya está pasando. */}
      {autoActualizando && (
        <div className="koru-autoupdate">
          <div className="koru-autoupdate-caja">
            <div className="koru-autoupdate-tit">
              ⬇️ {tr("Actualizando Koru a")} v{updateVersion}
            </div>
            <p className="small">
              {tr(
                "Se está descargando e instalando. Koru se reiniciará solo al terminar — no cierres la ventana.",
              )}
            </p>
            <p className="small muted">
              {tr("Solo se actualiza al abrir: nunca mientras estás vigilando el intel.")}
            </p>
          </div>
        </div>
      )}

      {/* Aviso flotante global: visible en cualquier sección. Intel → mapa/intel (rojo);
          alarma de PI → Planetología (ámbar). El destino del clic depende del tipo. */}
      {globalAlert && (
        <div
          className={`intel-global-alert${globalAlert.kind === "pi" ? " intel-global-alert--pi" : ""}${globalAlert.kind === "nota" ? " intel-global-alert--nota" : ""}`}
          onClick={() => {
            setGlobalAlert(null);
            if (globalAlert.kind === "nota") {
              // Al mapa: la nota está pegada a un sistema, y ahí es donde se lee y se cierra.
              changeTab("mapa");
              window.setTimeout(
                () =>
                  document
                    .querySelector(".map-wrap")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                60,
              );
            } else if (globalAlert.kind === "pi") {
              changeTab("planetologia");
              window.setTimeout(
                () =>
                  document
                    .querySelector(".section-header")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                60,
              );
            } else {
              handleOverlayChange("intel");
              window.setTimeout(
                () =>
                  document
                    .querySelector(".map-wrap")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                50,
              );
            }
          }}
          title={globalAlert.kind === "nota" ? tr("Ver en el mapa") : globalAlert.kind === "pi" ? tr("Ir a Planetología") : tr("Ir al intel")}
        >
          {globalAlert.text}
          <span className="intel-alert-cta">
            {globalAlert.kind === "nota" ? tr("Ver en el mapa") : globalAlert.kind === "pi" ? tr("Ir a Planetología") : tr("Ir al intel")} ▸
          </span>
        </div>
      )}

      {/* Modal "Novedades": cambios desde la última versión vista (se auto-oculta si no hay). */}
      <WhatsNew />

      {/* ----- STAGE: mapa central + secciones que orbitan ----- */}
      <div className="stage">
        <MapView
          data={mapData}
          busy={sectionBusy}
          overlay={mapOverlay}
          onOverlayChange={handleOverlayChange}
          subjectId={subjectId}
          assetsBySystem={assetsMap}
          miningBySystem={miningMap}
          sovBySystem={sovMap}
          fwBySystem={fwMap}
          piBySystem={piMap}
          factionStandings={factionStd}
          agentSystems={agentSystems}
          corpSystems={myCorpSystems}
          agentDetails={agentDetails}
          corpDetails={corpDetails}
          onOpenMisiones={() => {
            changeTab("lealtad");
            // Dejar que la pestaña renderice y bajar hasta la sección (la Bitácora/mapa quedan arriba).
            window.setTimeout(
              () =>
                document
                  .querySelector(".section-header")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              60,
            );
          }}
          onOpenPi={() => {
            changeTab("planetologia");
            window.setTimeout(
              () =>
                document
                  .querySelector(".section-header")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              60,
            );
          }}
          // Enlace genérico capa→sección desde el panel de contexto del mapa.
          onOpenTab={(t) => {
            changeTab(t);
            window.setTimeout(
              () =>
                document
                  .querySelector(".section-header")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              60,
            );
          }}
          incursions={incursions}
          theraConns={theraConns}
          focusReq={mapFocusReq}
          rutaReq={mapRutaReq}
          planReq={mapPlanReq}
          fleetRoster={fleetRoster}
          playback={opPlayback}
          onPlaybackClose={() => setOpPlayback(null)}
          onFicha={abrirFicha}
          onNeedThera={() => {
            if (!theraConns) loadThera();
          }}
          intel={intelCfg}
          onOpenIntelSettings={() => {
            setSettingsOpen(true);
            setSettingsTab("intel");
          }}
          onSystemAssets={(name) => {
            setAssetQuery(name);
            changeTab("assets");
          }}
          onOpenCazador={(name) => {
            setCazadorPilot(name ?? null);
            changeTab("cazador");
            // El mapa está arriba y las secciones abajo → hacer scroll a la sección tras cambiar.
            window.setTimeout(
              () =>
                document
                  .querySelector(".panel")
                  ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              50,
            );
          }}
          openTrack={mapTrackReq}
          openIntelReq={mapIntelReq}
          hereSystemId={isGlobal ? null : cards[subjectId]?.system_id ?? null}
          hereCharId={isGlobal ? null : cards[subjectId]?.character_id ?? null}
          charLocations={(isGlobal
            ? Object.values(cards)
            : cards[subjectId]
            ? [cards[subjectId]]
            : []
          )
            .filter((c) => c.system_id != null)
            .map((c) => ({
              id: c.character_id,
              name: c.name,
              system_id: c.system_id as number,
              ship: c.ship_type_name ?? null,
              ship_type_id: c.ship_type_id ?? null,
              online: c.online ?? null,
            }))}
          characters={characters}
          // ★ El PLAN recibe a TODOS los personajes, con sus permisos, elijas a quien elijas arriba.
          //   `charLocations` (justo encima) se queda como está: de ella cuelgan los orígenes del intel
          //   y quién cuenta para la proximidad. Ver `PilotoPlan` en plan.ts.
          // Con la hora de confirmación de cada posición: ver `src/posiciones.ts`.
          tarjetasPos={Object.values(cards)}
          pilotosPlan={Object.values(cards).map((c) => ({
            id: c.character_id,
            name: c.name,
            system_id: c.system_id ?? null,
            ship_type_id: c.ship_type_id ?? null,
            ship: c.ship_type_name ?? null,
            online: c.online ?? null,
            scopes: c.scopes ?? [],
          }))}
          ubicacionMotivo={ubicacionMotivo}
        />

        {/* Dock del sujeto: ticker de datos vivos (histórico local, deltas estilo bolsa) */}
        {stats && (
          <Ticker
            subject={subject}
            stats={stats}
            server={serverStatus}
            refreshKey={lastSync ?? 0}
          />
        )}

        <div className="panel">
          <div className="char-head">
            <div>
              <strong>{subjectName}</strong>{" "}
              {!isGlobal && <span className="muted">#{subjectId}</span>}
            </div>
          </div>
          <div className="nav-groups">
            {NAV.map((g) => {
              const active = g.subs.some((s) => s.key === tab);
              return (
                <button
                  key={g.group}
                  className={`navg ${active ? "active" : ""}`}
                  onClick={() => changeTab(g.subs[0].key)}
                >
                  {g.imgSrc ? (
                    <img className="navg-img navg-bw" src={g.imgSrc} alt="" loading="lazy" />
                  ) : g.typeId ? (
                    <img
                      className="navg-img"
                      src={typeIcon(g.typeId)}
                      alt=""
                      loading="lazy"
                      onError={(e) => {
                        // typeID sin icono en el image server (o mal puesto) → caer al emoji del
                        // grupo en vez de dejar la imagen rota. Reemplaza el <img> por el emoji.
                        const img = e.currentTarget;
                        const span = document.createElement("span");
                        span.className = "navg-ico";
                        span.textContent = g.icon;
                        img.replaceWith(span);
                      }}
                    />
                  ) : (
                    <span className="navg-ico">{g.icon}</span>
                  )}{" "}
                  {tr(g.group)}
                </button>
              );
            })}
          </div>
          {(() => {
            const grp = NAV.find((g) => g.subs.some((s) => s.key === tab)) ?? NAV[0];
            // Grupo de un solo sub (p.ej. Logis): no mostramos fila de subtabs redundante.
            if (grp.subs.length <= 1) return null;
            return (
          <div className="tabs">
            {grp.subs.map((s) => {
              const enabled =
                isGlobal || s.soon || !s.scopes || s.scopes.some((sc) => subjectScopes.includes(sc));
              return (
                <button
                  key={s.key}
                  className={`tab ${tab === s.key ? "active" : ""} ${s.soon ? "soon" : ""}`}
                  disabled={!enabled}
                  title={
                    s.soon
                      ? "Próximamente"
                      : enabled
                      ? ""
                      : "Falta el scope; inicia sesión con esa feature"
                  }
                  onClick={() => changeTab(s.key)}
                >
                  {tr(s.label)}
                </button>
              );
            })}
          </div>
            );
          })()}

          <div className="section-header">
            <h2 className="sh-title">{tr(TAB_HEAD[tab].title)}</h2>
            <span className="sh-subtitle">· {tr(TAB_HEAD[tab].subtitle)}</span>
          </div>

          {/* DOWNTIME DECLARADO. Nació de abrir Koru con Tranquility caída: «Tus naves» se quedaba
              en «Cargando…» — y no estaba cargando, esperaba a un servidor caído. Lo grave es que
              Koru YA lo sabía (lo pinta en su barra de estado) y aun así el cartel afirmaba otra
              cosa. Es el mismo pecado que el «no se encontraron canales» del intel: decir algo que
              nadie ha comprobado teniendo el dato a mano.
              Va en TODAS las secciones a propósito: decidir aquí cuáles dependen de ESI en vivo
              sería una lista que envejece mal y que mentiría el día que se equivoque. El texto es
              cierto en cualquier sección — lo local se sigue viendo, lo vivo no llega — y el aviso
              se va solo cuando el sondeo de estado (cada 2 min) vuelva a encontrar el servidor. */}
          {serverOffline && (
            <p className="dt-aviso small">
              🕓 {tr("EVE está en downtime.")}{" "}
              <span className="muted">
                {tr(
                  "Tu histórico local se sigue viendo entero; lo que necesite datos en vivo no llegará hasta que Tranquility vuelva.",
                )}
              </span>
            </p>
          )}
          {/* ★ EL SERVIDOR DE IMÁGENES NO SE ALCANZA. Reporte real: un piloto instaló con el `.exe`
              y no vio ni un icono; todo lo demás le iba, porque ESI va por Rust y las imágenes por
              el WebView. Koru se quedaba con los huecos vacíos y parecía roto. El cartel nombra el
              hecho, dice que el resto funciona y da las dos salidas (el `.msi`, que instala en
              Program Files, o la excepción del antivirus) — no solo «prueba el MSI», que a quien ya
              lo instaló así no le sirve. Se va solo en cuanto una sonda vuelva a cargar
              (reintento cada minuto). En todas las secciones, como el de downtime: es cierto en
              cualquiera de ellas. Ver `sondaImagenes.ts` y por qué NO es un `fetch`. */}
          {sondaImagenes.estado === "sin-acceso" && (
            <p className="dt-aviso small">
              🖼️ {tr("No consigo alcanzar el servidor de imágenes de EVE (images.evetech.net).")}{" "}
              <span className="muted">
                {tr(
                  "Todo lo demás funciona: solo faltan iconos y retratos. Suele ser un antivirus o cortafuegos cortando la app instalada con el .exe. Dos salidas: instalar con el .msi desde la página de la release, o añadir Koru a las excepciones de tu antivirus.",
                )}
              </span>{" "}
              <button className="linklike small" onClick={() => openExternal("https://github.com/RoGiz7/koru-desktop/releases/latest")}>
                {tr("Abrir la página de la release")}
              </button>{" "}
              <button className="linklike small" onClick={sondaImagenes.reintentar}>
                {tr("Reintentar ahora")}
              </button>
            </p>
          )}

          {/* ★ LA GUÍA DE INICIO. Se ve sola en el primer arranque (sin ningún personaje no hay
              nada que enseñar en toda la app) y a petición desde Ajustes → 🧭 Empezar. Vive en
              `guia.tsx`: es una pieza con reglas propias y App.tsx ya carga bastante. */}
          {(characters.length === 0 || guiaAbierta) && (
            <div ref={bienvenidaRef}>
              <GuiaInicio
                onIr={(t, ov) => {
                  if (ov) setMapOverlay(ov);
                  changeTab(t);
                  setGuiaAbierta(false);
                }}
                onAjustes={(t) => {
                  setSettingsTab(t);
                  setSettingsOpen(true);
                }}
                onFicha={(n, id) => abrirFicha(n, id)}
                onConcederAcceso={() => setLoginOpen(true)}
                onLogin={() => handleLogin()}
                busy={busy}
                primero={
                  characters.length > 0
                    ? { name: characters[0].name, character_id: characters[0].character_id }
                    : null
                }
                // Sin personajes NO se puede cerrar: quedaría la app vacía y muda.
                onCerrar={characters.length === 0 ? null : () => setGuiaAbierta(false)}
              />
            </div>
          )}

          <div className="panel-art-wrap">
          {/* Social lleva captura propia de hangar (interior real, que el Image Server no sirve). */}
          {tab === "social" && <SectionArt src="/social-hangar.jpg" wide />}
          {shipForSection(tab, theme) != null && <SectionArt typeId={shipForSection(tab, theme)} />}

          {tab === "pvp" && (
            <PvpView
              stats={stats}
              trend={pvpTrend}
              busy={sectionBusy}
              progress={progress}
              elapsed={elapsed}
              global={isGlobal}
              onSync={() => handleSync(subjectId)}
              onSyncFull={() => handleSyncFull(subjectId)}
              onReprocess={() => handleReprocess(subjectId)}
              onCancel={handleCancelSync}
              onExport={() => handleExport(subjectId, subjectName)}
              kmRows={kmRows}
              kmTotal={kmTotal}
              kmKind={kmKind}
              kmOffset={kmOffset}
              kmLimit={KM_LIMIT}
              onKmKind={(k) => loadKillmails(subject, k, 0)}
              onKmPage={(off) => loadKillmails(subject, kmKind, off)}
              subjectChar={isGlobal ? null : subjectId}
              syncTick={syncTick}
              glTick={glTick}
            />
          )}
          {tab === "rivales" && <RivalsView data={rivalsData} busy={sectionBusy} />}
          {tab === "flotas" && (
            <FlotasView
              characters={characters}
              subject={subject}
              estado={opEstado}
              onStart={opStart}
              onStop={opStop}
              busy={opBusy}
              error={opErr}
              onFicha={abrirFicha}
            />
          )}
          {tab === "vuelas" && (
            <WingmatesView
              data={wingData}
              busy={sectionBusy}
              dias={wingDias}
              onDias={loadWingmates}
              onFicha={abrirFicha}
            />
          )}
          {tab === "batallas" && <BattlesView data={battlesData} busy={sectionBusy} />}
          {tab === "escalaciones" && <EscalacionesView onRuta={irARuta} onPlan={irAPlan} />}
          {tab === "cazador" && (
            <CazadorView
              initialPilot={cazadorPilot}
              onFicha={abrirFicha}
              onVerEnMapa={verEnMapa}
              onTrackOnMap={(name) => {
                handleOverlayChange("intel");
                setMapTrackReq({ name, nonce: Date.now() });
                // El mapa está arriba; subir hasta él para ver el rastro.
                window.setTimeout(
                  () =>
                    document
                      .querySelector(".map-wrap")
                      ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                  50,
                );
              }}
            />
          )}
          {tab === "patrimonio" && <NetworthViewC data={networthData} busy={sectionBusy} />}
          {tab === "wallet" && (
            <WalletViewC
              data={walletData}
              series={walletSeries}
              charNames={new Map(Object.values(cards).map((c) => [c.character_id, c.name]))}
              busy={sectionBusy}
              global={isGlobal}
              onSync={() => handleSyncWallet(subjectId)}
            />
          )}
          {tab === "skills" && (
            <>
              {isGlobal ? (
                <GlobalSkillsView data={gSkills} busy={sectionBusy} />
              ) : (
                <>
                  <CharHeader detail={charDetail} card={cards[subjectId]} />
                  <SkillsView data={skillsData} busy={sectionBusy} />
                </>
              )}
              {/* El plan de estudios va en las DOS vistas a propósito: su respuesta compara a
                  todos tus personajes, así que no es «de este piloto» ni «del global» — es la
                  pregunta que se hace teniendo uno delante y pensando en los otros ocho. */}
              <h4>📘 {tr("Plan de estudios")}</h4>
              <PlanEstudiosView />
            </>
          )}
          {tab === "assets" && (
            <AssetsView
              data={assetsData}
              detail={assetsDetail}
              busy={sectionBusy}
              charId={isGlobal ? null : subjectId}
              presetQuery={assetQuery}
              onVerEnMapa={verEnMapa}
              serverOffline={serverOffline}
            />
          )}
          {tab === "industria" && (
            <IndustryView jobs={jobsData} busy={sectionBusy} global={isGlobal} subject={subject} />
          )}
          {tab === "pedidos" && (
            <PedidosSection
              subject={subject}
              onIr={changeTab}
              onDonde={(nombre) => {
                setAssetQuery(nombre);
                changeTab("assets");
              }}
            />
          )}
          {tab === "fabricacion" && (
            <FabricacionSection
              subject={subject}
              onIr={changeTab}
              onDonde={(nombre) => {
                setAssetQuery(nombre);
                changeTab("assets");
              }}
            />
          )}
          {(tab === "comercio" ||
            tab === "comercio_pnl" ||
            tab === "comercio_watch" ||
            tab === "comercio_contratos") && (
            <ComercioView
              onFicha={abrirFicha}
              orders={marketOrders}
              busy={sectionBusy}
              subject={subject}
              view={
                tab === "comercio_pnl"
                  ? "pnl"
                  : tab === "comercio_watch"
                    ? "watch"
                    : tab === "comercio_contratos"
                      ? "contratos"
                      : "orders"
              }
            />
          )}
          {tab === "planetologia" && (
            <PlanetologiaView
              planets={planets}
              busy={sectionBusy}
              syncTick={syncTick}
              subject={subject}
              characters={characters}
            />
          )}
          {tab === "bitacora" && (
            <BitacoraView
              data={bitacoraData}
              busy={sectionBusy}
              subject={subject}
              syncTick={syncTick}
              onIrA={changeTab}
            />
          )}
          {tab === "diario" && <DiarioView subject={subject} />}
          {tab === "freelance" && <FreelanceView subject={subject} />}
          {tab === "logis" && <LogisView subject={subject} />}
          {tab === "naves" && (
            <NavesView subject={subject} onVerEnMapa={verEnMapa} serverOffline={serverOffline} />
          )}
          {tab === "inventario" && <InventarioView subject={subject} onVerEnMapa={verEnMapa} />}
          {tab === "exploracion" && (
            <ExplorationView
              hereSystemId={isGlobal ? null : cards[subjectId]?.system_id ?? null}
              hereSystemName={isGlobal ? null : cards[subjectId]?.system_name ?? null}
              charId={isGlobal ? null : subjectId}
            />
          )}
          {tab === "exploracion_log" && (
            <ExplorationLogView charId={isGlobal ? null : subjectId} />
          )}
          {tab === "recon" && <ReconView subject={subject} />}
          {tab === "campanas" && <CampanasView characters={characters} />}
          {tab === "lealtad" && <LealtadView subject={subject} />}
          {tab === "fiteos" && <FitsView charId={isGlobal ? null : subjectId} charName={isGlobal ? null : subjectName} />}
          {/* Social se alimenta de la MISMA carpeta que el intel: los chatlogs son una sola cosa
              en disco, y pedir la ruta dos veces sería inventarse un ajuste. */}
          {tab === "notas" && <NotasVista subject={subject} />}
          {tab === "social" && (
            <SocialView folder={intelFolder} onFicha={abrirFicha} focusReq={socialFocusReq} />
          )}
          {tab === "ops" && (
            <OpsView
              characters={characters}
              onIrA={changeTab}
              onFicha={abrirFicha}
              onReproducir={(pb) => {
                setOpPlayback(pb);
                verEnMapa(0); // 0 = sin centrar sistema; solo saltar al mapa y hacer scroll
              }}
            />
          )}
          {tab === "rateo" && (
            <RateoView
              data={ratting}
              special={specialRats}
              charNames={new Map(Object.values(cards).map((c) => [c.character_id, c.name]))}
              paperSeries={paperSeries}
              abyssals={abyssalsData}
              busy={sectionBusy}
              subject={subject}
              glTick={glTick}
            />
          )}
          {tab === "resumen" && <ResumenView subject={subject} />}
          {tab === "actividad" && <ActividadView subject={subject} />}
          {tab === "mineria" && (
            <MineriaView
              subject={subject}
              charNames={new Map(Object.values(cards).map((c) => [c.character_id, c.name]))}
              onSyncMining={handleSyncMining}
              syncTick={syncTick}
              glTick={glTick}
            />
          )}
          {tab === "contactos" &&
            (isGlobal ? (
              <p className="muted small">{tr("Selecciona un personaje para ver sus contactos y standings.")}</p>
            ) : (
              <ContactosView contacts={contactsData} standings={standingsData} busy={sectionBusy} />
            ))}
          {tab === "factional" &&
            (isGlobal ? (
              <p className="muted small">{tr("Selecciona un personaje para ver sus stats de Guerra de Facciones.")}</p>
            ) : (
              <FactionalSection data={factionalData} busy={sectionBusy} />
            ))}
          {tab === "abyssals" &&
            (isGlobal ? (
              <p className="muted small">{tr("Selecciona un personaje para ver la estimación de Abyssals.")}</p>
            ) : (
              <AbyssalsSection data={abyssalsData} busy={sectionBusy} charId={subjectId} />
            ))}
          {tab === "crab" &&
            (isGlobal ? (
              <p className="muted small">{tr("Selecciona un personaje para registrar runs CRAB.")}</p>
            ) : (
              <CrabSection charId={subjectId} />
            ))}
          {/* El Fabricador es GLOBAL a propósito: la composición son TODOS tus pilotos conectados,
              que es justo lo que un multibox quiere sumar. No hay «personaje sujeto» que elegir. */}
          {tab === "wormholes" && <FabricadorSection cards={Object.values(cards)} charId={isGlobal ? null : subjectId} />}
          </div>
        </div>
      </div>

      {/* ----- BARRA DE ESTADO / LOG INFERIOR ----- */}
      <footer
        className={`statusbar ${working ? "is-working" : ""} ${
          !working && error ? "is-error" : ""
        }`}
      >
        <div className="statusbar-activity">
          {working && <span className="spinner" />}
          <span className="sb-text" title={statusText}>
            {liveSync && lastSync ? <LastSyncText lastSync={lastSync} /> : statusText}
          </span>
          {isSyncingHistory && (
            <button className="sb-cancel" onClick={handleCancelSync} title={tr("Cancelar sincronización")}>
              {tr("Cancelar")}
            </button>
          )}
          {busy && (
            <button className="sb-cancel" onClick={handleCancelLogin} title={tr("Cancelar el inicio de sesión")}>
              {tr("Cancelar login")}
            </button>
          )}
          {/* Salida manual, SIEMPRE visible mientras se espera. En Linux puede no haber ningún
              navegador que Koru sepa abrir, y sin esto el login se queda colgado sin explicación.
              El listener del callback sigue escuchando: en cuanto el usuario abra el enlace, el
              login termina solo. */}
          {busy && loginUrl && (
            <button
              className="sb-cancel"
              onClick={() => {
                navigator.clipboard?.writeText(loginUrl).catch(() => {});
                setManualUrl(loginUrl);
              }}
              title={tr("Si el navegador no se ha abierto, copia el enlace y ábrelo tú")}
            >
              {tr("¿No se abre? Copiar enlace")}
            </button>
          )}
        </div>
        <div className="statusbar-meta">
          <EveClock />
          <DowntimeBadge />
          <span className="sb-sep" />
          <span
            className="sb-badge"
            title={
              serverOffline
                ? tr("Tranquility caído o en VIP")
                : serverStatus
                ? `Tranquility online${serverStatus.vip ? " (VIP)" : ""}`
                : tr("Comprobando estado del servidor…")
            }
          >
            <span
              className="sb-dot"
              style={{
                background: serverOffline
                  ? "var(--danger)"
                  : !serverStatus
                  ? "var(--fg-muted)"
                  : serverStatus.vip
                  ? "#e3a13a"
                  : "var(--ok)",
              }}
            />
            TQ {serverOffline ? "offline" : serverStatus ? `· ${fmtSp(serverStatus.players)}` : "…"}
          </span>
          <span className="sb-sep" />
          <span className="sb-badge" title={tr("Mapa y datos servidos desde la base de datos local (SDE), sin llamada a ESI")}>
            <span className="sb-dot" />
            {tr("SDE local")}
          </span>
          <span className="sb-sep" />
          <SyncBadge lastSync={lastSync} autoBusy={autoBusy} />
          {/* Va DETRÁS de la sincronización y solo aparece si hay algo corriendo: ver `ReconBadge`. */}
          <ReconBadge />
          <span className="sb-sep" />
          <button
            className="sb-kofi"
            onClick={() => openExternal("https://ko-fi.com/rogiz7")}
            title={tr("Apoyar el proyecto en Ko-fi (totalmente voluntario)")}
          >
            ☕ {tr("Invítame a un café")}
          </button>
        </div>
      </footer>

      {/* Aviso de login manual. Va aquí, encima de todo, porque el login está bloqueado esperando
          el callback y esto es lo único que puede desbloquearlo. */}
      {manualUrl && (
        <div className="modal-backdrop" onClick={() => setManualUrl(null)}>
          <div className="nave-modal" onClick={(e) => e.stopPropagation()}>
            <div className="loot-modal-head">
              <b>{tr("Abre este enlace para iniciar sesión")}</b>
              <button className="loot-modal-x" onClick={() => setManualUrl(null)}>
                ✕
              </button>
            </div>
            <p className="muted small">
              {tr(
                "Koru no ha podido abrir tu navegador. El enlace ya está copiado: pégalo en el navegador y termina ahí la sesión — Koru sigue esperando y continuará solo.",
              )}
            </p>
            <textarea className="loot-modal-paste" rows={4} readOnly value={manualUrl} />
            <button onClick={() => navigator.clipboard?.writeText(manualUrl).catch(() => {})}>
              {tr("Copiar otra vez")}
            </button>
          </div>
        </div>
      )}

      {/* LA FICHA DE PILOTO — una sola instancia a nivel App: se abre desde cualquier sección
          y las acciones de dentro (ver en el mapa, abrir Social) reusan los puentes que ya hay. */}
      {fichaPiloto && (
        <FichaPiloto
          name={fichaPiloto.name}
          characterId={fichaPiloto.id}
          onClose={() => setFichaPiloto(null)}
          onVerMapa={(sid) => {
            setFichaPiloto(null);
            verEnMapa(sid);
          }}
          onAbrirSocial={(nombre) => {
            setFichaPiloto(null);
            verEnSocial(nombre);
          }}
        />
      )}
    </main>
  );
}

/* ---------- vistas ---------- */
// Tendencia PvP con "scrub": selector Año/Mes + dos sliders que definen una ventana,





export default App;
