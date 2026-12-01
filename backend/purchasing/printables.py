"""Documentos imprimibles de compras (ADR-0169 §3): arquetipo comercial con líneas."""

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
    document_terms,
    net_tax_total,
    notes_block,
    product_label,
    terms_block,
    watermark,
)

from .models import (
    PurchaseLine,
    PurchaseOrder,
    PurchaseReceipt,
    PurchaseReceiptLine,
    PurchaseReturn,
    PurchaseReturnLine,
)

COST_COLUMNS = (
    Column("Descripción"),
    Column("Cantidad", "quantity"),
    Column("Costo unit. neto", "money"),
    Column("Subtotal neto", "money"),
)


def _order_ref(order: PurchaseOrder | None) -> ContextField:
    return ContextField("Orden de compra", order.display_id if order else "—")


def _warehouse(doc) -> ContextField:
    return ContextField("Bodega", doc.warehouse.name if doc.warehouse else "—")


# ── Orden de compra ──────────────────────────────────────────────────────────

def printable_purchase_orders() -> QuerySet[PurchaseOrder]:
    lines = PurchaseLine.objects.select_related("product", "uom").order_by("id")
    return PurchaseOrder.objects.select_related(
        "supplier", "warehouse", "payment_method_ref", "work_order"
    ).prefetch_related(Prefetch("lines", queryset=lines))


def _payment_condition(order: PurchaseOrder) -> str:
    if order.payment_method_ref_id:
        return order.payment_method_ref.name
    return order.get_payment_method_display() or "—"


def build_purchase_order(order: PurchaseOrder) -> PrintDocument:
    from core.models import DocumentSettings

    rows = tuple(
        (
            Cell(*product_label(line.product)),
            Cell(line.quantity, line.uom.name if line.uom else ""),
            line.unit_cost,
            line.subtotal,
        )
        for line in order.lines.all()
        if line.related_note_id is None
    )
    context = [
        _warehouse(order),
        ContextField("Condición de pago", _payment_condition(order)),
        ContextField("Recepción", order.receipt_date, "date") if order.receipt_date else ContextField("Recepción", "Por coordinar"),
        ContextField("Ref. proveedor", order.supplier_reference or "—"),
    ]
    if order.work_order_id:
        context[3] = ContextField("Orden de trabajo", order.work_order.display_id)
    terms = document_terms(order, current=DocumentSettings.get_solo().purchase_order_terms)
    return PrintDocument(
        doc_type="Orden de compra",
        number=order.display_id,
        date=order.date,
        status=order.get_status_display(),
        watermark=watermark(order.status),
        filename=f"{order.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Proveedor", order.supplier),)),
            ContextBlock(fields=tuple(context)),
            TableBlock(title="Productos", columns=COST_COLUMNS, rows=rows),
            net_tax_total(order),
            notes_block(order.notes),
            terms_block(terms, "Condiciones de compra"),
        ),
    )


# ── Recepción ────────────────────────────────────────────────────────────────

def printable_purchase_receipts() -> QuerySet[PurchaseReceipt]:
    lines = PurchaseReceiptLine.objects.select_related("product", "uom").order_by("id")
    return PurchaseReceipt.objects.select_related("purchase_order__supplier", "warehouse").prefetch_related(
        Prefetch("lines", queryset=lines)
    )


def build_purchase_receipt(receipt: PurchaseReceipt) -> PrintDocument:
    order = receipt.purchase_order
    rows = tuple(
        (
            Cell(*product_label(line.product)),
            Cell(line.quantity_received, line.uom.name if line.uom else ""),
            line.unit_cost,
            line.total_cost,
        )
        for line in receipt.lines.all()
    )
    return PrintDocument(
        doc_type="Recepción de compra",
        number=receipt.display_id,
        date=receipt.receipt_date,
        status=receipt.get_status_display(),
        watermark=watermark(receipt.status),
        filename=f"{receipt.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Proveedor", order.supplier if order else None),)),
            ContextBlock(
                fields=(
                    _order_ref(order),
                    ContextField("Fecha de recepción", receipt.receipt_date, "date"),
                    _warehouse(receipt),
                    ContextField("Guía del proveedor", receipt.delivery_reference or "—"),
                )
            ),
            TableBlock(title="Productos recibidos", columns=COST_COLUMNS, rows=rows),
            notes_block(receipt.notes),
            SignaturesBlock(roles=("Entregado por", "Recibido por")),
        ),
    )


# ── Devolución de compra ─────────────────────────────────────────────────────

def printable_purchase_returns() -> QuerySet[PurchaseReturn]:
    lines = PurchaseReturnLine.objects.select_related("product", "uom").order_by("id")
    return PurchaseReturn.objects.select_related(
        "purchase_order__supplier", "warehouse", "credit_note"
    ).prefetch_related(Prefetch("lines", queryset=lines))


def build_purchase_return(doc: PurchaseReturn) -> PrintDocument:
    order = doc.purchase_order
    rows = tuple(
        (
            Cell(*product_label(line.product)),
            Cell(line.quantity, line.uom.name if line.uom else ""),
            line.unit_cost,
            line.total_cost,
        )
        for line in doc.lines.all()
    )
    return PrintDocument(
        doc_type="Devolución de compra",
        number=doc.display_id,
        date=doc.date,
        status=doc.get_status_display(),
        watermark=watermark(doc.status),
        filename=f"{doc.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Proveedor", order.supplier if order else None),)),
            ContextBlock(
                fields=(
                    _order_ref(order),
                    _warehouse(doc),
                    ContextField("Nota de crédito", doc.credit_note.display_id if doc.credit_note else "—"),
                )
            ),
            TableBlock(title="Productos devueltos", columns=COST_COLUMNS, rows=rows),
            net_tax_total(doc),
            notes_block(doc.notes),
        ),
    )


PrintableRegistry.register("purchasing.purchaseorder", queryset=printable_purchase_orders, build=build_purchase_order)
PrintableRegistry.register("purchasing.purchasereceipt", queryset=printable_purchase_receipts, build=build_purchase_receipt)
PrintableRegistry.register("purchasing.purchasereturn", queryset=printable_purchase_returns, build=build_purchase_return)
