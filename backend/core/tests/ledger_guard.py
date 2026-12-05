"""
Revisa los asientos contables al final de cada test que usa la base, antes de que se borren los datos,
y hace fallar al que deje uno que incumpla las reglas de `accounting/integrity.py`.

Envuelve `_fixture_teardown` de Django: por ahí pasan las clases `TestCase` / `TransactionTestCase` y
también los tests de pytest, porque pytest-django usa esas clases por dentro.

- Un test que necesita datos inválidos a propósito: `@pytest.mark.invalid_ledger("motivo")`.
- Los que ya fallaban están en `data/ledger_violations.txt`, que solo puede disminuir.
- `LEDGER_GUARD=report` no hace fallar nada: anota cada violación en `LEDGER_GUARD_REPORT`
  (`test<TAB>asiento<TAB>regla<TAB>detalle`).
"""

import os
from functools import wraps
from pathlib import Path

from django.db import DatabaseError, connection, transaction
from django.test import TestCase, TransactionTestCase

BASELINE = Path(__file__).parent / "data" / "ledger_violations.txt"
MARKER = "invalid_ledger"
MAX_LISTED = 10

# El test en curso; lo fija conftest.py.
current_item = None


def read_baseline(path: Path) -> set[str]:
    if not path.is_file():
        return set()
    lines = path.read_text(encoding="utf-8").splitlines()
    return {line.strip() for line in lines if line.strip() and not line.startswith("#")}


_listed = read_baseline(Path(os.environ.get("LEDGER_GUARD_BASELINE") or BASELINE))


def _violations() -> list:
    from accounting.integrity import posted_entry_violations
    from accounting.models import JournalEntry

    try:
        with transaction.atomic():
            return posted_entry_violations()
    except DatabaseError:
        # Un test de migraciones puede terminar sin la tabla; cualquier otro fallo no se tapa.
        if JournalEntry._meta.db_table in connection.introspection.table_names():
            raise
        return []


def _check() -> str | None:
    """El mensaje con el que debe fallar el test en curso, o None."""
    item = current_item
    # Una transacción ya rota no admite consultas: no tapar el error original del test.
    if item is None or item.get_closest_marker(MARKER) or connection.needs_rollback:
        return None
    violations = _violations()
    if os.environ.get("LEDGER_GUARD") == "report":
        for v in violations:
            _write(f"{item.nodeid}\t{v.entry_id}\t{v.rule}\t{v.detail}")
        return None
    if item.nodeid in _listed:
        if violations:
            return None
        return (
            f"{item.nodeid} ya no deja asientos inválidos: bórralo de {BASELINE.name} "
            "(si además falló, ignora esto)."
        )
    if not violations:
        return None
    listed = "\n".join(f"  asiento {v.entry_id}: {v.rule} {v.detail}" for v in violations[:MAX_LISTED])
    return (
        f"El test deja asientos contables inválidos (reglas en accounting/integrity.py):\n{listed}\n"
        f'Si es a propósito: @pytest.mark.{MARKER}("motivo").'
    )


def _write(line: str) -> None:
    with open(os.environ["LEDGER_GUARD_REPORT"], "a", encoding="utf-8") as report:
        report.write(line + "\n")


def install() -> None:
    for test_class in (TestCase, TransactionTestCase):
        original = test_class.__dict__["_fixture_teardown"]
        if getattr(original, "_ledger_guard", False):
            continue

        @wraps(original)
        def guarded(self, *args, _original=original, **kwargs):
            failure = None
            try:
                if self.databases == "__all__" or "default" in self.databases:
                    failure = _check()
            finally:
                # Primero se limpia la base, para que el fallo no contamine los tests siguientes.
                _original(self, *args, **kwargs)
            if failure:
                raise AssertionError(failure)

        guarded._ledger_guard = True
        test_class._fixture_teardown = guarded
