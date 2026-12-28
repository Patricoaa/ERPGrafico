"""Piezas que repiten los builders de documentos (ADR-0169 §3).

Leen solo atributos ya precargados por el queryset de cada imprimible: no consultan (ADR-0118).
"""

from __future__ import annotations

from collections.abc import Iterable
from decimal import Decimal

from .blocks import Block, Cell, NotesBlock, Party, TermsBlock, TotalRow, TotalsBlock
from .formatting import format_money, format_quantity

DRAFT_WATERMARK = "BORRADOR"
CANCELLED_WATERMARK = "ANULADO"


def watermark(
    status: str, *, draft: str | None = "DRAFT", cancelled: str | None = "CANCELLED"
) -> str | None:
    if draft and status == draft:
        return DRAFT_WATERMARK
    if cancelled and status == cancelled:
        return CANCELLED_WATERMARK
    return None


def contact_party(title: str, contact) -> Party:
    """Contraparte desde un `Contact`: nombre, RUT, dirección y medios de contacto."""
    if contact is None:
        return Party(title=title, name="—")
    return Party(
        title=title,
        name=contact.name,
        lines=(
            f"RUT {contact.tax_id}" if contact.tax_id else "",
            contact.address or "",
            " · ".join(part for part in (contact.phone, contact.email) if part),
        ),
    )


def notes_block(text: str | None, title: str = "Notas") -> NotesBlock | None:
    return NotesBlock(text=text.strip(), title=title) if text and text.strip() else None


def terms_block(text: str | None, title: str) -> TermsBlock | None:
    return TermsBlock(text=text.strip(), title=title) if text and text.strip() else None


def document_terms(document, *, current: str, draft_status: str = "DRAFT") -> str:
    """Texto fijo de OV/OC (ADR-0169 §6): el borrador imprime el vigente; confirmado o anulado, su copia."""
    return current if document.status == draft_status else document.terms_snapshot


def net_tax_total(document, *, discount: Decimal | None = None) -> TotalsBlock:
    rows = []
    if discount:
        rows.append(TotalRow("Descuento global (IVA incl.)", -discount))
    rows += [
        TotalRow("Neto", document.total_net),
        TotalRow("IVA", document.total_tax),
        TotalRow("Total", document.total, grand=True),
    ]
    return TotalsBlock(rows=tuple(rows))


def product_label(product, description: str = "") -> tuple[str, str]:
    """(descripción, código interno) de una línea."""
    name = description or (product.name if product else "")
    code = product.internal_code if product is not None and product.internal_code else ""
    return name, code


def sale_product_cell(line, *, percentage: Decimal | None = None) -> Cell:
    """Producto de una línea de venta, con su código y, si lo tiene, su descuento (ADR-0261)."""
    name, code = product_label(line.product, line.description)
    if not line.discount_amount:
        return Cell(name, code)
    rate = f" {format_quantity(percentage)} %" if percentage else ""
    discount = f"Dto.{rate}: {format_money(-line.discount_amount)} (IVA incl.)"
    return Cell(name, " · ".join(filter(None, (code, discount))))


def blocks(*items: Block | None | Iterable[Block]) -> tuple[Block, ...]:
    """Tupla de bloques sin los opcionales vacíos (`None`)."""
    return tuple(item for item in items if item is not None)
