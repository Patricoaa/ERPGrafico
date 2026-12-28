"""Copia interna de facturas, boletas y notas (ADR-0169 §2): arquetipo comercial con líneas.

No reemplaza al documento tributario: el pie lo dice en cada página.
"""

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
    blocks,
    contact_party,
    net_tax_total,
    notes_block,
    sale_product_cell,
    watermark,
)
from core.strategies.totals import allocate_line_nets

from .models import Invoice, InvoiceLine

INTERNAL_COPY = "Copia interna — no válida como documento tributario"


def printable_invoices() -> QuerySet[Invoice]:
    lines = InvoiceLine.objects.select_related("product", "uom", "sale_line").order_by("id")
    return Invoice.objects.select_related(
        "contact", "sale_order__customer", "purchase_order__supplier", "corrected_invoice"
    ).prefetch_related(Prefetch("lines", queryset=lines))


def _party(invoice: Invoice) -> Party:
    title = (
        "Proveedor"
        if invoice.purchase_order_id or invoice.dte_type == Invoice.DTEType.PURCHASE_INV
        else "Cliente"
    )
    if invoice.partner_name_snapshot:  # datos tal como se emitieron
        lines = (
            f"RUT {invoice.partner_tax_id_snapshot}" if invoice.partner_tax_id_snapshot else "",
            invoice.partner_address_snapshot or "",
        )
        return Party(title=title, name=invoice.partner_name_snapshot, lines=lines)
    contact = invoice.contact
    if contact is None:
        contact = invoice.sale_order.customer if invoice.sale_order_id else None
    if contact is None and invoice.purchase_order_id:
        contact = invoice.purchase_order.supplier
    return contact_party(title, contact)


def _origin(invoice: Invoice) -> ContextField:
    if invoice.corrected_invoice_id:
        return ContextField("Documento corregido", invoice.corrected_invoice.display_id)
    if invoice.sale_order_id:
        return ContextField("Orden de venta", invoice.sale_order.display_id)
    if invoice.purchase_order_id:
        return ContextField("Orden de compra", invoice.purchase_order.display_id)
    return ContextField("Origen", "—")


def build_invoice(invoice: Invoice) -> PrintDocument:
    lines = list(invoice.lines.all())
    # En venta las líneas son brutas: se reparte el neto del documento (ADR-0083).
    # En compra ya son netas.
    nets = allocate_line_nets(invoice, lines) if invoice.is_sale_document() else {}
    rows = []
    for line in lines:
        net = nets.get(line.pk, line.subtotal)
        rows.append(
            (
                sale_product_cell(
                    line, percentage=line.sale_line.discount_percentage if line.sale_line else None
                ),
                Cell(line.quantity, line.uom.name if line.uom else ""),
                net / line.quantity if line.pk in nets and line.quantity else line.unit_price,
                net,
            )
        )
    return PrintDocument(
        doc_type=invoice.get_dte_type_display(),
        number=invoice.display_id,
        date=invoice.date,
        status=invoice.get_status_display(),
        watermark=watermark(invoice.status),
        footer_note=INTERNAL_COPY,
        filename=f"{invoice.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(_party(invoice),)),
            ContextBlock(
                fields=(
                    _origin(invoice),
                    ContextField("Condición de pago", invoice.get_payment_method_display()),
                )
            ),
            TableBlock(
                title="Detalle",
                columns=(
                    Column("Descripción"),
                    Column("Cantidad", "quantity"),
                    Column("Precio unit. neto", "money"),
                    Column("Subtotal neto", "money"),
                ),
                rows=tuple(rows),
            ),
            net_tax_total(invoice, discount=invoice.total_discount_amount),
            notes_block(invoice.notes),
        ),
    )


PrintableRegistry.register("billing.invoice", queryset=printable_invoices, build=build_invoice)
