"""
Coherencia de los saldos de una cartola bancaria importada. SOLO LECTURA.

La usa `manage.py audit_document_integrity`, como **aviso** y no como umbral: la importación ya
acepta una cartola inconsistente con una advertencia (`ReconciliationService`) y descarta líneas
repetidas, de modo que lo guardado puede no sumar a propósito.

    T2  cierre   saldo de apertura + abonos - cargos = saldo de cierre, con tolerancia de 0,01

No se revisa la cadena de saldos línea a línea: los bancos no garantizan ese orden y la importación
no lo valida.
"""

from decimal import Decimal
from typing import NamedTuple

from django.db.models import DecimalField, Sum, Value
from django.db.models.functions import Coalesce

from .models import BankStatement

TOLERANCE = Decimal("0.01")
ZERO = Decimal("0")


class Notice(NamedTuple):
    statement_id: int
    rule: str
    detail: str


def statement_notices() -> list[Notice]:
    """Cartolas cuyo saldo de cierre no coincide con apertura y líneas guardadas."""
    total = lambda field: Coalesce(Sum(field), Value(ZERO), output_field=DecimalField())  # noqa: E731
    statements = BankStatement.objects.order_by("id").annotate(credits=total("lines__credit"), debits=total("lines__debit"))
    notices = []
    for s in statements:
        expected = s.opening_balance + s.credits - s.debits
        if abs(expected - s.closing_balance) > TOLERANCE:
            notices.append(Notice(
                s.id, "T2",
                f"apertura {s.opening_balance:.2f} + abonos {s.credits:.2f} - cargos {s.debits:.2f} = {expected:.2f}, "
                f"cierre {s.closing_balance:.2f}",
            ))
    return notices
