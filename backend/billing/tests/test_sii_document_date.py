"""El documento registrado desde el SII toma su fecha de emisión y avisa si no se pudo vincular."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType, RCVDocument, RCVImport
from billing.invoice_from_lines import InvoiceFromLinesService
from billing.models import Invoice
from billing.note_checkout_service import NoteCheckoutService
from billing.services import BillingService
from contacts.models import Contact
from inventory.models import Product, ProductCategory, UoM, UoMCategory, Warehouse
from purchasing.models import PurchaseLine, PurchaseOrder
from purchasing.services import PurchasingService
from sales.models import SaleLine, SaleOrder
from tax.fiscal_match.groups import rcv_orphan_group
from tax.models import AccountingPeriod, FiscalMatch, TaxPeriod
from treasury.models import TreasuryAccount, TreasuryMovement

pytestmark = pytest.mark.django_db

SII_DATE = date(2026, 10, 15)
RUT = "8973356-K"


@pytest.fixture
def env():
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = acc("1.1.03.947", "Clientes", AccountType.ASSET)
    settings.default_payable_account = acc("2.1.01.947", "Proveedores", AccountType.LIABILITY)
    settings.default_revenue_account = acc("4.1.01.947", "Ventas", AccountType.INCOME)
    settings.default_expense_account = acc("5.1.01.947", "Gastos", AccountType.EXPENSE)
    settings.default_tax_payable_account = acc("2.1.05.947", "IVA Débito", AccountType.LIABILITY)
    settings.default_tax_receivable_account = acc("1.1.06.947", "IVA Crédito", AccountType.ASSET)
    settings.stock_input_account = acc("2.1.09.947", "Por recibir", AccountType.LIABILITY)
    settings.save()
    cash = TreasuryAccount.objects.create(
        name="Caja",
        account=acc("1.1.01.947", "Caja", AccountType.ASSET),
        account_type=TreasuryAccount.Type.CASH,
    )
    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    service = Product.objects.create(
        name="Diseño",
        internal_code="DIS-947",
        product_type=Product.Type.SERVICE,
        uom=uom,
        category=cat,
        cost_price=Decimal("0"),
    )
    Warehouse.objects.create(name="Bodega", code="WH-947")
    contact = Contact.objects.create(name="Imprenta Norte", tax_id="8.973.356-k")
    sale = SaleOrder.objects.create(
        customer=contact, date=date(2026, 10, 1), status=SaleOrder.Status.CONFIRMED
    )
    sale_line = SaleLine.objects.create(
        order=sale,
        product=service,
        quantity=1,
        unit_price=1000,
        unit_price_gross=1190,
        tax_rate=19,
        uom=uom,
    )
    sale.recalculate_totals()
    purchase = PurchaseOrder.objects.create(supplier=contact, status=PurchaseOrder.Status.CONFIRMED)
    purchase_line = PurchaseLine.objects.create(
        order=purchase, product=service, quantity=1, unit_cost=1000, tax_rate=19, uom=uom
    )
    purchase.recalculate_totals()
    return {
        "cash": cash,
        "sale": sale,
        "sale_line": sale_line,
        "purchase": purchase,
        "purchase_line": purchase_line,
        "user": get_user_model().objects.create_superuser("registro", password="x"),
    }


def _sii(direction, dte_type=33, folio=900):
    imp = RCVImport.objects.create(
        direction=direction,
        year=2026,
        month=10,
        trigger=RCVImport.Trigger.MANUAL,
        status=RCVImport.Status.SUCCESS,
    )
    doc = RCVDocument.objects.create(
        direction=direction,
        company_rut="11111111-1",
        period="202610",
        dte_type=dte_type,
        folio=folio,
        counterparty_rut=RUT,
        issue_date=SII_DATE,
        total_amount=Decimal("1190"),
        first_import=imp,
        last_import=imp,
    )
    group = rcv_orphan_group(doc)
    group.save()
    doc.fiscal_match = group
    doc.save(update_fields=["fiscal_match"])
    return group.pk


def _sale(env, group):
    env["sale"].status = SaleOrder.Status.DRAFT
    env["sale"].save()
    return BillingService._pos_checkout_internal(
        order_data={"id": env["sale"].id},
        dte_type="FACTURA",
        payment_method="CASH",
        amount="1190",
        treasury_account_id=env["cash"].id,
        document_number="900",
        document_date=str(timezone.localdate()),
        delivery_type="PICKUP",
        user=env["user"],
        fiscal_match_id=group,
    )


def _purchase(env, group):
    return PurchasingService._purchase_checkout_internal(
        order_data={"id": env["purchase"].id},
        dte_type="FACTURA",
        payment_method="CASH",
        amount="1190",
        treasury_account_id=env["cash"].id,
        document_number="900",
        document_date=str(timezone.localdate()),
        receipt_type="DEFERRED",
        user=env["user"],
        fiscal_match_id=group,
    )["invoice"]


def _note(env, group):
    source = InvoiceFromLinesService.create(
        side="sale",
        dte_type=Invoice.DTEType.FACTURA,
        items=[{"order_line_id": env["sale_line"].id, "quantity": 1}],
        status=Invoice.Status.POSTED,
        number="255",
    )
    return NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=source.id,
        note_type=Invoice.DTEType.NOTA_DEBITO,
        selected_items=[
            {
                "product_id": env["sale_line"].product_id,
                "quantity": 1,
                "unit_price": 1000,
                "tax_amount": 190,
                "line_id": env["sale_line"].id,
            }
        ],
        registration_data={
            "document_number": "900",
            "document_date": str(timezone.localdate()),
            "is_pending": False,
            "fiscal_match_id": group,
        },
        payment_data={
            "method": "CASH",
            "amount": "1190",
            "treasury_account_id": env["cash"].id,
        },
        reason="test",
        created_by=env["user"],
    ).invoice


def _draft(env, side):
    return InvoiceFromLinesService.create(
        side=side,
        dte_type=Invoice.DTEType.FACTURA,
        items=[{"order_line_id": env[f"{side}_line"].id, "quantity": 1}],
        status=Invoice.Status.DRAFT,
    )


def _confirm(env, invoice, group):
    api = APIClient()
    api.force_authenticate(env["user"])
    return api.post(
        f"/api/billing/invoices/{invoice.pk}/confirm/",
        {"number": "900", "date": str(timezone.localdate()), "fiscal_match_id": group},
    )


SALES, PURCHASES = RCVImport.Direction.SALES, RCVImport.Direction.PURCHASES
CHECKOUTS = [
    pytest.param(_sale, SALES, 33, id="venta"),
    pytest.param(_purchase, PURCHASES, 33, id="compra"),
    pytest.param(_note, SALES, 56, id="nota"),
]


@pytest.mark.parametrize("register, direction, dte_type", CHECKOUTS)
def test_document_takes_the_sii_issue_date(env, register, direction, dte_type):
    group = _sii(direction, dte_type)

    invoice = register(env, group)

    invoice.refresh_from_db()
    assert invoice.date == SII_DATE
    assert invoice.journal_entry.date == SII_DATE
    assert FiscalMatch.objects.get(invoice=invoice).pk
    assert RCVDocument.objects.get().fiscal_match.invoice_id == invoice.pk
    # El dinero se movió hoy, no el día en que se emitió el documento.
    assert TreasuryMovement.objects.get().date == timezone.localdate()


@pytest.mark.parametrize(
    "period, name", [(TaxPeriod, "tributario"), (AccountingPeriod, "CONTABLE")]
)
@pytest.mark.parametrize("register, direction, dte_type", CHECKOUTS)
def test_a_closed_period_blocks_with_its_date(env, register, direction, dte_type, period, name):
    group = _sii(direction, dte_type)
    period.objects.update_or_create(year=2026, month=10, defaults={"status": "CLOSED"})

    with pytest.raises(ValidationError, match=f"2026-10-15.*{name}"):
        register(env, group)


@pytest.mark.parametrize("side, direction", [("sale", SALES), ("purchase", PURCHASES)])
def test_confirming_a_draft_links_it_with_the_sii_date(env, side, direction):
    group = _sii(direction)
    invoice = _draft(env, side)

    response = _confirm(env, invoice, group)

    assert response.status_code == 200, response.data
    invoice.refresh_from_db()
    assert (invoice.status, invoice.date) == (Invoice.Status.POSTED, SII_DATE)
    assert RCVDocument.objects.get().fiscal_match.invoice_id == invoice.pk
    assert response.data["fiscal_link_failed"] is False


def test_confirming_in_a_closed_period_says_why(env):
    group = _sii(PURCHASES)
    invoice = _draft(env, "purchase")
    TaxPeriod.objects.update_or_create(year=2026, month=10, defaults={"status": "CLOSED"})

    response = _confirm(env, invoice, group)

    assert response.status_code == 400
    assert response.data["error"].startswith("No se puede registrar este documento.")
    assert "2026-10-15" in response.data["error"]
    invoice.refresh_from_db()
    assert invoice.status == Invoice.Status.DRAFT


def test_response_tells_when_the_link_failed(env):
    group = _sii(PURCHASES)
    invoice = _draft(env, "purchase")
    FiscalMatch.objects.filter(pk=group).update(dte_type=61)
    RCVDocument.objects.update(dte_type=61)

    response = _confirm(env, invoice, group)

    assert response.status_code == 200
    assert response.data["fiscal_link_failed"] is True
    invoice.refresh_from_db()
    assert invoice.status == Invoice.Status.POSTED
