"""Factura mensual de comisiones desde abonos confirmados (ADR-0224, fase 4)."""

from datetime import date
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db.models import Sum
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType, JournalItem
from billing.models import Invoice
from billing.services import BillingService
from inventory.models import Location, Product, ProductCategory, UoM, UoMCategory, Warehouse
from tax.models import FiscalMatch
from treasury.models import TerminalSettlement
from treasury.terminal_settlement_service import (
    cancel_settlement,
    confirm_settlement,
    create_commission_invoice,
    invoice_preview,
    reopen_settlement,
)
from treasury.tests.test_terminal_settlement_actions import (
    _auto_settlement,
    make_deposit_method,
    make_settlement_provider,
    make_settlement_user,
)

pytestmark = pytest.mark.django_db

DTE_DATE = date(2026, 12, 31)


@pytest.fixture
def user():
    return make_settlement_user()


@pytest.fixture
def accounts(db):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_payable_account = acc("2.1.01.224", "Proveedores", AccountType.LIABILITY)
    settings.default_tax_receivable_account = acc("1.1.06.224", "IVA Crédito", AccountType.ASSET)
    settings.stock_input_account = acc("2.1.09.224", "Por recibir", AccountType.LIABILITY)
    settings.save()
    warehouse = Warehouse.objects.create(name="Bodega", code="B224")
    Location.objects.create(name="Principal", location_type="INTERNAL", warehouse=warehouse)
    Location.objects.create(name="Proveedores", location_type="VENDOR")
    return settings


@pytest.fixture
def provider(accounts):
    p = make_settlement_provider(make_deposit_method())
    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    cat = ProductCategory.objects.create(
        name="Comisiones",
        prefix="COM",
        expense_account=Account.objects.create(
            code="5.1.05.224", name="Gasto comisiones", account_type=AccountType.EXPENSE
        ),
    )
    p.commission_product = Product.objects.create(
        name="Comisión TUU",
        internal_code="SRV-224",
        product_type=Product.Type.SERVICE,
        uom=uom,
        category=cat,
        cost_price=Decimal("0"),
    )
    p.save()
    return p


@pytest.fixture
def settlement(provider, user):
    """Abono confirmado el 10/12/2026 con $200 de comisión con IVA."""
    return confirm_settlement(_auto_settlement(provider), user)


def _balance(account, partner=None):
    qs = JournalItem.objects.filter(
        account=account, entry__status__in=["POSTED", "REVERSAL", "CLOSED"]
    )
    if partner is not None:
        qs = qs.filter(partner=partner)
    t = qs.aggregate(d=Sum("debit"), c=Sum("credit"))
    return (t["d"] or 0) - (t["c"] or 0)


def _invoice(provider, user, net="200", tax="38", number="2803924"):
    return create_commission_invoice(
        provider,
        2026,
        12,
        number=number,
        invoice_date=DTE_DATE,
        total_net=Decimal(net),
        total_tax=Decimal(tax),
        user=user,
    )


def test_preview_sums_confirmed_uninvoiced_by_deposit_month(provider, settlement):
    preview = invoice_preview(provider, 2026, 12)
    assert preview["count"] == 1
    assert preview["commission"] == Decimal("200")
    assert preview["commission_net"] + preview["commission_vat"] == Decimal("200")
    assert invoice_preview(provider, 2026, 11)["count"] == 0


def test_invoice_follows_dte_and_clears_bridge(provider, settlement, user, accounts):
    """DTE con IVA sobre la comisión ya descontada: la diferencia queda por pagar."""
    invoice = _invoice(provider, user)
    assert invoice.total_net == 200 and invoice.total_tax == 38 and invoice.total == 238
    assert invoice.status == Invoice.Status.POSTED and invoice.number == "2803924"
    settlement.refresh_from_db()
    assert settlement.supplier_invoice == invoice
    assert settlement.invoice_entry.status == "POSTED"
    assert _balance(provider.commission_expense_account) == 0
    assert _balance(provider.commission_product.category.expense_account) == 200
    assert _balance(accounts.stock_input_account) == 0
    assert _balance(accounts.default_tax_receivable_account) == 38
    supplier = provider.supplier
    assert _balance(accounts.default_payable_account, supplier) == -38
    assert invoice_preview(provider, 2026, 12)["count"] == 0


def test_invoice_matching_bridge_leaves_no_payable(provider, settlement, user, accounts):
    _invoice(provider, user, net="168", tax="32")
    assert _balance(provider.commission_expense_account) == 0
    assert _balance(accounts.default_payable_account, provider.supplier) == 0


def test_invoice_rejects_empty_month_and_bad_vat(provider, settlement, user):
    with pytest.raises(ValidationError, match="No hay abonos"):
        create_commission_invoice(
            provider,
            2026,
            11,
            number="1",
            invoice_date=DTE_DATE,
            total_net=Decimal("200"),
            total_tax=Decimal("38"),
            user=user,
        )
    with pytest.raises(ValidationError, match="neto"):
        _invoice(provider, user, net="0", tax="0")


def test_invoiced_settlement_cannot_be_reopened_or_cancelled(provider, settlement, user):
    _invoice(provider, user)
    with pytest.raises(ValidationError, match="factura de comisiones"):
        reopen_settlement(settlement, user, "pago tardío")
    with pytest.raises(ValidationError, match="factura de comisiones"):
        cancel_settlement(settlement, user, "error")


def test_annulling_invoice_restores_bridge_and_frees_settlements(
    provider, settlement, user, accounts
):
    invoice = _invoice(provider, user)
    BillingService.annul_invoice(invoice, user=user, reason="folio equivocado")
    settlement.refresh_from_db()
    assert settlement.supplier_invoice is None and settlement.invoice_entry is None
    assert _balance(provider.commission_expense_account) == 200
    assert _balance(accounts.default_payable_account, provider.supplier) == 0
    assert invoice_preview(provider, 2026, 12)["count"] == 1
    again = _invoice(provider, user, number="2803925")
    assert TerminalSettlement.objects.get(pk=settlement.pk).supplier_invoice == again


def _rcv_match(provider, *, dte_type=33, rut=None, exempt="0"):
    """Documento de compra del RCV (neto 200, IVA 38) en su grupo de cuadre, sin factura del ERP."""
    from accounting.models import RCVDocument, RCVImport
    from tax.models import FiscalMatch

    imp = RCVImport.objects.create(
        direction=RCVImport.Direction.PURCHASES,
        year=2026,
        month=12,
        trigger=RCVImport.Trigger.MANUAL,
        status=RCVImport.Status.SUCCESS,
    )
    match = FiscalMatch.objects.create(direction=FiscalMatch.Direction.PURCHASE)
    RCVDocument.objects.create(
        direction=RCVImport.Direction.PURCHASES,
        company_rut="11111111-1",
        period="202612",
        dte_type=dte_type,
        folio=2803924,
        counterparty_rut=rut or provider.supplier.tax_id,
        counterparty_name=provider.supplier.name,
        issue_date=DTE_DATE,
        net_amount=Decimal("200"),
        vat_amount=Decimal("38"),
        exempt_amount=Decimal(exempt),
        total_amount=Decimal("238"),
        first_import=imp,
        last_import=imp,
        fiscal_match=match,
    )
    return match


def test_rcv_document_must_be_an_affected_invoice_of_the_supplier(provider, settlement):
    from treasury.terminal_settlement_service import commission_dte_from_rcv

    ok = _rcv_match(provider)
    assert commission_dte_from_rcv(provider, ok.pk)[1].folio == 2803924
    for bad in (_rcv_match(provider, dte_type=34), _rcv_match(provider, rut="99999999-9")):
        with pytest.raises(ValidationError):
            commission_dte_from_rcv(provider, bad.pk)
    with pytest.raises(ValidationError):
        commission_dte_from_rcv(provider, 999999)


def test_invoice_api_preview_and_create(provider, settlement, user):
    client = APIClient()
    client.force_authenticate(user)
    base = "/api/treasury/terminal-settlements/"
    preview = client.get(
        f"{base}invoice-preview/", {"provider": provider.pk, "year": 2026, "month": 12}
    )
    assert preview.status_code == 200, preview.data
    assert preview.data["count"] == 1 and Decimal(preview.data["commission"]) == 200
    match = _rcv_match(provider)
    resp = client.post(
        f"{base}invoice/",
        {"provider": provider.pk, "year": 2026, "month": 12, "fiscal_match_id": match.pk},
    )
    assert resp.status_code == 201, resp.data
    assert resp.data["number"] == "2803924"
    linked = FiscalMatch.objects.get(invoice_id=resp.data["invoice_id"])
    assert linked.rcv_documents.filter(folio=2803924).exists()
    assert resp.data["settlements"] == 1
    assert Decimal(resp.data["difference"]) == 38
    detail = client.get(f"{base}{settlement.pk}/")
    assert detail.data["supplier_invoice"] == resp.data["invoice_id"]


def test_invoice_relations(provider, settlement, user):
    from core.documents import DocumentRelationService

    invoice = _invoice(provider, user)
    rels = DocumentRelationService.relations("treasury.terminalsettlement", settlement.pk, user)[
        "relations"
    ]
    assert "invoice" in {r["role"] for r in rels}
    rels = DocumentRelationService.relations("billing.invoice", invoice.pk, user)["relations"]
    roles = [r["role"] for r in rels]
    assert "terminal_settlement" in roles
    assert roles.count("journal_entry") == 2
