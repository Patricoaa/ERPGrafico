"""Guard: las fechas de negocio deben usar ``timezone.localdate()``.

``timezone.now().date()``, ``datetime.now().date()`` y ``date.today()`` devuelven
la fecha UTC (o la del SO), que a partir de ~21:00 hora de Chile ya es "mañana".
Tampoco valen el día, el mes, el año ni el texto (``strftime``) sacados de ``timezone.now()``,
aunque pase antes por una variable: usar ``timezone.localtime()``.
Si un uso es intencionalmente UTC, marcar la línea con ``# utc-date-ok``.
"""

import ast
import re
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[2]
PATTERN = re.compile(
    r"timezone\.now\(\)\.date\(\)|datetime\.now\(\)\.date\(\)"
    r"|datetime\.datetime\.now\(\)\.date\(\)|\bdate\.today\(\)"
)
EXCLUDED_DIRS = {"tests", "migrations", "venv", ".venv", "node_modules", "__pycache__"}
ALLOW_MARKER = "# utc-date-ok"


CALENDAR_PARTS = {"date", "year", "month", "day", "strftime"}
SCOPES = (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef)


def _is_utc_now(node: ast.AST) -> bool:
    return isinstance(node, ast.Call) and ast.unparse(node.func) == "timezone.now" and not node.args


def _own_nodes(scope: ast.AST):
    """Nodos del ámbito, sin entrar en las funciones anidadas (se revisan aparte)."""
    pending = list(ast.iter_child_nodes(scope))
    while pending:
        node = pending.pop()
        yield node
        if not isinstance(node, SCOPES):
            pending.extend(ast.iter_child_nodes(node))


def _utc_calendar_lines(source: str) -> set[int]:
    """Líneas que sacan una parte del calendario de ``timezone.now()``, directo o por variable."""
    lines = set()
    for scope in ast.walk(ast.parse(source)):
        if not isinstance(scope, SCOPES):
            continue
        nodes = list(_own_nodes(scope))
        names = {
            target.id
            for node in nodes
            if isinstance(node, ast.Assign) and _is_utc_now(node.value)
            for target in node.targets
            if isinstance(target, ast.Name)
        }
        for node in nodes:
            if isinstance(node, ast.Attribute) and node.attr in CALENDAR_PARTS:
                value = node.value
                if _is_utc_now(value) or (isinstance(value, ast.Name) and value.id in names):
                    lines.add(node.lineno)
    return lines


def _is_test_file(path: Path) -> bool:
    name = path.name
    return name == "conftest.py" or name.startswith(("test_", "tests"))


def test_no_utc_today_in_app_source():
    offenders = []
    for path in BACKEND.rglob("*.py"):
        rel = path.relative_to(BACKEND)
        if EXCLUDED_DIRS & set(rel.parts[:-1]) or _is_test_file(path):
            continue
        source = path.read_text(encoding="utf-8")
        utc_lines = _utc_calendar_lines(source) if "timezone.now()" in source else set()
        for lineno, line in enumerate(source.splitlines(), 1):
            if (PATTERN.search(line) or lineno in utc_lines) and ALLOW_MARKER not in line:
                offenders.append(f"{rel}:{lineno}: {line.strip()}")
    assert not offenders, "Usa timezone.localdate() (o marca '# utc-date-ok'):\n" + "\n".join(
        offenders
    )


def test_guard_follows_the_variable():
    source = (
        "def a():\n    now = timezone.now()\n    return now.year\n"
        "def b():\n    now = timezone.localtime()\n    return now.year\n"
        "def c():\n    return timezone.now().month\n"
    )
    assert _utc_calendar_lines(source) == {3, 8}
