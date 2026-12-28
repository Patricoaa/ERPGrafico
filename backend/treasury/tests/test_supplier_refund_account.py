"""Un ingreso sobre un documento de compra (reembolso del proveedor) salda Proveedores, no Clientes."""

from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command

from accounting.models import Account, AccountingSettings, AccountType
from billing.models import Invoice
from contacts.models import Contact
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder
from treasury.models import TreasuryAccount, TreasuryMovement
from treasury.services import TreasuryService

IN, OUT = TreasuryMovement.Type.INBOUND, TreasuryMovement.Type.OUTBOUND


@pytest.fixture
def env(db):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = acc("1.1.02.931", "Clientes", AccountType.ASSET)
    settings.default_payable_account = acc("2.1.01.931", "Proveedores", AccountType.LIABILITY)
    settings.save()
    bank = TreasuryAccount.objects.create(
        name="Banco",
        account=acc("1.1.01.931", "Banco", AccountType.ASSET),
        account_type=TreasuryAccount.Type.CASH,
    )
    contact = Contact.objects.create(name="Papelera Sur", tax_id="76111111-6")
    return {
        "bank": bank,
        "contact": contact,
        "purchase": PurchaseOrder.objects.create(supplier=contact),
        "sale": SaleOrder.objects.create(customer=contact),
    }


def _counterpart(env, movement_type, **document):
    side = {"to_account": env["bank"]} if movement_type == IN else {"from_account": env["bank"]}
    movement = TreasuryService.create_movement(
        amount=Decimal("1190"),
        movement_type=movement_type,
        payment_method=TreasuryMovement.Method.CASH,
        partner=env["contact"],
        **side,
        **document,
    )
    items = movement.journal_entry.items.all()
    assert sum(i.debit for i in items) == sum(i.credit for i in items) == Decimal("1190")
    return items.exclude(account=env["bank"].account).get().account.name


@pytest.mark.django_db
@pytest.mark.parametrize(
    "side, dte_type, movement_type, expected",
    [
        ("purchase", Invoice.DTEType.NOTA_CREDITO, IN, "Proveedores"),
        ("purchase", Invoice.DTEType.NOTA_DEBITO, OUT, "Proveedores"),
        ("sale", Invoice.DTEType.NOTA_CREDITO, OUT, "Clientes"),
        ("sale", Invoice.DTEType.NOTA_DEBITO, IN, "Clientes"),
    ],
)
def test_note_payment_settles_the_account_of_its_side(env, side, dte_type, movement_type, expected):
    note = Invoice.objects.create(
        dte_type=dte_type,
        number="900",
        contact=env["contact"],
        total=Decimal("1190"),
        **{f"{side}_order": env[side]},
    )
    assert _counterpart(env, movement_type, invoice=note) == expected


@pytest.mark.django_db
def test_refund_on_a_purchase_order_settles_payables(env):
    assert _counterpart(env, IN, purchase_order=env["purchase"]) == "Proveedores"


@pytest.mark.django_db
def test_collection_on_a_sale_order_settles_receivables(env):
    assert _counterpart(env, IN, sale_order=env["sale"]) == "Clientes"


@pytest.mark.django_db
def test_audit_lists_only_refunds_credited_to_receivables(env):
    _counterpart(env, IN, sale_order=env["sale"])
    _counterpart(env, IN, purchase_order=env["purchase"])
    assert "0 reembolsos" in _audit()

    # Como quedaban antes de la corrección.
    refund = TreasuryMovement.objects.get(purchase_order=env["purchase"])
    receivable = AccountingSettings.get_solo().default_receivable_account
    refund.journal_entry.items.filter(credit__gt=0).update(account=receivable)

    report = _audit()
    assert f"movimiento {refund.pk}" in report
    assert "1 reembolsos por reclasificar, $1190 en total." in report


def _audit():
    out = StringIO()
    call_command("audit_supplier_refunds", stdout=out)
    return out.getvalue()
