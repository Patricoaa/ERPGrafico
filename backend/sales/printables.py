"""Documentos imprimibles de ventas (ADR-0169 §3). Arquetipo comercial con líneas."""

from __future__ import annotations

from django.db.models import Prefetch, QuerySet

from core.documents.output import (
    Cell,
    Column,
    ContextBlock,
    ContextField,
    PartiesBlock,
    Party,
    PrintableRegistry,
    PrintDocument,
    TableBlock,
    TotalRow,
    TotalsBlock,
)
from core.prefix_registry import EntityPrefix
from core.scan_codes import document_scan_code
from core.strategies.totals import allocate_line_nets

from .models import SaleLine, SaleOrder

WATERMARKS = {SaleOrder.Status.DRAFT: "BORRADOR", SaleOrder.Status.CANCELLED: "ANULADO"}


def printable_sale_orders() -> QuerySet[SaleOrder]:
    """Todo lo que lee `build_sale_order`, precargado: consultas fijas sin importar las líneas (ADR-0118)."""
    lines = SaleLine.objects.select_related("product", "uom").order_by("id")
    return SaleOrder.objects.select_related("customer", "salesperson", "payment_method_ref").prefetch_related(
        Prefetch("lines", queryset=lines)
    )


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
    all_lines = list(order.lines.all())
    nets = allocate_line_nets(order, all_lines)  # líneas brutas → neto por línea, suma exacta = total_net
    lines = [line for line in all_lines if line.related_note_id is None]
    customer = order.customer
    salesperson = order.salesperson.get_full_name() if order.salesperson else ""

    rows = []
    for line in lines:
        net = nets.get(line.pk, 0)
        description = line.description or (line.product.name if line.product else "")
        detail = line.product.internal_code if line.product and line.product.internal_code else ""
        quantity = Cell(line.quantity, line.uom.name if line.uom else "")
        unit_net = net / line.quantity if line.quantity else 0
        rows.append((Cell(description, detail), quantity, unit_net, net))

    return PrintDocument(
        doc_type="Orden de venta",
        number=order.display_id,
        date=order.date,
        status=order.get_status_display(),
        watermark=WATERMARKS.get(order.status),
        scan_code=document_scan_code(EntityPrefix.SALE_ORDER, order.pk),
        filename=f"{order.display_id}.pdf",
        blocks=(
            PartiesBlock(
                parties=(
                    Party(
                        title="Cliente",
                        name=customer.name,
                        lines=(
                            f"RUT {customer.tax_id}" if customer.tax_id else "",
                            customer.address,
                            " · ".join(part for part in (customer.phone, customer.email) if part),
                        ),
                    ),
                )
            ),
            ContextBlock(
                fields=(
                    ContextField("Canal", order.get_channel_display()),
                    ContextField("Vendedor", salesperson or "—"),
                    ContextField("Condición de pago", _payment_condition(order)),
                    _delivery(order),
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
                    TotalRow("Neto", order.total_net),
                    TotalRow("IVA", order.total_tax),
                    TotalRow("Total", order.total, grand=True),
                )
            ),
        ),
    )


PrintableRegistry.register("sales.saleorder", queryset=printable_sale_orders, build=build_sale_order)
