"""Bloques de un documento imprimible (ADR-0169 §2).

Un documento se describe como una cabecera y una lista ordenada de bloques del catálogo. Los
builders de cada app (`{app}/printables.py`) solo producen estos datos de dominio; el formato de
moneda, fechas y cantidades lo aplica el renderer según el `kind` de cada columna o valor.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from decimal import Decimal
from typing import Literal

Value = str | int | Decimal | date | datetime | None
ValueKind = Literal["text", "money", "quantity", "percent", "date", "datetime"]
Align = Literal["left", "right", "center"]


@dataclass(frozen=True)
class Party:
    title: str
    name: str
    lines: tuple[str, ...] = ()


@dataclass(frozen=True)
class PartiesBlock:
    parties: tuple[Party, ...]
    kind: Literal["parties"] = field(default="parties", init=False)


@dataclass(frozen=True)
class ContextField:
    label: str
    value: Value
    value_kind: ValueKind = "text"


@dataclass(frozen=True)
class ContextBlock:
    fields: tuple[ContextField, ...]
    kind: Literal["context"] = field(default="context", init=False)


@dataclass(frozen=True)
class Column:
    header: str
    value_kind: ValueKind = "text"

    @property
    def align(self) -> Align:
        return "right" if self.value_kind in ("money", "quantity", "percent") else "left"


@dataclass(frozen=True)
class Cell:
    """Celda con texto principal y una línea secundaria opcional (p. ej. el detalle del producto)."""

    value: Value
    detail: str = ""


CellValue = Value | Cell


@dataclass(frozen=True)
class TableSection:
    title: str
    rows: tuple[tuple[CellValue, ...], ...]
    subtotal: tuple[CellValue, ...] | None = None


@dataclass(frozen=True)
class TableBlock:
    columns: tuple[Column, ...]
    rows: tuple[tuple[CellValue, ...], ...] = ()
    sections: tuple[TableSection, ...] = ()
    title: str = ""
    kind: Literal["table"] = field(default="table", init=False)


@dataclass(frozen=True)
class TotalRow:
    label: str
    amount: Decimal
    grand: bool = False


@dataclass(frozen=True)
class TotalsBlock:
    rows: tuple[TotalRow, ...]
    kind: Literal["totals"] = field(default="totals", init=False)


@dataclass(frozen=True)
class NotesBlock:
    text: str
    title: str = "Notas"
    kind: Literal["notes"] = field(default="notes", init=False)


@dataclass(frozen=True)
class TermsBlock:
    """Texto fijo del tipo de documento (ADR-0169 §6): texto plano configurado en Empresa → Documentos."""

    text: str
    title: str
    kind: Literal["terms"] = field(default="terms", init=False)


@dataclass(frozen=True)
class Spec:
    label: str
    text: str


@dataclass(frozen=True)
class SpecificationsBlock:
    """Especificaciones de la OT (ADR-0169 §2): el único bloque propio de un documento."""

    specs: tuple[Spec, ...]
    title: str = "Especificaciones"
    kind: Literal["specifications"] = field(default="specifications", init=False)


@dataclass(frozen=True)
class AmountBlock:
    """Importe en grande y en palabras (comprobantes de monto)."""

    amount: Decimal
    label: str = "Monto"
    kind: Literal["amount"] = field(default="amount", init=False)


@dataclass(frozen=True)
class Indicator:
    label: str
    value: Value
    value_kind: ValueKind = "money"


@dataclass(frozen=True)
class IndicatorsBlock:
    """Hasta 4 cifras destacadas (informes y liquidación)."""

    items: tuple[Indicator, ...]
    kind: Literal["indicators"] = field(default="indicators", init=False)

    def __post_init__(self) -> None:
        if len(self.items) > 4:
            raise ValueError("Un bloque de indicadores tiene como máximo 4 cifras.")


@dataclass(frozen=True)
class SignaturesBlock:
    roles: tuple[str, ...]
    kind: Literal["signatures"] = field(default="signatures", init=False)


Block = (
    PartiesBlock
    | ContextBlock
    | IndicatorsBlock
    | AmountBlock
    | TableBlock
    | TotalsBlock
    | NotesBlock
    | TermsBlock
    | SpecificationsBlock
    | SignaturesBlock
)


@dataclass(frozen=True)
class PrintDocument:
    """Cabecera del marco + bloques del cuerpo. `scan_code` va al pie (ADR-0166/0167)."""

    doc_type: str
    number: str
    date: date | datetime
    status: str
    blocks: tuple[Block, ...]
    filename: str
    scan_code: str | None = None
    watermark: str | None = None
    footer_note: str = ""
