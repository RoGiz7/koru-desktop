// Borrar en dos pasos, en la propia página: el botón se convierte, en el mismo sitio, en la pregunta
// con «Sí, borrar» y «No». La usan TODOS los borrados que preguntan (pedidos, fichas de instalación,
// planes de escalaciones y el formulario de pedido).
//
// ⚠️ POR QUÉ NO `window.confirm` (visto el 04-12): en la app (Tauri), `window.confirm` no enseña
//   nada y el código seguía como si hubieran dicho que sí: la papelera de un pedido lo borraba sin
//   preguntar, y así estaba en la versión publicada. `scripts/verificar_dialogos.mjs` impide que
//   vuelva un diálogo del navegador.
//
// «No», pulsar fuera o Escape deshacen la pregunta. Mientras se borra, los botones esperan.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { tr } from "./i18n";

export function BorrarEnDosPasos({
  pregunta,
  onBorrar,
  children,
  className,
  disabled = false,
  title,
}: {
  /** Nombra lo que se borra: «¿Borrar el pedido de X?». */
  pregunta: string;
  onBorrar: () => unknown;
  /** Lo que dice el botón antes de preguntar. */
  children: ReactNode;
  /** La clase del botón (la de cada pantalla) y de los dos de la pregunta. */
  className?: string;
  disabled?: boolean;
  title?: string;
}) {
  const [paso, setPaso] = useState<"boton" | "pregunta" | "borrando">("boton");
  const caja = useRef<HTMLSpanElement>(null);
  const no = useRef<HTMLButtonElement>(null);
  const vivo = useRef(true);
  useEffect(
    () => () => {
      vivo.current = false;
    },
    [],
  );
  useEffect(() => {
    if (paso !== "pregunta") return;
    // El foco va a «No»: un Intro de más no borra nada.
    no.current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        setPaso("boton");
      }
    };
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setPaso("boton");
    };
    window.addEventListener("keydown", tecla);
    document.addEventListener("mousedown", fuera);
    return () => {
      window.removeEventListener("keydown", tecla);
      document.removeEventListener("mousedown", fuera);
    };
  }, [paso]);

  if (paso === "boton")
    return (
      <button
        className={className}
        disabled={disabled}
        title={title}
        onClick={(e) => {
          // Puede ir dentro de algo pulsable (una tarjeta, una fila): solo este clic.
          e.stopPropagation();
          setPaso("pregunta");
        }}
      >
        {children}
      </button>
    );
  const borrando = paso === "borrando";
  return (
    <span className="ko-borrar" ref={caja} role="group" onClick={(e) => e.stopPropagation()}>
      <span className="small">{pregunta}</span>
      <button
        className={className}
        disabled={borrando}
        onClick={async () => {
          setPaso("borrando");
          try {
            // Quien borra dice el fallo (cada pantalla con su aviso); aquí solo se espera.
            await onBorrar();
          } finally {
            // Si se borró, la fila suele desaparecer con el componente; si no, vuelve el botón.
            if (vivo.current) setPaso("boton");
          }
        }}
      >
        {borrando ? tr("Borrando…") : tr("Sí, borrar")}
      </button>
      <button ref={no} className={className} disabled={borrando} onClick={() => setPaso("boton")}>
        {tr("No")}
      </button>
    </span>
  );
}
