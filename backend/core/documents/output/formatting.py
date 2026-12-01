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
    if kind == "percent":
        return f"{format_quantity(value)} %"
    if kind in ("date", "datetime"):
        return format_date(value)
    return str(value)


def format_cell(cell: CellValue, kind: ValueKind) -> tuple[str, str]:
    """(texto, detalle) de una celda de tabla."""
    if isinstance(cell, Cell):
        return format_value(cell.value, kind), cell.detail
    return format_value(cell, kind), ""


# ── Monto en palabras (bloque Monto) ─────────────────────────────────────────

_UNITS = (
    "cero", "uno", "dos", "tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve", "diez",
    "once", "doce", "trece", "catorce", "quince", "dieciséis", "diecisiete", "dieciocho", "diecinueve",
    "veinte", "veintiuno", "veintidós", "veintitrés", "veinticuatro", "veinticinco", "veintiséis",
    "veintisiete", "veintiocho", "veintinueve",
)
_TENS = ("", "", "", "treinta", "cuarenta", "cincuenta", "sesenta", "setenta", "ochenta", "noventa")
_HUNDREDS = (
    "", "ciento", "doscientos", "trescientos", "cuatrocientos", "quinientos", "seiscientos",
    "setecientos", "ochocientos", "novecientos",
)


def _below_thousand(n: int) -> str:
    if n == 100:
        return "cien"
    hundreds, rest = divmod(n, 100)
    parts = [_HUNDREDS[hundreds]] if hundreds else []
    if rest < 30:
        if rest:
            parts.append(_UNITS[rest])
    else:
        tens, unit = divmod(rest, 10)
        parts.append(f"{_TENS[tens]} y {_UNITS[unit]}" if unit else _TENS[tens])
    return " ".join(parts)


def _apocope(words: str) -> str:
    """«uno» delante de un sustantivo: «veintiún mil», «un millón», «treinta y un pesos»."""
    if words.endswith("veintiuno"):
        return words[: -len("veintiuno")] + "veintiún"
    if words == "uno" or words.endswith(" uno"):
        return words[:-3] + "un"
    return words


def _integer_words(n: int) -> str:
    if n < 1000:
        return _below_thousand(n) if n else "cero"
    millions, rest = divmod(n, 1_000_000)
    thousands, units = divmod(rest, 1000)
    parts = []
    if millions:
        parts.append("un millón" if millions == 1 else f"{_apocope(_integer_words(millions))} millones")
    if thousands:
        parts.append("mil" if thousands == 1 else f"{_apocope(_below_thousand(thousands))} mil")
    if units:
        parts.append(_below_thousand(units))
    return " ".join(parts)


def amount_in_words(value: Value) -> str:
    """Monto CLP en palabras: `491470` → «Cuatrocientos noventa y un mil cuatrocientos setenta pesos»."""
    amount = abs(int(Decimal(str(value or 0)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)))
    words = _apocope(_integer_words(amount))
    if amount and amount % 1_000_000 == 0:
        words += " de"  # «un millón de pesos»
    text = f"{words} {'peso' if amount == 1 else 'pesos'}"
    return text[0].upper() + text[1:]
