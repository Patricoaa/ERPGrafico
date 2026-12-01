"""Documentos imprimibles de inventario (ADR-0169 §3): arquetipo comercial con líneas."""

from __future__ import annotations

from django.db.models import Prefetch, QuerySet

from core.documents.output import (
    Cell,
    Column,
    ContextBlock,
    ContextField,
    PartiesBlock,
    PrintableRegistry,
    PrintDocument,
    SignaturesBlock,
    TableBlock,
    blocks,
    contact_party,
    notes_block,
    product_label,
    watermark,
)

from .models import InventoryDocument, InventoryDocumentDetail, StockMove

MOVE_COLUMNS = (
    Column("Producto"),
    Column("Cantidad", "quantity"),
    Column("Desde"),
    Column("Hacia"),
    Column("Costo unit.", "money"),
)

DIRECTIONS = {"IN": "Entrada", "OUT": "Salida", "TRANSFER": "Transferencia", "ADJUSTMENT": "Ajuste"}


def _uom_name(product, uom=None) -> str:
    unit = uom or (product.uom if product is not None else None)
    return unit.name if unit else ""


# ── Documento de inventario ──────────────────────────────────────────────────

def printable_inventory_documents() -> QuerySet[InventoryDocument]:
    details = InventoryDocumentDetail.objects.select_related(
        "product__uom", "source_location", "destination_location"
    ).order_by("id")
    return InventoryDocument.objects.select_related("partner", "created_by", "confirmed_by").prefetch_related(
        Prefetch("details", queryset=details)
    )


def build_inventory_document(doc: InventoryDocument) -> PrintDocument:
    rows = tuple(
        (
            Cell(*product_label(detail.product)),
            Cell(abs(detail.quantity), _uom_name(detail.product)),
            detail.source_location.name,
            detail.destination_location.name,
            detail.unit_cost,
        )
        for detail in doc.details.all()
    )
    confirmed_by = doc.confirmed_by.get_full_name() if doc.confirmed_by else ""
    return PrintDocument(
        doc_type=f"Documento de inventario · {doc.get_document_type_display()}",
        number=doc.display_id,
        date=doc.date,
        status=doc.get_status_display(),
        watermark=watermark(doc.status),
        filename=f"{doc.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Contraparte", doc.partner),)) if doc.partner_id else None,
            ContextBlock(
                fields=(
                    ContextField("Tipo", doc.get_document_type_display()),
                    ContextField("Referencia", doc.reference or "—"),
                    ContextField("Confirmado por", confirmed_by or "—"),
                )
            ),
            TableBlock(title="Productos", columns=MOVE_COLUMNS, rows=rows),
            notes_block(doc.notes),
            SignaturesBlock(roles=("Entregado por", "Recibido por")),
        ),
    )


# ── Movimiento de stock ──────────────────────────────────────────────────────

def printable_stock_moves() -> QuerySet[StockMove]:
    return StockMove.objects.select_related("product__uom", "uom", "source_location", "destination_location")


def build_stock_move(move: StockMove) -> PrintDocument:
    direction = DIRECTIONS.get(move.direction, "Movimiento")
    quantity = abs(move.quantity)
    return PrintDocument(
        doc_type=f"Movimiento de stock · {direction}",
        number=move.display_id,
        date=move.date,
        status="",
        filename=f"{move.display_id}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Tipo", direction),
                    ContextField("Desde", move.source_location.name),
                    ContextField("Hacia", move.destination_location.name),
                )
            ),
            TableBlock(
                title="Producto",
                columns=(Column("Producto"), Column("Cantidad", "quantity"), Column("Costo unit.", "money"), Column("Costo total", "money")),
                rows=(
                    (
                        Cell(*product_label(move.product)),
                        Cell(quantity, _uom_name(move.product, move.uom)),
                        move.unit_cost,
                        (move.unit_cost or 0) * quantity,
                    ),
                ),
            ),
            notes_block(move.description, title="Descripción"),
        ),
    )


PrintableRegistry.register(
    "inventory.inventorydocument", queryset=printable_inventory_documents, build=build_inventory_document
)
PrintableRegistry.register("inventory.stockmove", queryset=printable_stock_moves, build=build_stock_move)
