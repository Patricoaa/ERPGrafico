"""
Reglas de un asiento contable que afecta saldos, escritas una sola vez. SOLO LECTURA.

La usan `manage.py audit_document_integrity` y los tests. No sustituye a la validación de
`JournalEntryService.post_entry`: la comprueba sobre lo que terminó en la base, por cualquier camino.

    R1 cuadre   suma del debe = suma del haber
    R2 líneas   al menos dos apuntes
    R3 signo    ningún apunte con debe o haber negativo
    R4 lado     ningún apunte con debe y haber a la vez

R3 y R4 los garantiza además la base (`JournalItem.Meta.constraints`); aquí sirven para revisar una
base antes de migrarla.
"""

from decimal import Decimal
from typing import NamedTuple

from django.db.models import Count, DecimalField, Q, QuerySet, Sum, Value
from django.db.models.functions import Coalesce

from .models import JournalEntry, JournalItem


class Violation(NamedTuple):
    entry_id: int
    rule: str
    detail: str


def _total(field: str) -> Coalesce:
    return Coalesce(Sum(field), Value(Decimal("0")), output_field=DecimalField())


def posted_entry_violations(entries: QuerySet | None = None) -> list[Violation]:
    """Violaciones de los asientos que afectan saldos, ordenadas por asiento y regla."""
    entries = JournalEntry.objects.all() if entries is None else entries
    entries = entries.filter(status__in=JournalEntry.balance_affecting_statuses())
    violations = []

    totals = entries.order_by().values("id").annotate(
        lines=Count("items"), total_debit=_total("items__debit"), total_credit=_total("items__credit")
    )
    for row in totals:
        if row["total_debit"] != row["total_credit"]:
            detail = f"debe {row['total_debit']:.0f}, haber {row['total_credit']:.0f}"
            violations.append(Violation(row["id"], "R1", detail))
        if row["lines"] < 2:
            violations.append(Violation(row["id"], "R2", f"{row['lines']} apunte(s)"))

    bad_lines = (
        JournalItem.objects.filter(entry__in=entries)
        .filter(Q(debit__lt=0) | Q(credit__lt=0) | (~Q(debit=0) & ~Q(credit=0)))
        .values_list("entry_id", "id", "debit", "credit")
    )
    for entry_id, item_id, debit, credit in bad_lines:
        detail = f"apunte {item_id}: debe {debit:.0f}, haber {credit:.0f}"
        if debit < 0 or credit < 0:
            violations.append(Violation(entry_id, "R3", detail))
        if debit and credit:
            violations.append(Violation(entry_id, "R4", detail))

    return sorted(violations)
