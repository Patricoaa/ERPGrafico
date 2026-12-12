"""
Congela los caminos que dejan un asiento contable publicado.

El único camino previsto es `JournalEntryService.post_entry`, que valida el asiento. Los que ya
publicaban por fuera están en `data/posting_paths.txt`, que solo puede disminuir.

Es un análisis estático: no ve un estado guardado en una variable, `bulk_update`, SQL directo ni un
diccionario armado en otra función. La comprobación de los asientos resultantes cubre esa parte.
"""

import ast
import re
import textwrap
from pathlib import Path

import pytest
from django.conf import settings

pytestmark = pytest.mark.ci_gate

ENTRY_NAME_RE = re.compile(r"entry|asiento|journal|^je(_|$)", re.IGNORECASE)
# Llamadas que leen con `status=`: no publican nada.
READ_CALLS = {"filter", "exclude", "get", "Q"}


def _dotted(node: ast.AST) -> str:
    """`JournalEntry.objects.filter(x).update` -> 'JournalEntry.objects.filter.update'."""
    if isinstance(node, ast.Call):
        return _dotted(node.func)
    if isinstance(node, ast.Attribute):
        return f"{_dotted(node.value)}.{node.attr}"
    return node.id if isinstance(node, ast.Name) else ""


def _values(node: ast.expr):
    """Los valores posibles de una expresión; la condición de un `a if c else b` no cuenta."""
    if isinstance(node, ast.IfExp):
        yield from _values(node.body)
        yield from _values(node.orelse)
    else:
        yield node


def _is_posted_enum(node: ast.expr) -> bool:
    return any(
        re.fullmatch(r"JournalEntry\.(State|Status)\.POSTED", _dotted(v)) for v in _values(node)
    )


def _is_posted_text(node: ast.expr) -> bool:
    return any(isinstance(v, ast.Constant) and v.value == "POSTED" for v in _values(node))


def _posts(node: ast.AST) -> bool:
    """¿Este nodo deja un JournalEntry publicado?"""
    if isinstance(node, ast.Assign):
        for target in node.targets:
            if isinstance(target, ast.Attribute) and target.attr == "status":
                if _is_posted_enum(node.value):
                    return True
                owner = _dotted(target.value).rsplit(".", 1)[-1]
                return _is_posted_text(node.value) and bool(ENTRY_NAME_RE.search(owner))
    if isinstance(node, ast.Call):
        name = _dotted(node.func)
        method = name.rsplit(".", 1)[-1]
        if method == "create_entry" and node.args and isinstance(node.args[0], ast.Dict):
            data = node.args[0]
            return any(
                isinstance(k, ast.Constant) and k.value == "status" and _is_posted_text(v)
                for k, v in zip(data.keys, data.values, strict=True)
            )
        if method in READ_CALLS:
            return False
        for keyword in node.keywords:
            if keyword.arg == "status":
                if _is_posted_enum(keyword.value):
                    return True
                return _is_posted_text(keyword.value) and name.startswith("JournalEntry.")
    if isinstance(node, ast.Dict):
        return any(
            isinstance(k, ast.Constant) and k.value == "status" and _is_posted_enum(v)
            for k, v in zip(node.keys, node.values, strict=True)
        )
    return False


def posting_functions(source: str) -> set[str]:
    """Nombres calificados de las funciones que dejan un asiento publicado."""
    found: set[str] = set()

    def walk(node: ast.AST, scope: tuple[str, ...]) -> None:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
            scope = (*scope, node.name)
        if _posts(node):
            found.add(".".join(scope) or "<module>")
        for child in ast.iter_child_nodes(node):
            walk(child, scope)

    walk(ast.parse(source), ())
    return found


def found(source: str) -> set[str]:
    return posting_functions(textwrap.dedent(source))


@pytest.mark.parametrize(
    "body",
    [
        "entry.status = JournalEntry.State.POSTED",
        "anything.status = JournalEntry.Status.POSTED",
        'journal_entry.status = "POSTED"',
        'je.status = "POSTED"',
        "JournalEntry.objects.create(status=JournalEntry.Status.POSTED)",
        'JournalEntry.objects.create(description="x", status="POSTED")',
        'JournalEntry.objects.filter(pk=1).update(status="POSTED")',
        "qs.update(status=JournalEntry.Status.POSTED)",
        'create_entry({"status": JournalEntry.State.POSTED}, [])',
        'JournalEntryService.create_entry({"status": "POSTED"}, [])',
        "entry.status = JournalEntry.State.DRAFT if x else JournalEntry.State.POSTED",
    ],
)
def test_detects_a_posting(body):
    assert found(f"def f():\n    {body}\n") == {"f"}


@pytest.mark.parametrize(
    "body",
    [
        "JournalEntry.objects.filter(status=JournalEntry.Status.POSTED)",
        'JournalEntry.objects.exclude(status="POSTED")',
        "Q(status=JournalEntry.Status.POSTED)",
        "Sum('x', filter=Q(entry__status=JournalEntry.State.POSTED))",
        "if entry.status == JournalEntry.State.POSTED:\n        pass",
        "invoice.status = Invoice.Status.POSTED",
        'movement.status = "POSTED"',
        'Invoice.objects.create(status="POSTED")',
        '{"status": Invoice.Status.POSTED}',
        "entry.status = JournalEntry.State.DRAFT",
    ],
)
def test_ignores_what_is_not_a_posting(body):
    assert found(f"def f():\n    {body}\n") == set()


def test_names_methods_with_their_class():
    source = """
    class Service:
        @staticmethod
        def post(entry):
            entry.status = JournalEntry.State.POSTED
    """
    assert found(source) == {"Service.post"}


BASELINE = Path(__file__).parent / "data" / "posting_paths.txt"
SANCTIONED = "accounting/services.py::JournalEntryService.post_entry"
SKIPPED_RE = re.compile(
    r"(^|/)(venv|\.venv|tests|migrations)/|(^|/)tests?[_.][^/]*py$|(^|/)tests\.py$"
)


def current_posting_paths() -> set[str]:
    backend = Path(settings.BASE_DIR)
    paths = set()
    for file in backend.rglob("*.py"):
        relative = file.relative_to(backend).as_posix()
        if not SKIPPED_RE.search(relative):
            source = file.read_text(encoding="utf-8")
            paths |= {f"{relative}::{name}" for name in posting_functions(source)}
    return paths - {SANCTIONED}


def baseline() -> set[str]:
    lines = BASELINE.read_text(encoding="utf-8").splitlines()
    return {line.strip() for line in lines if line.strip() and not line.startswith("#")}


def test_no_new_posting_paths():
    new = sorted(current_posting_paths() - baseline())
    assert not new, (
        "Publica asientos por fuera de JournalEntryService.post_entry, que es quien los valida. "
        "Crea el asiento en borrador y llama a post_entry:\n" + "\n".join(new)
    )


def test_baseline_only_shrinks():
    gone = sorted(baseline() - current_posting_paths())
    assert not gone, f"Ya no publican por fuera: bórralas de {BASELINE.name}:\n" + "\n".join(gone)
