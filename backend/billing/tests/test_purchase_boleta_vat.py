"""El IVA de una boleta de compra se reparte entre los productos y suma el del documento."""

from decimal import Decimal
from types import SimpleNamespace

import pytest

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from billing.invoice_from_lines import InvoiceFromLinesService
from billing.models import Invoice
from billing.services import BillingService
from contacts.models import Contact
from core.strategies.totals import net_first_line_taxes
from purchasing.models import PurchaseLine, PurchaseOrder


def _lines(*nets, rate="19"):
    return [SimpleNamespace(subtotal=Decimal(n), tax_rate=Decimal(rate)) for n in nets]


@pytest.mark.parametrize(
    ("nets", "expected"),
    [
        ((1000, 500), [190, 95]),
        ((1003, 1003), [191, 190]),  # por línea sumaría 382; el documento, 381
        ((1002, 1002), [190, 191]),  # por línea sumaría 380; el documento, 381
        ((3, 3, 3, 3, 3, 3), [1, 0, 1, 0, 1, 0]),
    ],
)
def test_line_taxes_add_up_to_the_document_tax(nets, expected):
    assert [tax for _, tax in net_first_line_taxes(_lines(*nets))] == expected


@pytest.fixture
def order(env):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_payable_account = acc("2.1.01.993", "Proveedores", AccountType.LIABILITY)
    settings.stock_input_account = acc("2.1.09.993", "Puente", AccountType.LIABILITY)
    settings.storable_inventory_account = acc("1.1.10.993", "Existencias", AccountType.ASSET)
    settings.default_service_expense_account = acc("5.1.02.993", "Servicios", AccountType.EXPENSE)
    settings.save()

    order = PurchaseOrder.objects.create(
        supplier=Contact.objects.create(name="Papelera Sur", tax_id="76111111-6"),
        warehouse=env["warehouse"],
        status=PurchaseOrder.Status.CONFIRMED,
    )
    for product in ("storable", "service"):
        PurchaseLine.objects.create(
            order=order,
            product=env[product],
            quantity=1,
            unit_cost=Decimal("1003"),
            tax_rate=Decimal("19"),
            uom=env["uom"],
        )
    order.recalculate_totals()
    return order


def _from_order(order):
    return BillingService.create_purchase_bill(order, "555", Invoice.DTEType.BOLETA)


def _from_lines(order):
    return InvoiceFromLinesService.create(
        side="purchase",
        items=[{"order_line_id": ln.pk, "quantity": ln.quantity} for ln in order.lines.all()],
        dte_type=Invoice.DTEType.BOLETA,
        number="555",
        status=Invoice.Status.POSTED,
    )


@pytest.mark.django_db
@pytest.mark.parametrize("create", [_from_order, _from_lines])
def test_boleta_whose_vat_rounds_differently_per_line_is_posted(order, create):
    """Se rechazaba con «El asiento no está cuadrado. Debe: 2388, Haber: 2387»."""
    entry = create(order).journal_entry

    assert entry.status == JournalEntry.State.POSTED
    assert {i.account.name: (int(i.debit), int(i.credit)) for i in entry.items.all()} == {
        "Proveedores": (0, 2387),
        "Puente": (2006, 0),
        "Existencias": (191, 0),
        "Servicios": (190, 0),
    }
