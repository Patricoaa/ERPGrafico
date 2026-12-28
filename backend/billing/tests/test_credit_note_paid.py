"""Una NC se salda con el reembolso: egreso en venta, ingreso en compra (ADR-0084)."""

from decimal import Decimal

import pytest

from billing.models import Invoice
from contacts.models import Contact
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder
from treasury.models import TreasuryMovement

IN, OUT = TreasuryMovement.Type.INBOUND, TreasuryMovement.Type.OUTBOUND
NC, ND = Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO


@pytest.mark.django_db
@pytest.mark.parametrize(
    "side, dte_type, settles, reverts",
    [
        ("sale", NC, OUT, IN),
        ("purchase", NC, IN, OUT),
        ("sale", ND, IN, OUT),
        ("purchase", ND, OUT, IN),
    ],
)
def test_the_money_of_a_note_settles_it(side, dte_type, settles, reverts):
    contact = Contact.objects.create(name="Papelera Sur", tax_id="76111111-6")
    order = (
        SaleOrder.objects.create(customer=contact)
        if side == "sale"
        else PurchaseOrder.objects.create(supplier=contact)
    )
    note = Invoice.objects.create(
        dte_type=dte_type,
        number="9",
        contact=contact,
        total=Decimal("1190"),
        **{f"{side}_order": order},
    )

    def move(kind, amount):
        TreasuryMovement.objects.create(movement_type=kind, amount=Decimal(amount), invoice=note)
        fresh = Invoice.objects.get(pk=note.pk)
        return fresh.payment_status, fresh.pending_amount

    assert note.payment_status == "UNPAID"
    assert move(settles, 500) == ("PARTIAL", 690)
    assert move(settles, 690) == ("PAID", 0)
    assert move(reverts, 1190) == ("UNPAID", 1190)
