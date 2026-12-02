import { useState } from "react";

/** Una preferencia de vista que se recuerda entre sesiones (orden, ventana, pestaña). Vive en el
 *  navegador de ESTE piloto: es comodidad de pantalla, no dato. Si el almacén falla o está
 *  vacío, el valor por defecto — nunca un error.
 *
 *  ⚠️ `clave` es la clave ENTERA de localStorage, con su prefijo (`koru-cazador-…`,
 *  `koru-pi-…`). Cuando vivía en cazador.tsx el prefijo lo ponía la función; al sacarla a común
 *  cada llamada lo escribe entero, para que las claves que ya tiene guardadas la gente no cambien
 *  y nadie pierda su orden. */
export function usePref<T extends string | number>(
  clave: string,
  porDefecto: T,
  valida: (v: unknown) => v is T,
) {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(clave);
      if (raw == null) return porDefecto;
      const parsed: unknown = JSON.parse(raw);
      return valida(parsed) ? parsed : porDefecto;
    } catch {
      return porDefecto;
    }
  });
  const set = (n: T) => {
    setV(n);
    try {
      localStorage.setItem(clave, JSON.stringify(n));
    } catch {
      /* sin almacén: se queda en memoria */
    }
  };
  return [v, set] as const;
}
