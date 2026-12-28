"""La nota queda unida al documento del SII elegido en el asistente (ADR-0255)."""

from datetime import date
from decimal import Decimal

import pytest

from accounting.models import Account, AccountingSettings, AccountType, RCVDocument, RCVImport
from billing.invoice_from_lines import InvoiceFromLinesService
from billing.models import Invoice
from billing.note_checkout_service import NoteCheckoutService
from contacts.models import Contact
from inventory.models import Product, ProductCategory, UoM, UoMCategory
from sales.models import SaleLine, SaleOrder
from tax.fiscal_match.groups import rcv_orphan_group
from tax.models import FiscalMatch

pytestmark = pytest.mark.django_db

NC, ND = Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO
S = RCVImport.Direction.SALES


@pytest.fixture
def env(db):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = acc("1.1.03.255", "Clientes", AccountType.ASSET)
    settings.default_revenue_account = acc("4.1.01.255", "Ventas", AccountType.INCOME)
    settings.default_tax_payable_account = acc("2.1.05.255", "IVA Débito", AccountType.LIABILITY)
    settings.save()
    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    service = Product.objects.create(
        name="Diseño",
        internal_code="DIS-255",
        product_type=Product.Type.SERVICE,
        uom=uom,
        category=cat,
        cost_price=Decimal("0"),
    )
    customer = Contact.objects.create(name="Imprenta Norte", tax_id="8.973.356-k")
    order = SaleOrder.objects.create(
        customer=customer, date=date(2026, 10, 1), status=SaleOrder.Status.CONFIRMED
    )
    line = SaleLine.objects.create(
        order=order,
        product=service,
        quantity=Decimal("4"),
        unit_price=Decimal("1000"),
        unit_price_gross=Decimal("1190"),
        tax_rate=Decimal("19"),
        uom=uom,
    )
    order.recalculate_totals()
    invoice = InvoiceFromLinesService.create(
        side="sale",
        dte_type=Invoice.DTEType.FACTURA,
        items=[{"order_line_id": line.id, "quantity": 4}],
        status=Invoice.Status.POSTED,
        number="255",
    )
    imp = RCVImport.objects.create(
        direction=S,
        year=2026,
        month=10,
        trigger=RCVImport.Trigger.MANUAL,
        status=RCVImport.Status.SUCCESS,
    )
    return {"service": service, "line": line, "invoice": invoice, "imp": imp}


def _rcv(env, dte_type, folio=900):
    """Documento del SII sin cuadrar, con su grupo huérfano."""
    doc = RCVDocument.objects.create(
        direction=S,
        company_rut="11111111-1",
        period="202610",
        dte_type=dte_type,
        folio=folio,
        counterparty_rut="8973356-K",
        issue_date=date(2026, 10, 15),
        total_amount=Decimal("1190"),
        first_import=env["imp"],
        last_import=env["imp"],
    )
    group = rcv_orphan_group(doc)
    group.save()
    doc.fiscal_match = group
    doc.save(update_fields=["fiscal_match"])
    return doc


def _note(env, note_type, fiscal_match_id, folio="900"):
    return NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=env["invoice"].id,
        note_type=note_type,
        selected_items=[
            {
                "product_id": env["service"].id,
                "quantity": 1,
                "unit_price": 1000,
                "tax_amount": 190,
                "line_id": env["line"].id,
            }
        ],
        registration_data={
            "document_number": folio,
            "document_date": "2026-10-15",
            "is_pending": False,
            "fiscal_match_id": fiscal_match_id,
        },
        reason="test",
    ).invoice


@pytest.mark.parametrize(("note_type", "dte_type"), [(NC, 61), (ND, 56)])
def test_note_takes_the_picked_sii_document(env, note_type, dte_type):
    doc = _rcv(env, dte_type)

    note = _note(env, note_type, doc.fiscal_match_id)

    doc.refresh_from_db()
    assert doc.fiscal_match.invoice_id == note.id
    assert not RCVDocument.objects.filter(fiscal_match__invoice=env["invoice"]).exists()


def test_incompatible_document_does_not_block_the_note(env):
    doc = _rcv(env, 33)
    group_id = doc.fiscal_match_id

    note = _note(env, NC, group_id)

    assert Invoice.objects.filter(pk=note.pk, status=Invoice.Status.POSTED).exists()
    assert FiscalMatch.objects.get(pk=group_id).invoice_id is None


@pytest.mark.parametrize("picked", [None, 999_999, "x"])
def test_missing_or_unknown_group_creates_the_note(env, picked):
    assert _note(env, NC, picked).pk
