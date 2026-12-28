"""Documentos imprimibles de ventas (ADR-0169 §3): arquetipo comercial con líneas."""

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
    sale_product_cell,
    terms_block,
    watermark,
)
from core.prefix_registry import EntityPrefix
from core.scan_codes import document_scan_code
from core.strategies.totals import allocate_line_nets

from .models import SaleDelivery, SaleDeliveryLine, SaleLine, SaleOrder, SaleReturn, SaleReturnLine

PRICED_COLUMNS = (
    Column("Descripción"),
    Column("Cantidad", "quantity"),
    Column("Precio unit. neto", "money"),
    Column("Subtotal neto", "money"),
)


def _sale_order_ref(order: SaleOrder | None) -> ContextField:
    return ContextField("Orden de venta", order.display_id if order else "—")


# ── Orden de venta ───────────────────────────────────────────────────────────


def printable_sale_orders() -> QuerySet[SaleOrder]:
    """Todo lo que lee `build_sale_order`, precargado: consultas fijas sin importar las líneas (ADR-0118)."""
    lines = SaleLine.objects.select_related("product", "uom").order_by("id")
    return SaleOrder.objects.select_related(
        "customer", "salesperson", "payment_method_ref"
    ).prefetch_related(Prefetch("lines", queryset=lines))


def _payment_condition(order: SaleOrder) -> str:
    if order.payment_method_ref_id:
        return order.payment_method_ref.name
    if order.payment_method == SaleOrder.PaymentMethod.CREDIT and order.customer.credit_days:
        return f"Crédito {order.customer.credit_days} días"
    return order.get_payment_method_display()


def _delivery(order: SaleOrder) -> ContextField:
    if order.delivery_date:
        return ContextField("Entrega", order.delivery_date, "date")
    return ContextField("Entrega", "Inmediata" if order.immediate_dispatch else "Por coordinar")


def build_sale_order(order: SaleOrder) -> PrintDocument:
    from core.models import DocumentSettings

    all_lines = list(order.lines.all())
    nets = allocate_line_nets(
        order, all_lines
    )  # líneas brutas → neto por línea, suma exacta = total_net
    salesperson = order.salesperson.get_full_name() if order.salesperson else ""

    rows = []
    for line in all_lines:
        if line.related_note_id is not None:
            continue
        net = nets.get(line.pk, 0)
        quantity = Cell(line.quantity, line.uom.name if line.uom else "")
        unit_net = net / line.quantity if line.quantity else 0
        rows.append(
            (sale_product_cell(line, percentage=line.discount_percentage), quantity, unit_net, net)
        )

    terms = document_terms(order, current=DocumentSettings.get_solo().sale_order_terms)
    return PrintDocument(
        doc_type="Orden de venta",
        number=order.display_id,
        date=order.date,
        status=order.get_status_display(),
        watermark=watermark(order.status),
        scan_code=document_scan_code(EntityPrefix.SALE_ORDER, order.pk),
        filename=f"{order.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Cliente", order.customer),)),
            ContextBlock(
                fields=(
                    ContextField("Canal", order.get_channel_display()),
                    ContextField("Vendedor", salesperson or "—"),
                    ContextField("Condición de pago", _payment_condition(order)),
                    _delivery(order),
                )
            ),
            TableBlock(title="Productos", columns=PRICED_COLUMNS, rows=tuple(rows)),
            net_tax_total(order, discount=order.total_discount_amount),
            notes_block(order.notes),
            terms_block(terms, "Condiciones comerciales"),
        ),
    )


# ── Despacho ─────────────────────────────────────────────────────────────────


def printable_sale_deliveries() -> QuerySet[SaleDelivery]:
    lines = SaleDeliveryLine.objects.select_related("product", "uom", "sale_line").order_by("id")
    return SaleDelivery.objects.select_related(
        "sale_order__customer", "warehouse"
    ).prefetch_related(Prefetch("lines", queryset=lines))


def build_sale_delivery(delivery: SaleDelivery) -> PrintDocument:
    order = delivery.sale_order
    rows = tuple(
        (
            Cell(
                *product_label(line.product, line.sale_line.description if line.sale_line else "")
            ),
            Cell(line.quantity, line.uom.name if line.uom else ""),
        )
        for line in delivery.lines.all()
    )
    return PrintDocument(
        doc_type="Despacho",
        number=delivery.display_id,
        date=delivery.delivery_date,
        status=delivery.get_status_display(),
        watermark=watermark(delivery.status),
        filename=f"{delivery.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Cliente", order.customer if order else None),)),
            ContextBlock(
                fields=(
                    _sale_order_ref(order),
                    ContextField("Fecha de despacho", delivery.delivery_date, "date"),
                    ContextField("Bodega", delivery.warehouse.name if delivery.warehouse else "—"),
                )
            ),
            TableBlock(
                title="Productos despachados",
                columns=(Column("Descripción"), Column("Cantidad", "quantity")),
                rows=rows,
            ),
            notes_block(delivery.notes),
            SignaturesBlock(roles=("Despachado por", "Recibí conforme")),
        ),
    )


# ── Devolución de venta ──────────────────────────────────────────────────────


def printable_sale_returns() -> QuerySet[SaleReturn]:
    lines = SaleReturnLine.objects.select_related("product", "uom").order_by("id")
    return SaleReturn.objects.select_related(
        "sale_order__customer", "warehouse", "credit_note"
    ).prefetch_related(Prefetch("lines", queryset=lines))


def build_sale_return(doc: SaleReturn) -> PrintDocument:
    order = doc.sale_order
    rows = tuple(
        (
            Cell(*product_label(line.product)),
            Cell(line.quantity, line.uom.name if line.uom else ""),
            line.unit_price,
            line.subtotal,
        )
        for line in doc.lines.all()
    )
    return PrintDocument(
        doc_type="Devolución de venta",
        number=doc.display_id,
        date=doc.date,
        status=doc.get_status_display(),
        watermark=watermark(doc.status),
        filename=f"{doc.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(contact_party("Cliente", order.customer if order else None),)),
            ContextBlock(
                fields=(
                    _sale_order_ref(order),
                    ContextField("Bodega", doc.warehouse.name if doc.warehouse else "—"),
                    ContextField(
                        "Nota de crédito", doc.credit_note.display_id if doc.credit_note else "—"
                    ),
                )
            ),
            TableBlock(title="Productos devueltos", columns=PRICED_COLUMNS, rows=rows),
            net_tax_total(doc),
            notes_block(doc.notes),
        ),
    )


PrintableRegistry.register(
    "sales.saleorder", queryset=printable_sale_orders, build=build_sale_order
)
PrintableRegistry.register(
    "sales.saledelivery", queryset=printable_sale_deliveries, build=build_sale_delivery
)
PrintableRegistry.register(
    "sales.salereturn", queryset=printable_sale_returns, build=build_sale_return
)
