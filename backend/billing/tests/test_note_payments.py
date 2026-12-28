"""El pago de una nota usa el mismo servicio que OC/OV: cheque, cuotas, parcial y varios medios."""

from datetime import timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.utils import timezone

from accounting.models import Account, AccountingSettings, AccountType
from billing.models import Invoice, NoteWorkflow
from billing.note_checkout_service import NoteCheckoutService
from contacts.models import Contact
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder
from treasury.check_service import CheckService
from treasury.models import (
    Bank,
    CardPurchaseGroup,
    Check,
    PaymentMethod,
    TreasuryAccount,
    TreasuryMovement,
)

pytestmark = pytest.mark.django_db

NC, ND = Invoice.DTEType.NOTA_CREDITO, Invoice.DTEType.NOTA_DEBITO
IN, OUT = TreasuryMovement.Type.INBOUND, TreasuryMovement.Type.OUTBOUND


@pytest.fixture
def env(db):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    asset, liability = AccountType.ASSET, AccountType.LIABILITY
    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = acc("1.1.02.941", "Clientes", asset)
    settings.default_payable_account = acc("2.1.01.941", "Proveedores", liability)
    settings.check_portfolio_account = acc("1.1.03.941", "Cheques en Cartera", asset)
    settings.save()
    bank = Bank.objects.create(name="Banco Nota", code="BNT")

    def treasury(name, kind, account_type, code, **extra):
        return TreasuryAccount.objects.create(
            name=name, account=acc(code, name, kind), account_type=account_type, **extra
        )

    T = TreasuryAccount.Type
    accounts = {
        "CASH": treasury("Caja", asset, T.CASH, "1.1.01.941"),
        "CHECK": treasury(
            "Cta Cte", asset, T.CHECKING, "1.1.01.942", bank=bank, account_number="1"
        ),
        "CREDIT_CARD": treasury(
            "Visa", liability, T.CREDIT_CARD, "2.1.09.941", bank=bank, card_number="4111"
        ),
    }
    methods = {
        kind: PaymentMethod.objects.create(
            name=kind, method_type=kind, treasury_account=ta, settlement_account=ta
        )
        for kind, ta in accounts.items()
    }
    contact = Contact.objects.create(name="Papelera Sur", tax_id="76111111-6")
    return {
        "bank": bank,
        "methods": methods,
        "user": get_user_model().objects.create_user(username="notas", password="x"),
        "purchase": PurchaseOrder.objects.create(supplier=contact),
        "sale": SaleOrder.objects.create(customer=contact),
        "contact": contact,
    }


def _pay(env, side, dte_type, data):
    original = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA,
        number="800",
        contact=env["contact"],
        total=Decimal("5950"),
        status=Invoice.Status.POSTED,
        **{f"{side}_order": env[side]},
    )
    note = Invoice.objects.create(
        dte_type=dte_type,
        number="900",
        contact=env["contact"],
        total=Decimal("1190"),
        status=Invoice.Status.POSTED,
        **{f"{side}_order": env[side]},
    )
    workflow = NoteWorkflow.objects.create(
        invoice=note,
        corrected_invoice=original,
        **{f"{side}_order": env[side]},
        current_stage=NoteWorkflow.Stage.PAYMENT_PENDING,
    )
    NoteCheckoutService.process_payment(workflow.id, data, created_by=env["user"])
    return Invoice.objects.get(pk=note.pk)


def _part(env, method, amount, **extra):
    return {
        "method": method,
        "amount": amount,
        "payment_method_id": env["methods"][method].id,
        **extra,
    }


def _check(env, amount=1190, **extra):
    return _part(env, "CHECK", amount, check_number="77", check_bank_id=env["bank"].id, **extra)


@pytest.mark.parametrize(
    "side, dte_type, direction",
    [("sale", NC, OUT), ("sale", ND, IN), ("purchase", NC, IN), ("purchase", ND, OUT)],
)
def test_partial_payment_keeps_its_method_direction_and_author(env, side, dte_type, direction):
    note = _pay(env, side, dte_type, _part(env, "CASH", 500))

    movement = TreasuryMovement.objects.get(invoice=note)
    assert movement.movement_type == direction
    assert movement.payment_method_new == env["methods"]["CASH"]
    assert movement.created_by == env["user"]
    assert movement.amount == Decimal("500")
    if dte_type == ND:
        assert note.payment_status == "PARTIAL"


def test_check_paid_to_the_supplier_is_issued_and_settles_the_note(env):
    due = timezone.localdate() + timedelta(days=30)
    note = _pay(env, "purchase", ND, _check(env, check_due_date=due.isoformat()))

    check = Check.objects.get()
    assert (check.direction, check.check_number) == (Check.Direction.ISSUED, "77")
    check.refresh_from_db()
    assert check.due_date == due
    assert check.invoice == note
    assert note.payment_status == "PAID"

    CheckService.void(check)
    assert Invoice.objects.get(pk=note.pk).payment_status == "UNPAID"


@pytest.mark.parametrize("side, dte_type", [("sale", ND), ("purchase", NC)])
def test_check_received_goes_to_the_portfolio(env, side, dte_type):
    note = _pay(env, side, dte_type, _check(env))

    check = Check.objects.get()
    assert (check.status, check.invoice) == (Check.Status.IN_PORTFOLIO, note)
    assert check.receipt_movement.invoice == note


def test_installments_create_one_card_purchase(env):
    note = _pay(env, "purchase", ND, _part(env, "CREDIT_CARD", 1190, installments=3))

    assert CardPurchaseGroup.objects.get().installments == 3
    assert TreasuryMovement.objects.get(invoice=note).amount == Decimal("1190")
    assert note.payment_status == "PAID"


def test_several_methods_in_one_note(env):
    note = _pay(env, "purchase", ND, {"payments": [_part(env, "CASH", 690), _check(env, 500)]})

    assert sorted(m.amount for m in note.payments.all()) == [Decimal("500"), Decimal("690")]
    assert note.payment_status == "PAID"


@pytest.mark.parametrize(
    "side, dte_type, build, message",
    [
        ("purchase", NC, lambda e: _part(e, "CREDIT_CARD", 1190), "tarjeta de crédito propia"),
        ("sale", ND, lambda e: _part(e, "CREDIT_CARD", 1190), "tarjeta de crédito propia"),
        ("purchase", ND, lambda e: _part(e, "CHECK", 1190), "número del cheque"),
        ("purchase", ND, lambda e: _part(e, "CASH", 5000), "supera el total"),
    ],
)
def test_invalid_payments_are_rejected_with_a_clear_message(env, side, dte_type, build, message):
    with pytest.raises(ValidationError, match=message):
        _pay(env, side, dte_type, build(env))
    assert not TreasuryMovement.objects.exists()


def test_refund_check_to_a_customer_needs_a_checking_account(env):
    method = env["methods"]["CHECK"]
    method.treasury_account = method.settlement_account = CheckService.ensure_portfolio_account()
    method.save()
    with pytest.raises(ValidationError, match="cuenta corriente"):
        _pay(env, "sale", NC, _check(env))


def test_a_note_without_payment_stays_unpaid(env):
    assert _pay(env, "purchase", ND, {"method": None, "amount": 0}).payment_status == "UNPAID"
