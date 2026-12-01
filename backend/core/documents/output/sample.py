"""OV de ejemplo para la vista previa de la configuración de documentos (ADR-0169 §5).

Datos fijos y ficticios: la vista previa muestra cómo se ve una plantilla sin depender de que
existan documentos reales ni exponer los de un cliente.
"""

from __future__ import annotations

from decimal import Decimal

from django.utils import timezone

from .blocks import (
    Cell,
    Column,
    ContextBlock,
    ContextField,
    PartiesBlock,
    Party,
    PrintDocument,
    TableBlock,
    TotalRow,
    TotalsBlock,
)
from .common import blocks, terms_block

_LINES = (
    ("Tarjetas de presentación 9 × 5,5 cm", "TAR-300", "1000", "Unidad", "31933"),
    ("Folletos A5 4/0 couché 130 g", "FOL-A5", "5000", "Unidad", "176471"),
    ("Talonarios de factura 50 × 3", "TAL-50", "20", "Unidad", "109244"),
    ("Diseño y diagramación", "", "1", "Servicio", "29412"),
)


def sample_document(terms: str = "") -> PrintDocument:
    rows = []
    for description, code, quantity, uom, net in _LINES:
        qty, total = Decimal(quantity), Decimal(net)
        rows.append((Cell(description, code), Cell(qty, uom), total / qty, total))
    net_total = sum((Decimal(line[4]) for line in _LINES), Decimal(0))
    tax = (net_total * Decimal("0.19")).quantize(Decimal(1))
    today = timezone.localdate()
    return PrintDocument(
        doc_type="Orden de venta",
        number="OV-000000",
        date=today,
        status="Ejemplo",
        filename="vista-previa.pdf",
        scan_code="ERPOV0",
        blocks=blocks(
            PartiesBlock(
                parties=(
                    Party(
                        title="Cliente",
                        name="Cliente de ejemplo SpA",
                        lines=("RUT 11.111.111-1", "Av. Ejemplo 123, Santiago", "+56 9 0000 0000 · contacto@ejemplo.cl"),
                    ),
                )
            ),
            ContextBlock(
                fields=(
                    ContextField("Canal", "Sistema"),
                    ContextField("Vendedor", "Vendedor de ejemplo"),
                    ContextField("Condición de pago", "Crédito 30 días"),
                    ContextField("Entrega", today, "date"),
                )
            ),
            TableBlock(
                title="Productos",
                columns=(
                    Column("Descripción"),
                    Column("Cantidad", "quantity"),
                    Column("Precio unit. neto", "money"),
                    Column("Subtotal neto", "money"),
                ),
                rows=tuple(rows),
            ),
            TotalsBlock(
                rows=(
                    TotalRow("Neto", net_total),
                    TotalRow("IVA", tax),
                    TotalRow("Total", net_total + tax, grand=True),
                )
            ),
            terms_block(terms, "Condiciones comerciales"),
        ),
    )
