"""Formato de valores en documentos impresos, con los mismos criterios que la UI (es-CL).

Moneda: CLP sin decimales con punto de miles (`$491.470`). Cantidades: punto de miles y coma
decimal, sin ceros sobrantes (`1.000`, `2,5`). Fechas: `dd/mm/aaaa`, como `formatPlainDate`.
"""

from __future__ import annotations

from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal

from django.utils import timezone

from .blocks import Cell, CellValue, Value, ValueKind


def _group_thousands(digits: str) -> str:
    return f"{int(digits):,}".replace(",", ".")


def format_money(value: Value) -> str:
    amount = Decimal(str(value or 0)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    sign = "−" if amount < 0 else ""
    return f"{sign}${_group_thousands(str(abs(amount)))}"


def format_quantity(value: Value) -> str:
    amount = Decimal(str(value or 0))
    sign = "-" if amount < 0 else ""
    integer, _, fraction = f"{abs(amount):f}".partition(".")
    fraction = fraction.rstrip("0")
    text = _group_thousands(integer)
    return f"{sign}{text},{fraction}" if fraction else f"{sign}{text}"


def format_date(value: Value) -> str:
    if isinstance(value, datetime):
        return timezone.localtime(value).strftime("%d/%m/%Y %H:%M") if timezone.is_aware(value) else value.strftime("%d/%m/%Y %H:%M")
    if isinstance(value, date):
        return value.strftime("%d/%m/%Y")
    return str(value or "")


def format_value(value: Value, kind: ValueKind = "text") -> str:
    if value is None or value == "":
        return "—" if kind != "text" else ""
    if kind == "money":
        return format_money(value)
    if kind == "quantity":
        return format_quantity(value)
    if kind in ("date", "datetime"):
        return format_date(value)
    return str(value)


def format_cell(cell: CellValue, kind: ValueKind) -> tuple[str, str]:
    """(texto, detalle) de una celda de tabla."""
    if isinstance(cell, Cell):
        return format_value(cell.value, kind), cell.detail
    return format_value(cell, kind), ""
