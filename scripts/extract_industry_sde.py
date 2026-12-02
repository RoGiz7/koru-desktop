# Pipeline R3 del PILAR INDUSTRIAL (ver documentacion/RESEARCH_INDUSTRIA.md):
# destila del SDE (zip jsonl) los datos de industria a JSONs compactos para public/.
#
#   python extract_industry_sde.py <ruta-al-zip-jsonl> <ruta-a-public>
#
# Genera:
#   public/bp_industry.json   — blueprint typeID → actividades compactas:
#       m/r = manufacturing/reaction: {t: seg, in: [[typeID,qty]…], out: [[typeID,qty]…], sk: [[skillID,lvl]…]}
#       i   = invention:              {t, in, out: [[typeID,qty,probabilidad]…], sk}
#       c   = tiempo de copia (seg) · max = maxProductionLimit
#   public/pi_schematics.json — esquema PI → {n: {es,en}, t: seg/ciclo, in: [[typeID,qty]…], out: [typeID,qty], pins}
#   public/pi_edificios.json  — energía (MW) y CPU (tf) de los edificios de PI y del centro de mando
#       por nivel (Planetología · Planificador, «Quién puede hacerlo»). Ver `edificios_pi`.
#
# Formato en ARRAYS a propósito (mismo espíritu que neweden.json): compacto y estable.
# planetResources.jsonl NO se extrae: es de soberanía Equinox (power/workforce/reagent por
# planeta), no de PI. Los nombres de tipos ya viven en market_types.json; aquí solo IDs.
import json
import re
import sys
import zipfile
from pathlib import Path

# Las constantes de la fórmula del extractor de PI (src/piFlujo.ts, `mediaExtractor`): atributo del
# SDE → nombre de la constante en piFlujo.ts. Salen de los valores POR DEFECTO de esos atributos y
# ningún tipo de ECU los cambia (build 3766037). Si FC los toca, la media que enseña Koru dejaría de
# cuadrar con el «Promedio por hora» del juego SIN ningún error: por eso esta regeneración FALLA.
ECU_ATRIBUTOS = {1683: "ECU_DECAY", 1687: "ECU_RUIDO"}


def comprueba_ecu(z: zipfile.ZipFile) -> list:
    """Lista de fallos (vacía si todo cuadra) entre el SDE y las constantes de src/piFlujo.ts."""
    fuente = (Path(__file__).resolve().parent.parent / "src" / "piFlujo.ts").read_text(encoding="utf-8")
    fallos = []
    sde = {}
    with z.open("dogmaAttributes.jsonl") as f:
        for line in f:
            d = json.loads(line)
            if d["_key"] in ECU_ATRIBUTOS:
                sde[d["_key"]] = d.get("defaultValue")
    with z.open("typeDogma.jsonl") as f:
        for line in f:
            d = json.loads(line)
            for a in d.get("dogmaAttributes", []):
                if a["attributeID"] in ECU_ATRIBUTOS:
                    fallos.append("el tipo %s cambia el atributo %s (%s): la fórmula ya no es una"
                                  % (d["_key"], a["attributeID"], a.get("value")))
    for attr, nombre in ECU_ATRIBUTOS.items():
        m = re.search(r"export const %s = ([0-9.]+);" % nombre, fuente)
        if not m:
            fallos.append("no encuentro `export const %s` en src/piFlujo.ts" % nombre)
        elif attr not in sde:
            fallos.append("el SDE ya no trae el atributo %s" % attr)
        elif float(m.group(1)) != sde[attr]:
            fallos.append("%s (atributo %s): el SDE dice %s y piFlujo.ts %s"
                          % (nombre, attr, sde[attr], m.group(1)))
    return fallos


# ---------------------------------------------------------------------------------------------
# Edificios de PI (fase 3B). Lo que el SDE dice HOY (build 3766037), comprobado a mano: si un SDE
# nuevo lo cambia, la regeneración FALLA y no escribe nada, porque el techo de fábricas por planeta
# de la pantalla saldría mal SIN ningún error. Energía = powerLoad (15) / powerOutput (11); CPU =
# cpuLoad (49) / cpuOutput (48); el cabezal de extracción, de la unidad de control (1691 / 1690).
EDIFICIOS_ESPERADOS = {
    "basica": [800, 200],
    "avanzada": [700, 500],
    "alta": [400, 1100],
    "lanzadera": [700, 3600],
    "almacen": [700, 500],
    "ecu": [2600, 400],
    "cabezal": [550, 110],
}
CENTRO_MANDO_ESPERADO = [[6000, 1675], [9000, 7057], [12000, 12136], [15000, 17215], [17000, 21315], [19000, 25415]]
# ⚠️ La fábrica de alta tecnología SOLO existe en dos tipos de planeta (baldío 2016 y templado 11);
# las demás clases, en los ocho. Exigir ocho a todas haría fallar siempre a esta guarda.
PLANETAS_ALTA = {2016, 11}
# Grupo del producto del esquema → clase de fábrica (los mismos cortes que clasesFabrica en
# src/piPlanificador.ts: P1 básica, P2 y P3 avanzada, P4 alta tecnología).
CLASE_POR_GRUPO = {1042: "basica", 1034: "avanzada", 1040: "avanzada", 1041: "alta"}
GRUPO_CENTRO_MANDO, GRUPO_ALMACEN, GRUPO_LANZADERA, GRUPO_ECU = 1027, 1029, 1030, 1063
A_POWER_LOAD, A_CPU_LOAD, A_POWER_OUT, A_CPU_OUT, A_RESTRICCION = 15, 49, 11, 48, 1632
A_CABEZAL_CPU, A_CABEZAL_POWER = 1690, 1691
# Las dos skills que deciden cuántos planetas lleva un personaje y a qué nivel: Interplanetary
# Consolidation (2495) y Command Center Upgrades (2505). Sus nombres van en este fichero en los DOS
# idiomas porque skill_names.json solo trae el inglés, y escribirlos a mano es la vía segura para
# que acaben diciendo algo distinto que el juego.
SKILLS_PI = (2495, 2505)


def edificios_pi(z: zipfile.ZipFile) -> tuple:
    """(datos para pi_edificios.json, lista de fallos). Con algún fallo no se escribe NADA."""
    fallos = []
    tipos = {}
    with z.open("types.jsonl") as f:
        for line in f:
            line = line.strip()
            if line:
                t = json.loads(line)
                tipos[t["_key"]] = t
    dogma = {}
    with z.open("typeDogma.jsonl") as f:
        for line in f:
            d = json.loads(line)
            dogma[d["_key"]] = {a["attributeID"]: a["value"] for a in d.get("dogmaAttributes", [])}

    # Las fábricas, por los pins de cada esquema y el grupo de su producto.
    clase_de_pin = {}
    with z.open("planetSchematics.jsonl") as f:
        for line in f:
            row = json.loads(line)
            outs = [t for t in row.get("types", []) if not t.get("isInput")]
            if not outs:
                continue
            clase = CLASE_POR_GRUPO.get(tipos.get(outs[0]["_key"], {}).get("groupID"))
            if clase is None:
                fallos.append("el esquema %s produce un tipo de un grupo que no es P1-P4" % row["_key"])
                continue
            for pin in row.get("pins", []):
                if clase_de_pin.setdefault(pin, clase) != clase:
                    fallos.append("el pin %s sale en fábricas de dos clases" % pin)

    por_clase = {}  # clase → {planeta: (mw, tf)}

    def apunta(clase, tid, mw, tf):
        planeta = dogma.get(tid, {}).get(A_RESTRICCION)
        if planeta is None or mw is None or tf is None:
            fallos.append("al tipo %s (%s) le falta planeta, energía o CPU" % (tid, clase))
            return
        por_clase.setdefault(clase, {}).setdefault(int(planeta), set()).add((mw, tf))

    for pin, clase in clase_de_pin.items():
        d = dogma.get(pin, {})
        apunta(clase, pin, d.get(A_POWER_LOAD), d.get(A_CPU_LOAD))
    centros = {}  # planeta → [(mw, tf, publicado, nombre)]
    for tid, t in tipos.items():
        g = t.get("groupID")
        d = dogma.get(tid, {})
        if g == GRUPO_ALMACEN:
            apunta("almacen", tid, d.get(A_POWER_LOAD), d.get(A_CPU_LOAD))
        elif g == GRUPO_LANZADERA:
            apunta("lanzadera", tid, d.get(A_POWER_LOAD), d.get(A_CPU_LOAD))
        elif g == GRUPO_ECU:
            apunta("ecu", tid, d.get(A_POWER_LOAD), d.get(A_CPU_LOAD))
            apunta("cabezal", tid, d.get(A_CABEZAL_POWER), d.get(A_CABEZAL_CPU))
        elif g == GRUPO_CENTRO_MANDO:
            planeta = d.get(A_RESTRICCION)
            if planeta is None:
                fallos.append("el centro de mando %s no dice su planeta" % tid)
                continue
            centros.setdefault(int(planeta), []).append(
                (d.get(A_POWER_OUT), d.get(A_CPU_OUT), bool(t.get("published")), t["name"]["en"]))

    clases = {}
    for clase, esperado in EDIFICIOS_ESPERADOS.items():
        planetas = por_clase.get(clase, {})
        quiere = PLANETAS_ALTA if clase == "alta" else None
        if quiere is not None and set(planetas) != quiere:
            fallos.append("%s: está en los planetas %s y no en %s" % (clase, sorted(planetas), sorted(quiere)))
        if quiere is None and len(planetas) != 8:
            fallos.append("%s: está en %d tipos de planeta, no en 8" % (clase, len(planetas)))
        valores = set().union(*planetas.values()) if planetas else set()
        if len(valores) != 1:
            fallos.append("%s: no da lo mismo en todos los planetas (%s)" % (clase, sorted(valores)))
            continue
        mw, tf = next(iter(valores))
        if [mw, tf] != esperado:
            fallos.append("%s: el SDE dice %s MW / %s tf y lo comprobado a mano %s / %s"
                          % (clase, mw, tf, esperado[0], esperado[1]))
        clases[clase] = [int(mw), int(tf)]

    # Centro de mando: el nivel 0 es el PUBLICADO; los niveles 1 a 5 salen de los cinco tipos
    # antiguos SIN PUBLICAR de cada planeta («Limited», «Standard», «Improved», «Advanced»,
    # «Elite» … Command Center). ⚠️ Si un SDE futuro los quita, esto falla y lo sabremos.
    niveles = None
    if len(centros) != 8:
        fallos.append("centros de mando en %d tipos de planeta, no en 8" % len(centros))
    for planeta, lista in sorted(centros.items()):
        lista.sort(key=lambda c: c[0])
        orden = [[c[0], c[1]] for c in lista]
        if len(lista) != 6 or not lista[0][2] or any(c[2] for c in lista[1:]):
            fallos.append("planeta %s: hace falta 1 centro de mando publicado y 5 sin publicar (%s)"
                          % (planeta, [c[3] for c in lista]))
        elif any(orden[i][0] >= orden[i + 1][0] or orden[i][1] >= orden[i + 1][1] for i in range(5)):
            fallos.append("planeta %s: los seis niveles no crecen en energía y CPU (%s)" % (planeta, orden))
        if niveles is None:
            niveles = orden
        elif orden != niveles:
            fallos.append("planeta %s: sus niveles no son los de los demás (%s)" % (planeta, orden))
    if niveles is not None and niveles != CENTRO_MANDO_ESPERADO:
        fallos.append("centro de mando: el SDE dice %s y lo comprobado a mano %s" % (niveles, CENTRO_MANDO_ESPERADO))

    skills = {}
    for sid in SKILLS_PI:
        t = tipos.get(sid)
        nombre = (t or {}).get("name") or {}
        if not t or not t.get("published") or not nombre.get("es") or not nombre.get("en"):
            fallos.append("la skill %s no está publicada o le falta el nombre en algún idioma" % sid)
            continue
        skills[str(sid)] = {"es": nombre["es"], "en": nombre["en"]}

    datos = {
        "nota": "MW y tf de cada edificio de PI, y del centro de mando por nivel (0 a 5). El nivel 0 es "
                "el centro de mando publicado; los niveles 1 a 5, los tipos sin publicar Limited, Standard, "
                "Improved, Advanced y Elite Command Center (extract_industry_sde.py).",
        "clases": clases,
        "centroMando": [[int(a), int(b)] for a, b in (niveles or [])],
        "skills": skills,
    }
    return datos, fallos


def compact_activity(a: dict, with_prob: bool) -> dict:
    out: dict = {"t": a.get("time", 0)}
    if a.get("materials"):
        out["in"] = [[m["typeID"], m["quantity"]] for m in a["materials"]]
    prods = a.get("products") or []
    if prods:
        if with_prob:
            out["out"] = [[p["typeID"], p["quantity"], p.get("probability", 1.0)] for p in prods]
        else:
            out["out"] = [[p["typeID"], p["quantity"]] for p in prods]
    if a.get("skills"):
        out["sk"] = [[s["typeID"], s["level"]] for s in a["skills"]]
    return out


def main() -> int:
    if len(sys.argv) != 3:
        print(__doc__)
        return 1
    zpath, public = Path(sys.argv[1]), Path(sys.argv[2])
    bps: dict = {}
    pis: dict = {}
    with zipfile.ZipFile(zpath) as z:
        fallos_ecu = comprueba_ecu(z)
        if fallos_ecu:
            for f in fallos_ecu:
                print("ERROR (extractor de PI): " + f, file=sys.stderr)
            print("No se escribe nada: revisa mediaExtractor en src/piFlujo.ts.", file=sys.stderr)
            return 1
        edificios, fallos_ed = edificios_pi(z)
        if fallos_ed:
            for f in fallos_ed:
                print("ERROR (edificios de PI): " + f, file=sys.stderr)
            print("No se escribe nada: revisa EDIFICIOS_ESPERADOS / CENTRO_MANDO_ESPERADO.", file=sys.stderr)
            return 1
        # ⚠️ MARCA DE «SIN PUBLICAR» (`np`), que NO es lo mismo que descartar.
        #
        # El problema: `blueprints.jsonl` trae planos que no existen en el juego, y uno hace daño
        # de verdad — el **45732 «Test Reaction Blueprint»** produce el MISMO Tungsten Carbide
        # (16672) que la fórmula real 46207, pero con números de juguete (360 s en vez de 10.800,
        # salida 20 en vez de 10.000, sin bloque de combustible). Al encadenar reacciones, un
        # índice producto→fórmula puede quedarse con el test y calcular una cadena entera con
        # datos falsos SIN dar ningún error.
        #
        # La primera versión los DESCARTABA, y estaba mal: 905 planos fuera dejaban **204 objetos
        # PUBLICADOS sin ninguna receta** (módulos de facción como el Republic Fleet Carbonized
        # Lead o el Caldari Navy Medium Shield Extender). Si alguien tiene uno de esos BPC, su
        # biblioteca diría «este plano no fabrica nada» — cambiar una mentira por otra.
        #
        # Así que se quedan TODOS, con `np: 1` si no están publicados. La app decide: la biblioteca
        # los resuelve igual (tienes el plano, es tuyo), pero los índices producto→fórmula del
        # árbol los saltan, que es donde estaba el veneno.
        published = set()
        with z.open("types.jsonl") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                t = json.loads(line)
                if t.get("published"):
                    published.add(t["_key"])
        n_np = 0
        with z.open("blueprints.jsonl") as f:
            for line in f:
                row = json.loads(line)
                acts = row.get("activities") or {}
                entry: dict = {}
                if "manufacturing" in acts:
                    entry["m"] = compact_activity(acts["manufacturing"], with_prob=False)
                if "reaction" in acts:
                    entry["r"] = compact_activity(acts["reaction"], with_prob=False)
                if "invention" in acts:
                    entry["i"] = compact_activity(acts["invention"], with_prob=True)
                if "copying" in acts:
                    entry["c"] = acts["copying"].get("time", 0)
                if row.get("maxProductionLimit"):
                    entry["max"] = row["maxProductionLimit"]
                # Solo blueprints con alguna actividad útil (los hay vacíos/legacy).
                if entry:
                    if published and row["_key"] not in published:
                        entry["np"] = 1  # no publicado: no debe entrar en los índices del árbol
                        n_np += 1
                    bps[str(row["_key"])] = entry
        with z.open("planetSchematics.jsonl") as f:
            for line in f:
                row = json.loads(line)
                name = row.get("name") or {}
                inputs = [[t["_key"], t["quantity"]] for t in row.get("types", []) if t.get("isInput")]
                outs = [t for t in row.get("types", []) if not t.get("isInput")]
                if not outs:
                    continue
                pis[str(row["_key"])] = {
                    "n": {"es": name.get("es", ""), "en": name.get("en", "")},
                    "t": row.get("cycleTime", 0),
                    "in": inputs,
                    "out": [outs[0]["_key"], outs[0]["quantity"]],
                    "pins": row.get("pins", []),
                }

    public.mkdir(parents=True, exist_ok=True)
    bp_path = public / "bp_industry.json"
    pi_path = public / "pi_schematics.json"
    bp_path.write_text(json.dumps(bps, separators=(",", ":")), encoding="utf-8")
    pi_path.write_text(json.dumps(pis, separators=(",", ":")), encoding="utf-8")
    ed_path = public / "pi_edificios.json"
    ed_path.write_text(json.dumps(edificios, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"bp_industry.json: {len(bps)} blueprints · {bp_path.stat().st_size / 1e6:.2f} MB "
          f"· {n_np} marcados sin publicar (np)")
    # Guarda: el plano de prueba DEBE seguir estando (para no romper a quien lo tenga) pero
    # SIEMPRE marcado, que es lo que impide que envenene el árbol de reacciones.
    if bps.get("45732") and not bps["45732"].get("np"):
        print("AVISO: el Test Reaction Blueprint (45732) NO está marcado `np`: revisa el filtro.",
              file=sys.stderr)
    print(f"pi_schematics.json: {len(pis)} esquemas · {pi_path.stat().st_size / 1e3:.1f} KB")
    print(f"pi_edificios.json: {len(edificios['clases'])} clases · {len(edificios['centroMando'])} niveles de centro de mando")
    return 0


if __name__ == "__main__":
    sys.exit(main())
