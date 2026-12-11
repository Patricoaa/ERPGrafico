#!/usr/bin/env python3
"""Cruza cada entidad de entity-view con su tipo TS y con el serializer de lista del backend.

Para cada `defineEntity<T>()` informa:
  - qué propiedades del tipo T usa la entidad (en campos o vistas) y cuáles no;
  - qué campos declarados nunca entran en `table.columns`;
  - si hay un serializer DRF que corresponda a T (por nombre o por Meta.model) y, si lo hay,
    qué propiedades de T no envía (datos fantasma) y qué campos envía que T no declara.

Solo lectura y sin dependencias (stdlib). Heurístico: el emparejamiento tipo→serializer es por
nombre, así que lo no emparejado se lista aparte para revisarlo a mano. No sustituye `tsc`.

Uso: python3 scripts/audit_entity_data.py [--json salida.json] [--md salida.md]
"""

from __future__ import annotations

import argparse
import ast
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONT = ROOT / "frontend"
BACK = ROOT / "backend"

# ── TypeScript ──────────────────────────────────────────────────────────────

IFACE = re.compile(r"export\s+(?:interface|type)\s+(\w+)(?:<[^>]*>)?\s*(?:extends\s+([\w,\s<>]+?))?\s*(?:=\s*)?\{")


def _balanced(text: str, start: int) -> str:
    """Cuerpo entre la llave en `start` y su pareja."""
    depth, i = 0, start
    while i < len(text):
        c = text[i]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return text[start + 1 : i]
        i += 1
    return text[start + 1 :]


def _top_level_props(body: str) -> set[str]:
    props, depth = set(), 0
    for line in body.splitlines():
        stripped = line.strip()
        if depth == 0:
            m = re.match(r"(?:readonly\s+)?(\w+)\??\s*:", stripped)
            if m:
                props.add(m.group(1))
        depth += line.count("{") - line.count("}")
        depth = max(depth, 0)
    return props


_TYPE_INDEX: dict[str, list[tuple[Path, set[str], list[str]]]] = {}


def index_types() -> None:
    files = [p for p in sorted(FRONT.rglob("*.ts")) if "node_modules" not in p.parts and ".next" not in p.parts]
    files += [p for p in sorted(FRONT.rglob("*.tsx")) if "node_modules" not in p.parts and ".next" not in p.parts]
    for path in files:
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        for m in IFACE.finditer(text):
            name = m.group(1)
            brace = text.index("{", m.end() - 1)
            props = _top_level_props(_balanced(text, brace))
            parents = [p.strip().split("<")[0] for p in (m.group(2) or "").split(",") if p.strip()]
            _TYPE_INDEX.setdefault(name, []).append((path, props, parents))


_IMPORT_RE = re.compile(r"import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+[\"']([^\"']+)[\"']")


def _imported_module(name: str, source: Path | None) -> Path | None:
    """Archivo del que la entidad importa `name` (alias `@/` o relativo), o None si no se puede saber."""
    if source is None or not source.exists():
        return None
    for names, module in _IMPORT_RE.findall(source.read_text(encoding="utf-8")):
        if name not in {n.strip().split(" as ")[0].replace("type ", "").strip() for n in names.split(",")}:
            continue
        base = FRONT / module[2:] if module.startswith("@/") else (source.parent / module if module.startswith(".") else None)
        if base is None:
            return None
        for cand in (base.with_suffix(".ts"), base.with_suffix(".tsx"), base / "index.ts", base / "index.tsx"):
            if cand.exists():
                return cand.resolve()
        return base.resolve()
    return None


def _is_barrel(path: Path) -> bool:
    return path.name.startswith("index.")


def type_props(name: str, source: Path | None = None, seen: frozenset[str] = frozenset()) -> tuple[set[str], Path | None, str]:
    """Propiedades de `name`, incluidas las heredadas. Devuelve (props, archivo, nota)."""
    options = _TYPE_INDEX.get(name, [])
    if not options:
        return set(), None, "tipo no encontrado"
    note = ""
    imported = _imported_module(name, source)
    if imported is not None:
        # El import de la entidad manda: si el archivo existe pero ahí `name` no es una interfaz
        # (alias o tipo derivado), no se adivina con otro tipo del mismo nombre.
        exact = [o for o in options if o[0].resolve() == imported]
        if exact:
            options = exact
        elif imported.exists() and not _is_barrel(imported):
            return set(), imported, "tipo declarado como alias o derivado: no resoluble"
    if len(options) > 1:
        # Desambigua por cercanía a la entidad (misma feature).
        feature = source.parts[source.parts.index("features") + 1] if source and "features" in source.parts else None
        near = [o for o in options if feature and f"features/{feature}/" in str(o[0])]
        options = near or options
        if len(options) > 1:
            note = f"{len(options)} definiciones; se usó la más cercana"
    path, props, parents = options[0]
    props = set(props)
    for parent in parents:
        if parent not in seen:
            props |= type_props(parent, source, seen | {name})[0]
    return props, path, note


def _code_only(text: str) -> str:
    """Sin comentarios ni declaraciones de tipo (`prop?: tipo`): solo lo que de verdad lee la entidad."""
    text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
    kept = []
    for line in text.splitlines():
        line = re.sub(r"(?<!:)//.*$", "", line)
        if re.match(r"\s*(?:readonly\s+)?\w+\??:\s*[\w\[\]<>| '\"]+;?\s*$", line) and "f." not in line:
            continue
        kept.append(line)
    return "\n".join(kept)


# ── Entidades ───────────────────────────────────────────────────────────────

ENTITY = re.compile(r"export const (\w+)\s*=\s*defineEntity<(\w+)>\(\)")
FIELDS_BLOCK = re.compile(r"fields:\s*\{")
COLUMNS = re.compile(r"table:\s*\{[^}]*?columns:\s*\[([^\]]*)\]", re.S)


def parse_entities() -> list[dict]:
    out = []
    for path in sorted(FRONT.glob("features/**/*.entity.ts*")):
        text = path.read_text(encoding="utf-8")
        for m in ENTITY.finditer(text):
            name, tname = m.group(1), m.group(2)
            # La entidad llega hasta la siguiente `defineEntity` (o el fin del archivo).
            nxt = ENTITY.search(text, m.end())
            chunk = text[m.start() : nxt.start() if nxt else len(text)]
            fb = FIELDS_BLOCK.search(chunk)
            declared: list[str] = []
            if fb:
                body = _balanced(chunk, fb.end() - 1)
                declared = re.findall(r"^\s{8}(\w+):\s", body, re.M)
            cols_m = COLUMNS.search(chunk)
            columns = re.findall(r'"(\w+)"', cols_m.group(1)) if cols_m else []
            out.append({"entity": name, "type": tname, "file": str(path.relative_to(ROOT)), "declared": declared, "columns": columns, "text": chunk})
    return out


# ── Serializers DRF ─────────────────────────────────────────────────────────


def index_serializers() -> dict[str, dict]:
    result: dict[str, dict] = {}
    for path in sorted(BACK.rglob("*.py")):
        if "venv" in path.parts or "migrations" in path.parts or "tests" in path.parts or "node_modules" in path.parts:
            continue
        if "serializer" not in path.name:
            continue
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except (SyntaxError, UnicodeDecodeError):
            continue
        for node in tree.body:
            if not isinstance(node, ast.ClassDef) or not node.name.endswith("Serializer"):
                continue
            fields: list[str] | str | None = None
            model = None
            declared: set[str] = set()
            for item in node.body:
                if isinstance(item, ast.Assign) and len(item.targets) == 1 and isinstance(item.targets[0], ast.Name):
                    declared.add(item.targets[0].id)
                if isinstance(item, ast.ClassDef) and item.name == "Meta":
                    for stmt in item.body:
                        if isinstance(stmt, ast.Assign) and isinstance(stmt.targets[0], ast.Name):
                            key = stmt.targets[0].id
                            if key == "fields":
                                if isinstance(stmt.value, (ast.List, ast.Tuple)):
                                    fields = [e.value for e in stmt.value.elts if isinstance(e, ast.Constant)]
                                elif isinstance(stmt.value, ast.Constant):
                                    fields = stmt.value.value
                            if key == "model" and isinstance(stmt.value, ast.Name):
                                model = stmt.value.id
            bases = [b.id for b in node.bases if isinstance(b, ast.Name)]
            result[node.name] = {"file": str(path.relative_to(ROOT)), "fields": fields, "model": model, "declared": declared, "bases": bases}
    return result


def index_models() -> dict[str, set[str]]:
    """Campos de cada modelo Django (asignaciones `models.*`; las FK suman `x` y `x_id`)."""
    result: dict[str, set[str]] = {}
    for path in sorted(BACK.rglob("*.py")):
        if any(part in path.parts for part in ("venv", "migrations", "tests", "node_modules")) or ("models" not in path.name and "models" not in path.parts):
            continue
        try:
            tree = ast.parse(path.read_text(encoding="utf-8"))
        except (SyntaxError, UnicodeDecodeError):
            continue
        for node in tree.body:
            if not isinstance(node, ast.ClassDef):
                continue
            fields = {"id", "pk"}
            for item in node.body:
                if isinstance(item, ast.Assign) and len(item.targets) == 1 and isinstance(item.targets[0], ast.Name):
                    call = item.value
                    if isinstance(call, ast.Call) and isinstance(call.func, ast.Attribute) and isinstance(call.func.value, ast.Name) and call.func.value.id == "models":
                        name = item.targets[0].id
                        fields.add(name)
                        if call.func.attr in ("ForeignKey", "OneToOneField"):
                            fields.add(f"{name}_id")
                elif isinstance(item, ast.FunctionDef) and any(isinstance(d, ast.Name) and d.id in ("property", "cached_property") for d in item.decorator_list):
                    fields.add(item.name)
            bases = [b.id for b in node.bases if isinstance(b, ast.Name)]
            result[node.name] = fields
            result.setdefault("__bases__:" + node.name, set(bases))
    return result


def model_fields(name: str, models: dict[str, set[str]], seen: frozenset[str] = frozenset()) -> set[str]:
    own = set(models.get(name, set()))
    for base in models.get("__bases__:" + name, set()):
        if base not in seen and base in models:
            own |= model_fields(base, models, seen | {name})
    return own


LIST_ACTION = re.compile(r"action[^\n:]*[\"']list[\"'][^\n:]*:\s*(?:#[^\n]*)?\n\s*return\s+(\w+)")
SERIALIZER_CLASS = re.compile(r"^\s+serializer_class\s*=\s*(\w+)", re.M)


def list_serializers() -> set[str]:
    """Serializers que un viewset usa en la acción `list` (o su `serializer_class` por defecto)."""
    names: set[str] = set()
    for path in sorted(BACK.rglob("*.py")):
        if any(part in path.parts for part in ("venv", "migrations", "tests", "node_modules")) or "view" not in path.name:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        names |= set(LIST_ACTION.findall(text))
        for block in re.findall(r"def get_serializer_class\(self\):(.*?)(?=\n    def |\nclass |\Z)", text, re.S):
            returns = re.findall(r"return\s+(\w+)\s*$", block, re.M)
            if returns:
                names.add(returns[-1])  # el valor por defecto sirve también la lista
        names |= set(SERIALIZER_CLASS.findall(text))
    return {n for n in names if n.endswith("Serializer")}


def effective_fields(name: str, ser: dict[str, dict], models: dict[str, set[str]] | None = None, seen: frozenset[str] = frozenset()) -> tuple[set[str], bool]:
    """(campos, completo). `completo` es False si no se pudo resolver (herencia o modelo desconocido)."""
    info = ser.get(name)
    if info is None or name in seen:
        return set(), False
    fields, complete = info["fields"], True
    if fields == "__all__":
        mf = model_fields(info["model"], models) if models and info["model"] else set()
        return mf | set(info["declared"]), bool(mf)
    if fields is None:
        collected: set[str] = set()
        complete = False
        for base in info["bases"]:
            sub, ok = effective_fields(base, ser, models, seen | {name})
            collected |= sub
            complete = ok or complete
        return collected | set(info["declared"]), complete
    return set(fields) | set(info["declared"]), complete


ALIASES = {"Terminal": "POSTerminal", "Category": "ProductCategory", "Attribute": "ProductAttribute", "BOM": "BillOfMaterials", "AppUser": "User", "PurchaseOrderAPI": "PurchaseOrder", "Group": "Group"}


def match_serializer(tname: str, ser: dict[str, dict], lists: set[str]) -> list[str]:
    """Candidatos, el mejor primero: los que un viewset usa en `list`, luego por nombre."""
    base = ALIASES.get(tname, tname)
    by_name = [f"{base}ListSerializer", f"{base}SummarySerializer", f"{base}RowSerializer", f"{base}SimpleSerializer", f"{base}Serializer"]
    found = [n for n in by_name if n in ser]
    for n, i in ser.items():
        if i["model"] == base and n not in found and not re.search(r"Write|Create|Update|Input|Payload", n):
            found.append(n)
    # Prefiere el que alguna vista usa para listar; el orden por nombre desempata.
    found.sort(key=lambda n: (n not in lists, ("ListSerializer" not in n and "Summary" not in n)))
    return found


# ── Informe ─────────────────────────────────────────────────────────────────


def audit() -> dict:
    index_types()
    ser = index_serializers()
    models = index_models()
    lists = list_serializers()
    rows = []
    for ent in parse_entities():
        props, tpath, note = type_props(ent["type"], ROOT / ent["file"])
        code = _code_only(ent["text"])
        used = {p for p in props if re.search(rf"(?:\.|\"|'|\?\.)\s*{re.escape(p)}\b|\"{re.escape(p)}\"", code)}
        unused = sorted(props - used)
        hidden = [f for f in ent["declared"] if ent["columns"] and f not in ent["columns"]]
        candidates = match_serializer(ent["type"], ser, lists)
        row = {
            "entity": ent["entity"],
            "type": ent["type"],
            "file": ent["file"],
            "type_file": str(tpath.relative_to(ROOT)) if tpath else None,
            "type_note": note,
            "type_props": len(props),
            "used_props": sorted(used),
            "unused_props": unused,
            "declared_not_in_table": hidden,
            "serializer": None,
            "phantom": [],
            "unexposed": [],
            "phantom_used": [],
            "serializer_complete": None,
        }
        if candidates:
            chosen = candidates[0]
            fields, complete = effective_fields(chosen, ser, models)
            row["serializer"] = chosen
            row["serializer_file"] = ser[chosen]["file"]
            row["serializer_complete"] = complete
            row["serializer_is_list"] = chosen in lists
            if fields and complete:
                row["phantom"] = sorted(p for p in props if p not in fields)
                row["unexposed"] = sorted(f for f in fields if f not in props)
                # Lo grave: la entidad LEE un campo que la lista nunca envía (columna siempre vacía).
                row["phantom_used"] = sorted(set(row["phantom"]) & used)
        rows.append(row)
    return {"entities": rows, "serializers_indexed": len(ser)}


def markdown(data: dict) -> str:
    rows = data["entities"]
    matched = [r for r in rows if r["serializer"] and r["serializer_complete"]]
    lines = ["# Auditoría de datos de las entidades de entity-view", ""]
    lines += [
        f"- Entidades (`defineEntity`): **{len(rows)}**; serializers indexados: {data['serializers_indexed']}.",
        f"- Con serializer emparejado y campos resolubles: **{len(matched)}**; sin emparejar o sin resolver: **{len(rows) - len(matched)}**.",
        f"- Con campos declarados fuera de `table.columns`: **{sum(1 for r in rows if r['declared_not_in_table'])}**.",
        f"- **Leen un campo que la lista nunca envía:** **{sum(1 for r in matched if r['phantom_used'])}**.",
        f"- Con datos fantasma en el tipo TS (no necesariamente un error): **{sum(1 for r in matched if r['phantom'])}**.",
        f"- Con datos que el serializer envía y el tipo no declara: **{sum(1 for r in matched if r['unexposed'])}**.",
        "",
        "Generado por `scripts/audit_entity_data.py`. El emparejamiento tipo→serializer es por nombre: revisar a mano los dudosos.",
        "",
        "## Campos que la entidad lee y la lista nunca envía (vacíos siempre)",
        "",
        "Es el hallazgo accionable: la vista lee un dato que el serializer de lista no incluye. Si la lectura tiene respaldo (`a ?? b`, `a || b`) la columna no queda vacía: revisar a mano cada caso.",
        "",
        "| Entidad | Serializer | Campos leídos que no llegan |",
        "|---|---|---|",
    ]
    for r in matched:
        if r["phantom_used"]:
            lines.append(f"| `{r['entity']}` | `{r['serializer']}` | {', '.join('`'+p+'`' for p in r['phantom_used'])} |")
    lines += [
        "",
        "## Datos fantasma en el tipo TS (no necesariamente un error)",
        "",
        "Un tipo compartido entre lista y detalle suele traer campos que solo el detalle envía. Se listan para limpiar el tipo o dividirlo.",
        "",
        "",
        "| Entidad | Tipo | Serializer | Propiedades |",
        "|---|---|---|---|",
    ]
    for r in matched:
        if r["phantom"]:
            lines.append(f"| `{r['entity']}` | `{r['type']}` | `{r['serializer']}` | {', '.join('`'+p+'`' for p in r['phantom'])} |")
    lines += ["", "## Datos que el serializer envía y el tipo TS no declara", "", "| Entidad | Serializer | Campos |", "|---|---|---|"]
    for r in matched:
        if r["unexposed"]:
            lines.append(f"| `{r['entity']}` | `{r['serializer']}` | {', '.join('`'+p+'`' for p in r['unexposed'])} |")
    lines += ["", "## Propiedades del tipo que la entidad no usa en ninguna vista", "", "| Entidad | Sin usar |", "|---|---|"]
    for r in sorted(rows, key=lambda r: -len(r["unused_props"])):
        if r["unused_props"] and r["type_props"]:
            lines.append(f"| `{r['entity']}` ({len(r['unused_props'])} de {r['type_props']}) | {', '.join('`'+p+'`' for p in r['unused_props'][:14])}{' …' if len(r['unused_props']) > 14 else ''} |")
    lines += ["", "## Campos declarados que no entran en la tabla", "", "| Entidad | Ocultos |", "|---|---|"]
    for r in rows:
        if r["declared_not_in_table"]:
            lines.append(f"| `{r['entity']}` | {', '.join('`'+p+'`' for p in r['declared_not_in_table'])} |")
    derived_re = re.compile(r"(Row|Item|Entry|Node|Line|Summary|Attempt|Culprit)$|Analysis|Report")
    unmatched = [r for r in rows if r not in matched]
    derived = [r for r in unmatched if derived_re.search(r["type"]) or not r["type_props"]]
    manual = [r for r in unmatched if r not in derived]
    lines += ["", f"## Vistas derivadas sin serializer de modelo ({len(derived)})", "", "Filas de analítica, reportes o tipos locales: vienen de endpoints que arman diccionarios, así que no se pueden auditar contra un serializer. Se revisan contra su vista o función de servicio.", ""]
    lines += [", ".join(f"`{r['entity']}`" for r in derived)]
    lines += ["", f"## A revisar a mano ({len(manual)})", "", "Tipos de modelo sin serializer emparejado por nombre.", "", "| Entidad | Tipo | Motivo |", "|---|---|---|"]
    for r in manual:
        reason = "sin serializer con ese nombre" if not r["serializer"] else f"`{r['serializer']}` con herencia no resuelta"
        lines.append(f"| `{r['entity']}` | `{r['type']}` | {reason} |")
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--json")
    parser.add_argument("--md")
    args = parser.parse_args()
    data = audit()
    if args.json:
        Path(args.json).write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
    md = markdown(data)
    if args.md:
        Path(args.md).write_text(md, encoding="utf-8")
    else:
        print(md)


if __name__ == "__main__":
    main()
