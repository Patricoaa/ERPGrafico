"""Una llamada a un método que no existe solo falla cuando alguien la usa.

El refactor del 25 de junio de 2026 dejó seis así, entre ellas cambiar la contraseña. Este test
importa cada módulo y comprueba dos cosas: que lo importado exista (también dentro de una
función) y que `Clase.atributo` y `cls.metodo()` existan en las clases del proyecto.
"""

import ast
import importlib
import inspect
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
SKIPPED = {"venv", ".venv", "tests", "migrations", "scripts", "rust_ext", "node_modules"}
KNOWN = {
    # Corregir solo la referencia movería stock sin asiento ni registro del socio.
    "inventory/serializers.py: InventoryService.create_document": "#985",
}
OWN_APPS = {path.parent.name for path in BACKEND.glob("*/__init__.py")}


def _modules():
    for path in sorted(BACKEND.glob("*/**/*.py")):
        relative = path.relative_to(BACKEND)
        if relative.parts[0] in OWN_APPS and not SKIPPED & set(relative.parts):
            if path.name != "conftest.py" and not path.name.startswith("test"):
                dotted = ".".join(relative.with_suffix("").parts).removesuffix(".__init__")
                yield relative, dotted


def _imported(node, dotted, is_package):
    """Nombre local -> objeto; None si no existe."""
    if node.level:
        parts = dotted.split(".")
        base = parts[: len(parts) - node.level + (1 if is_package else 0)]
        source_name = ".".join([*base, *filter(None, [node.module])])
    else:
        source_name = node.module
    try:
        source = importlib.import_module(source_name)
    except ImportError:
        return {f"{source_name}": None} if source_name.split(".")[0] in OWN_APPS else {}
    found = {}
    for alias in node.names:
        if alias.name == "*":
            continue
        value = getattr(source, alias.name, None)
        if not hasattr(source, alias.name):
            try:
                value = importlib.import_module(f"{source_name}.{alias.name}")
            except ImportError:
                found[f"{source_name}.{alias.name}"] = None
                continue
        found[alias.asname or alias.name] = value if value is not None else object()
    return found


def _is_own_class(value):
    return inspect.isclass(value) and value.__module__.split(".")[0] in OWN_APPS


def _missing_in(tree, module, dotted, is_package):
    top = {name: value for name, value in vars(module).items() if inspect.isclass(value)}
    for scope in ast.walk(tree):
        if not isinstance(scope, ast.FunctionDef | ast.AsyncFunctionDef):
            continue
        names, assigned = dict(top), set()
        for node in ast.walk(scope):
            if isinstance(node, ast.ImportFrom):
                for name, value in _imported(node, dotted, is_package).items():
                    if value is None:
                        yield f"import {name}"
                    names[name] = value
            elif isinstance(node, ast.Name) and isinstance(node.ctx, ast.Store):
                assigned.add(node.id)
        for node in ast.walk(scope):
            if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name):
                owner = names.get(node.value.id)
                if node.value.id in assigned or not _is_own_class(owner):
                    continue
                if isinstance(node.ctx, ast.Load) and not hasattr(owner, node.attr):
                    yield f"{node.value.id}.{node.attr}"
    for class_node in (n for n in tree.body if isinstance(n, ast.ClassDef)):
        owner = getattr(module, class_node.name, None)
        for node in ast.walk(class_node):
            if (
                isinstance(node, ast.Call)
                and isinstance(node.func, ast.Attribute)
                and isinstance(node.func.value, ast.Name)
                and node.func.value.id == "cls"
                and inspect.isclass(owner)
                and not hasattr(owner, node.func.attr)
            ):
                yield f"{class_node.name}.{node.func.attr}"


def _all_missing():
    missing = set()
    for relative, dotted in _modules():
        tree = ast.parse((BACKEND / relative).read_text())
        module = importlib.import_module(dotted)
        found = _missing_in(tree, module, dotted, relative.name == "__init__.py")
        missing |= {f"{relative}: {name}" for name in found}
    return missing


def test_every_reference_to_project_code_exists():
    missing = _all_missing()
    assert missing - set(KNOWN) == set(), "Referencias a código que no existe"
    assert set(KNOWN) <= missing, "Ya está corregido: quítalo de KNOWN"
