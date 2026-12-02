#!/usr/bin/env python3
"""El índice de cada planeta en su sistema, para llamar a una colonia de PI por su nombre.

## Por qué existe (2026-12-02)

ESI da de cada colonia el `planet_id`, el sistema y el tipo de planeta, pero NO su nombre. Con eso
la fila de Planetología decía «Jita · lava», y dos colonias del mismo tipo en el mismo sistema (que
las hay) no se distinguían. El nombre de un planeta en EVE es el de su sistema más su
`celestialIndex` en números romanos («Jita IV»), y `mapPlanets.jsonl` trae los dos: `_key` (el
`planet_id`) y `celestialIndex`. El nombre del sistema ya llega con la colonia (`system_name`), así
que aquí solo hace falta el índice.

## El formato, compacto a propósito

68.407 planetas. Un diccionario `{"planet_id": índice}` pesa ~890 KB; este, ~205 KB:

    {"d": "<diferencias en base 36, separadas por comas>", "i": "<un carácter base 36 por planeta>"}

- `d`: los `planet_id` ORDENADOS, el primero entero y cada uno después como la diferencia con el
  anterior (casi siempre 1 a 7: los ids de un sistema van seguidos, con sus lunas y cinturones en
  medio). En base 36.
- `i`: el `celestialIndex` de cada planeta, en el mismo orden, un carácter base 36 cada uno.
  ⚠️ Un carácter alcanza hasta 35; hoy el máximo es 18. Si un SDE trajera uno mayor, la guarda lo
  para: no se escribe un fichero que se descodifica mal en silencio.

Lo lee `src/piComun.ts` (`nombrePlaneta`), solo al abrir Planetología. Un `planet_id` que no esté
aquí deja la fila como antes (sistema, tipo y nivel): nunca un nombre inventado.

Uso:  python scripts/extract_planet_index.py [--sde RUTA_ZIP] [--dry]
      --sde  usa ese zip en vez del build más alto de ../documentacion/sde-source/
      --dry  no escribe nada, solo dice qué cambiaría

LA PRUEBA de oro: con --sde apuntando a un SDE anterior tiene que reproducir byte a byte el fichero
que salió de él. La primera vez se comprobó con 3754864 y 3766037 (los dos dan el mismo fichero:
no cambió ningún planeta entre ellos).
"""
import argparse
import glob
import io
import json
import os
import sys
import zipfile

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(RAIZ, "public", "planet_index.json")
B36 = "0123456789abcdefghijklmnopqrstuvwxyz"


def elige_sde(ruta):
    if ruta:
        return ruta
    # sorted()[-1] y no glob()[0]: el orden del glob no es el del número de build.
    zips = sorted(glob.glob(os.path.join(RAIZ, "..", "documentacion", "sde-source", "*jsonl.zip")))
    if not zips:
        sys.exit("ERROR: no encuentro el SDE en ../documentacion/sde-source/*jsonl.zip")
    return zips[-1]


def b36(n):
    s = ""
    while True:
        s = B36[n % 36] + s
        n //= 36
        if n == 0:
            return s


def construye(z):
    planetas = []
    with z.open("mapPlanets.jsonl") as f:
        for linea in f:
            d = json.loads(linea)
            planetas.append((d["_key"], d["celestialIndex"], d["solarSystemID"]))
    planetas.sort()
    return planetas


def guardas(planetas):
    fallos = []
    if len(planetas) < 60000:
        fallos.append("solo %d planetas (había 68.407): ¿cambió mapPlanets?" % len(planetas))
    vistos = set()
    for pid, idx, sis in planetas:
        if not (1 <= idx <= 35):
            fallos.append("planeta %d con celestialIndex %r: no cabe en un carácter" % (pid, idx))
        if (sis, idx) in vistos:
            fallos.append("dos planetas con el índice %d en el sistema %d" % (idx, sis))
        vistos.add((sis, idx))
    ids = [p[0] for p in planetas]
    if len(set(ids)) != len(ids):
        fallos.append("planet_id repetidos")
    return fallos[:10]


def codifica(planetas):
    ids = [p[0] for p in planetas]
    dif = [ids[0]] + [b - a for a, b in zip(ids, ids[1:])]
    return {"d": ",".join(b36(x) for x in dif), "i": "".join(B36[p[1]] for p in planetas)}


def descodifica(dato):
    """La misma cuenta que hará la pantalla, para comprobar el fichero ANTES de escribirlo."""
    ids, acc = [], 0
    for x in dato["d"].split(","):
        acc += int(x, 36)
        ids.append(acc)
    return {pid: int(c, 36) for pid, c in zip(ids, dato["i"])}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--sde", default="")
    ap.add_argument("--dry", action="store_true")
    args = ap.parse_args()

    ruta = elige_sde(args.sde)
    print("SDE elegido: %s" % os.path.basename(ruta))
    with zipfile.ZipFile(ruta) as z:
        planetas = construye(z)
    print("Planetas: %d en %d sistemas" % (len(planetas), len({p[2] for p in planetas})))

    fallos = guardas(planetas)
    dato = codifica(planetas)
    vuelta = descodifica(dato)
    if len(vuelta) != len(planetas) or any(vuelta.get(pid) != idx for pid, idx, _ in planetas):
        fallos.append("el fichero no se descodifica igual que los datos")
    if fallos:
        for f in fallos:
            print("  GUARDA: %s" % f)
        sys.exit("ERROR: guardas en rojo, no se escribe nada.")
    print("Guardas en verde (y se descodifica igual que los datos).")

    texto = json.dumps(dato, separators=(",", ":"))
    if os.path.exists(OUT):
        viejo = descodifica(json.load(io.open(OUT, encoding="utf-8")))
        nuevos = sum(1 for p in vuelta if p not in viejo)
        quitados = sum(1 for p in viejo if p not in vuelta)
        cambian = sum(1 for p in vuelta if p in viejo and viejo[p] != vuelta[p])
        print("Frente al que había: +%d -%d ~%d" % (nuevos, quitados, cambian))
    print("Pesa %d bytes." % len(texto.encode("utf-8")))

    if args.dry:
        print("--dry: no se ha escrito nada.")
        return
    # Minificado y sin salto final, como el resto de public/.
    io.open(OUT, "w", encoding="utf-8", newline="").write(texto)
    print("Escrito %s" % os.path.relpath(OUT, RAIZ))


if __name__ == "__main__":
    main()
