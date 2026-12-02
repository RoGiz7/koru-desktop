#!/usr/bin/env python3
# Genera public/pi_p0_planets.json: la tabla P0 (materias primas) -> tipos de planeta que las
# producen, con typeIDs del SDE. Es la base del planificador inverso de Planetología R1b
# ("para fabricar T necesitas estos P0, y estos tipos de planeta los dan").
#
# FUENTE de la tabla planeta<->P0: EVE University Wiki, "Planetary Commodities" (Tier 1),
# https://wiki.eveuniversity.org/Planetary_Commodities  — verificada en vivo 2026-07-13.
# Motivo de no usar el SDE para esto: el mapeo P0->tipo de planeta NO vive de forma limpia en el
# SDE moderno (planetResources.jsonl del build actual es soberanía Equinox, no PI). La tabla es
# datos de juego estables desde Tyrannis; se congela aquí con su fuente.
# Se cruzó con un resumen agregado de la comunidad y este resultó INCOMPLETO (12/15 P0), por eso
# manda EVE Uni. typeIDs y nombres EN: public/market_types.json (grupo 1333, materias primas PI).
#
# Uso:  python3 scripts/build_pi_p0_planets.py
# (Idempotente; lee public/market_types.json para resolver typeIDs por nombre.)
#
# Nombre en ESPAÑOL (campo `es`, 02-12): sale de `types.jsonl` del SDE (el build más alto de
# ../documentacion/sde-source/, como los extractores). Antes solo había `en`, y en la pantalla
# convivían «Carbon Compounds» y «Biocombustible». Si el SDE no trae el nombre en español de alguno
# de los 15, o su nombre inglés no es el de market_types.json, FALLA: no se escribe una tabla a
# medias. ⚠️ sde_check.py solo descubre `extract_*.py`: este no sale en su lista, así que con un SDE
# nuevo hay que lanzarlo a mano (está en el orden de regeneración de CLAUDE.md).
#
# Nombre en ESPAÑOL de los ocho TIPOS DE PLANETA (campo `planets[k].es`, 02-12): del mismo
# `types.jsonl`, grupo 7, con los typeIDs de las colonias (los de PLANETA_TYPEID en src/piComun.ts;
# la otra tanda del SDE con los mismos nombres —56018…, 30889, 73911— no es la de las colonias).
# Antes la pantalla decía «barren, gas» también en castellano: la clave de ESI pasada por `tr`.
# ⚠️ El nombre NO viene siempre igual: seis son «Planeta (baldío)» y dos «Planeta de lava» /
# «Planeta de plasma». Se toma lo de dentro del paréntesis o lo que sigue a «Planeta de »; otra
# forma, o un inglés que no sea «Planet (<Clave>)», FALLA.

import glob
import json
import sys
import zipfile
from pathlib import Path

# --- Tabla VERIFICADA contra EVE University (P0 -> tipos de planeta) ---
# Claves de planeta = string que devuelve ESI en planet_type (minúsculas).
P0_TO_PLANETS = {
    "Aqueous Liquids":   ["barren", "gas", "ice", "oceanic", "storm", "temperate"],
    "Autotrophs":        ["temperate"],
    "Base Metals":       ["barren", "gas", "lava", "plasma", "storm"],
    "Carbon Compounds":  ["barren", "oceanic", "temperate"],
    "Complex Organisms": ["oceanic", "temperate"],
    "Felsic Magma":      ["lava"],
    "Heavy Metals":      ["ice", "lava", "plasma"],
    "Ionic Solutions":   ["gas", "storm"],
    "Microorganisms":    ["barren", "ice", "oceanic", "temperate"],
    "Noble Gas":         ["gas", "ice", "storm"],
    "Noble Metals":      ["barren", "plasma"],
    "Non-CS Crystals":   ["lava", "plasma"],
    "Planktic Colonies": ["ice", "oceanic"],
    "Reactive Gas":      ["gas"],
    "Suspended Plasma":  ["lava", "plasma", "storm"],
}

# typeID de cada tipo de planeta de colonia (los mismos que PLANETA_TYPEID en src/piComun.ts).
PLANET_TYPEIDS = {
    "temperate": 11, "ice": 12, "gas": 13, "oceanic": 2014,
    "lava": 2015, "barren": 2016, "storm": 2017, "plasma": 2063,
}

PLANET_NAMES_EN = {
    "barren": "Barren", "gas": "Gas", "ice": "Ice", "lava": "Lava",
    "oceanic": "Oceanic", "plasma": "Plasma", "storm": "Storm", "temperate": "Temperate",
}


def nombre_tipo_es(es: str) -> str | None:
    """«Planeta (baldío)» -> «baldío»; «Planeta de lava» -> «lava»; otra forma -> None."""
    if es.startswith("Planeta (") and es.endswith(")"):
        return es[len("Planeta ("):-1]
    if es.startswith("Planeta de "):
        return es[len("Planeta de "):]
    return None


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    market = json.loads((root / "public" / "market_types.json").read_text(encoding="utf-8"))
    name_to_id = {e["n"]: e["i"] for e in market}

    # Resolver typeIDs por nombre (fallar ruidosamente si el SDE cambia un nombre).
    p0 = {}
    for name, planets in P0_TO_PLANETS.items():
        tid = name_to_id.get(name)
        if tid is None:
            print(f"ERROR: P0 '{name}' no está en market_types.json", file=sys.stderr)
            return 1
        p0[str(tid)] = {"en": name, "planets": planets}

    # Nombre en español, del SDE. Mismo glob que los extractores: sorted()[-1], no glob()[0].
    zips = sorted(glob.glob(str(root / ".." / "documentacion" / "sde-source" / "*jsonl.zip")))
    if not zips:
        print("ERROR: no encuentro el SDE en ../documentacion/sde-source/*jsonl.zip", file=sys.stderr)
        return 1
    nombres = {}
    ids_planeta = {str(v) for v in PLANET_TYPEIDS.values()}
    with zipfile.ZipFile(zips[-1]) as z, z.open("types.jsonl") as f:
        for line in f:
            t = json.loads(line)
            if str(t["_key"]) in p0 or str(t["_key"]) in ids_planeta:
                nombres[str(t["_key"])] = t.get("name") or {}
    for tid, rec in p0.items():
        n = nombres.get(tid, {})
        if n.get("en") != rec["en"] or not n.get("es"):
            print(f"ERROR: el SDE da para {tid} en={n.get('en')!r} es={n.get('es')!r} "
                  f"(market_types.json dice {rec['en']!r})", file=sys.stderr)
            return 1
        p0[tid] = {"en": rec["en"], "es": n["es"], "planets": rec["planets"]}

    # Nombre en español de cada tipo de planeta.
    planeta_es = {}
    for pk, tid in PLANET_TYPEIDS.items():
        n = nombres.get(str(tid), {})
        es = nombre_tipo_es(n.get("es") or "")
        if n.get("en") != f"Planet ({PLANET_NAMES_EN[pk]})" or not es:
            print(f"ERROR: el SDE da para el planeta {tid} en={n.get('en')!r} es={n.get('es')!r} "
                  f"(se esperaba 'Planet ({PLANET_NAMES_EN[pk]})' y 'Planeta (…)' o 'Planeta de …')",
                  file=sys.stderr)
            return 1
        planeta_es[pk] = es

    # Inversa planeta -> [typeIDs de P0].
    planets = {k: {"en": v, "es": planeta_es[k], "p0": []} for k, v in PLANET_NAMES_EN.items()}
    for tid, rec in p0.items():
        for pk in rec["planets"]:
            planets[pk]["p0"].append(int(tid))
    for pk in planets:
        planets[pk]["p0"].sort()

    # --- VALIDACIÓN: en EVE, cada tipo de planeta produce EXACTAMENTE 5 P0 ---
    bad = {pk: len(v["p0"]) for pk, v in planets.items() if len(v["p0"]) != 5}
    if bad:
        print(f"ERROR de validación: planetas con != 5 P0: {bad}", file=sys.stderr)
        return 1
    if len(p0) != 15:
        print(f"ERROR: esperados 15 P0, hay {len(p0)}", file=sys.stderr)
        return 1

    out = {
        "_meta": {
            "source": "EVE University Wiki - Planetary_Commodities (Tier 1)",
            "source_url": "https://wiki.eveuniversity.org/Planetary_Commodities",
            "verified": "2026-07-13",
            "note": "P0 raw materials -> planet types (ESI planet_type string). typeIDs de market_types.json (grupo 1333). Cada tipo de planeta produce 5 P0 (validado).",
        },
        "p0": p0,
        "planets": planets,
    }
    dest = root / "public" / "pi_p0_planets.json"
    dest.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"OK -> {dest} ({len(p0)} P0, {len(planets)} tipos de planeta, 5 P0/planeta)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
