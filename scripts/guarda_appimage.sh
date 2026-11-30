#!/usr/bin/env bash
# ★ LA GUARDA DEL APPIMAGE: falla si el AppImage lleva dentro `libwayland-client`.
#
#   bash scripts/guarda_appimage.sh <ruta/al/fichero.AppImage>
#
# POR QUÉ EXISTE (30-11): en Wayland, un AppImage que trae su propia `libwayland-client`, más vieja
# que la del sistema, no arranca: «Could not create default EGL display: EGL_BAD_PARAMETER». Tauri
# lo arregló en su empaquetador (tauri-bundler 2.10.0), pero un arreglo de una dependencia vuelve
# a romperse en silencio el día que alguien la cambia. Esta guarda es lo que lo deja a la vista.
#
# Qué hace:
#   · `libwayland-client*` dentro → la lista y sale con 1. Es la que da el error del usuario.
#   · Las demás `libwayland-*` (-cursor, -egl, -server) → las lista como AVISO y no falla. Con un
#     solo usuario de Linux, si dan guerra nos lo dirá (decidido el 30-11).
#   · Sin fichero, o sin poder desmontarlo → sale con 1. ⚠️ Una guarda que no encuentra lo que mira
#     no puede salir verde: si «no encontré libwayland» saliera también cuando no se desmontó nada,
#     la guarda pasaría con cualquier AppImage, o sin ninguno.
#
# Corre en Linux (el runner de Ubuntu): desmontar un AppImage es ejecutar un binario de Linux.
# `--appimage-extract` no necesita FUSE.
set -uo pipefail

if [ "$#" -ne 1 ]; then
  echo "uso: $0 <fichero.AppImage>" >&2
  exit 1
fi

entrada="$1"
if [ ! -f "$entrada" ]; then
  echo "❌ guarda_appimage: no existe el fichero «$entrada»" >&2
  exit 1
fi
appimage="$(cd "$(dirname "$entrada")" && pwd)/$(basename "$entrada")"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
chmod +x "$appimage"

# Se desmonta DENTRO de $tmp: `--appimage-extract` escribe `squashfs-root/` en el directorio actual.
if ! (cd "$tmp" && "$appimage" --appimage-extract >/dev/null); then
  echo "❌ guarda_appimage: no se pudo desmontar «$appimage»" >&2
  exit 1
fi
raiz="$tmp/squashfs-root"
# Comprobación de que lo desmontado ES un AppImage de verdad, y no un directorio vacío: sin el
# AppRun no se ha mirado nada.
if [ ! -d "$raiz" ] || [ ! -e "$raiz/AppRun" ]; then
  echo "❌ guarda_appimage: desmontado, pero sin squashfs-root/AppRun: no se ha mirado nada" >&2
  exit 1
fi

total="$(find "$raiz" -type f | wc -l)"
cliente="$(find "$raiz" -name 'libwayland-client*' | sed "s|^$raiz/||" | sort)"
otras="$(find "$raiz" -name 'libwayland-*' ! -name 'libwayland-client*' | sed "s|^$raiz/||" | sort)"

echo "guarda_appimage: $(basename "$appimage") — $total ficheros mirados"
if [ -n "$otras" ]; then
  echo "⚠️  AVISO (no falla): otras libwayland dentro del AppImage:"
  echo "$otras" | sed 's/^/     /'
fi
if [ -n "$cliente" ]; then
  echo "❌ FALLA: el AppImage lleva libwayland-client (en Wayland: EGL_BAD_PARAMETER):"
  echo "$cliente" | sed 's/^/     /'
  exit 1
fi
echo "✅ sin libwayland-client"
exit 0
