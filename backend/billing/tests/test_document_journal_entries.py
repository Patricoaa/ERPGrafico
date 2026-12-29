"""Asiento que genera de verdad cada tipo de documento (issue #993).

Pasan por los servicios que usa la aplicación y leen el asiento guardado.
"""

from datetime import date
from decimal import Decimal

import pytest

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from billing.models import Invoice
from billing.services import BillingService
from contacts.models import Contact
from purchasing.models import PurchaseLine, PurchaseOrder
from sales.models import SaleLine, SaleOrder

pytestmark = pytest.mark.django_db
DTE = Invoice.DTEType


@pytest.fixture
def ledger(env):
    """Cuentas de compra, además de las de venta de `env`, y un segundo ingreso."""

    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_payable_account = acc("2.1.01.993", "Proveedores", AccountType.LIABILITY)
    settings.stock_input_account = acc("2.1.09.993", "Puente", AccountType.LIABILITY)
    settings.default_tax_receivable_account = acc("1.1.08.993", "IVA Crédito", AccountType.ASSET)
    settings.storable_inventory_account = acc("1.1.10.993", "Existencias", AccountType.ASSET)
    settings.default_service_expense_account = acc("5.1.02.993", "Servicios", AccountType.EXPENSE)
    # Los servicios venden a su propia cuenta de ingreso: así hay dos por documento.
    settings.default_service_revenue_account = acc(
        "4.1.02.993", "Ventas Servicios", AccountType.INCOME
    )
    settings.save()
    return env


def _sale(env, *lines, dte_type, number="1001"):
    order = SaleOrder.objects.create(
        customer=env["customer"], date=date(2026, 12, 1), status=SaleOrder.Status.CONFIRMED
    )
    for product, gross in lines:
        SaleLine.objects.create(
            order=order,
            product=env[product],
            quantity=1,
            unit_price=(Decimal(gross) / Decimal("1.19")).quantize(Decimal("0.01")),
            unit_price_gross=Decimal(gross),
            tax_rate=Decimal("19"),
            uom=env["uom"],
        )
    order.recalculate_totals()
    return BillingService.create_sale_invoice(order, dte_type, number=number)


def _purchase(env, *lines, dte_type):
    order = PurchaseOrder.objects.create(
        supplier=Contact.objects.create(name="Papelera Sur", tax_id="76111111-6"),
        warehouse=env["warehouse"],
        status=PurchaseOrder.Status.CONFIRMED,
    )
    for product, net in lines:
        PurchaseLine.objects.create(
            order=order,
            product=env[product],
            quantity=1,
            unit_cost=Decimal(net),
            tax_rate=Decimal("19"),
            uom=env["uom"],
        )
    order.recalculate_totals()
    return BillingService.create_purchase_bill(order, "555", dte_type)


def _posted(invoice):
    """{cuenta: (debe, haber)} del asiento guardado, que debe estar publicado y cuadrado."""
    entry = invoice.journal_entry
    assert entry.status == JournalEntry.State.POSTED
    items = list(entry.items.select_related("account"))
    assert sum(i.debit for i in items) == sum(i.credit for i in items) == invoice.total
    assert len({i.account_id for i in items}) == len(items)
    return {i.account.name: (int(i.debit), int(i.credit)) for i in items}


@pytest.mark.parametrize("dte_type", [DTE.FACTURA, DTE.BOLETA, DTE.COMPROBANTE_PAGO])
def test_taxed_sale_splits_net_by_income_account_and_vat(ledger, dte_type):
    invoice = _sale(ledger, ("storable", 1190), ("service", 595), dte_type=dte_type)

    assert _posted(invoice) == {
        "Clientes": (1785, 0),
        "Ventas": (0, 1000),
        "Ventas Servicios": (0, 500),
        "IVA Débito": (0, 285),
    }
    receivable = invoice.journal_entry.items.get(account__name="Clientes")
    assert receivable.partner == ledger["customer"]


def test_the_last_income_account_absorbs_the_rounding(ledger):
    """1.000 + 1.000 brutos: neto 1.681, y 840 + 840 dejaría el asiento corto en un peso."""
    invoice = _sale(ledger, ("storable", 1000), ("service", 1000), dte_type=DTE.FACTURA)

    entry = _posted(invoice)
    assert sorted(entry[name][1] for name in ("Ventas", "Ventas Servicios")) == [840, 841]


@pytest.mark.parametrize("dte_type", [DTE.FACTURA_EXENTA, DTE.BOLETA_EXENTA])
def test_exempt_sale_has_no_vat(ledger, dte_type):
    invoice = _sale(ledger, ("storable", 1190), dte_type=dte_type)

    assert _posted(invoice) == {"Clientes": (1190, 0), "Ventas": (0, 1190)}


def test_purchase_invoice_recovers_the_vat(ledger):
    invoice = _purchase(ledger, ("storable", 1000), ("service", 500), dte_type=DTE.FACTURA)

    assert _posted(invoice) == {
        "Proveedores": (0, 1785),
        "Puente": (1500, 0),
        "IVA Crédito": (285, 0),
    }


def test_purchase_boleta_adds_the_vat_to_each_product_cost(ledger):
    """El IVA de una boleta no se recupera: va al inventario del bien y al gasto del servicio."""
    invoice = _purchase(ledger, ("storable", 1000), ("service", 500), dte_type=DTE.BOLETA)

    assert _posted(invoice) == {
        "Proveedores": (0, 1785),
        "Puente": (1500, 0),
        "Existencias": (190, 0),
        "Servicios": (95, 0),
    }
