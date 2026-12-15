"""Proveedores de relaciones documentales de facturación (ADR-0080, contrato document-relations.md)."""

from core.documents import DocumentType, DocumentTypeRegistry, Link, relation_provider
from core.documents.details import display, join

DocumentTypeRegistry.register(
    DocumentType(
        label="billing.invoice",
        detail=lambda inv: join(display(inv, "dte_type"), display(inv, "payment_method")),
    )
)

NOTE_ROLES = {"NOTA_CREDITO": "credit_note", "NOTA_DEBITO": "debit_note"}


@relation_provider("billing.invoice")
def invoice_relations(invoice):
    # D1 / ADR-0081: factura ↔ orden es N:M, derivada de las líneas (más la FK principal).
    from .invoicing import InvoicingService

    for order in InvoicingService.orders_of(invoice):
        role = "sale_order" if order._meta.label_lower == "sales.saleorder" else "purchase_order"
        yield Link("derivation", "incoming", role, order)
    if invoice.corrected_invoice_id:
        yield Link("correction", "outgoing", "corrected_invoice", invoice.corrected_invoice)
    for note in invoice.adjustments.all():
        yield Link("correction", "incoming", NOTE_ROLES.get(note.dte_type, "note"), note)
    for payment in invoice.payments.select_related("terminal_batch").all():
        yield Link("settlement", "incoming", "payment", payment, amount=payment.amount)
        if payment.terminal_batch_id:
            yield Link(
                "association",
                "incoming",
                "terminal_batch",
                payment.terminal_batch,
                is_dependency=False,
            )
    for allocation in invoice.payment_allocations.select_related("treasury_movement"):
        yield Link(
            "settlement",
            "incoming",
            "payment",
            allocation.treasury_movement,
            amount=allocation.amount,
        )
    if invoice.journal_entry_id:
        yield Link("posting", "outgoing", "journal_entry", invoice.journal_entry)
    # Factura de comisiones de terminal (ADR-0224): sus abonos. El asiento que cancela la
    # puente tiene la factura como origen y el marco ya lo enlaza.
    for settlement in invoice.terminal_settlements.all():
        yield Link(
            "reference",
            "incoming",
            "terminal_settlement",
            settlement,
            amount=settlement.commission_amount,
            is_dependency=False,
        )
