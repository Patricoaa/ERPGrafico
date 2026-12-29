"""Cobro del checkout POS: el pago único y la lista de pagos se registran igual (#994)."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from accounting.models import Account, AccountingSettings, AccountType
from billing.tests.test_pos_checkout_documents import _checkout, _order, pos  # noqa: F401
from treasury.models import Bank, Check, PaymentMethod, TreasuryAccount, TreasuryMovement
from treasury.services import TreasuryService

D = Decimal
pytestmark = pytest.mark.django_db


@pytest.fixture(params=["single", "list"])
def pay(request, env, pos):  # noqa: F811
    """Cobra una OV de 10.000 con un pago, enviado suelto o como lista de uno."""

    def _pay(method, amount="10000", payment_method_id=None, **extra):
        order = _order(env)
        if request.param == "single":
            kwargs = {"payment_method": method, "amount": amount, **extra}
            kwargs["payment_method_id"] = payment_method_id
        else:
            part = {"method": method, "amount": amount, "payment_method_id": payment_method_id}
            kwargs = {"payments": [part], **extra}
        invoice = _checkout(order, pos, **kwargs)
        return order, invoice

    return _pay


def _movement(order):
    return TreasuryMovement.objects.get(sale_order=order)


def _give_balance(env, amount):
    TreasuryService.create_movement(
        amount=D(amount),
        movement_type="OUTBOUND",
        payment_method="CREDIT_BALANCE",
        partner=env["customer"],
    )


def test_payment_method_settles_in_its_account(env, pos, pay):  # noqa: F811
    order, invoice = pay("CASH", payment_method_id=pos["cash"].id, transaction_number="T-1")

    m = _movement(order)
    assert (m.amount, m.movement_type, m.payment_method) == (D("10000"), "INBOUND", "CASH")
    assert (m.to_account, m.from_account) == (env["cash"], None)
    assert (m.payment_method_new, m.transaction_number) == (pos["cash"], "T-1")
    assert (m.contact, m.invoice, m.date) == (env["customer"], invoice, invoice.date)
    assert (m.reference, m.pos_session) == (order.display_id, pos["session"])
    assert (m.created_by, m.is_pending_registration) == (pos["user"], False)


@pytest.mark.parametrize("payment_type", ["INBOUND", "OUTBOUND"])
def test_without_payment_method_uses_the_treasury_account(env, pos, pay, payment_type):  # noqa: F811
    order, invoice = pay(
        "TRANSFER",
        treasury_account_id=env["cash"].id,
        transaction_number="T-2",
        payment_type=payment_type,
    )

    m = _movement(order)
    expected = (env["cash"], None) if payment_type == "INBOUND" else (None, env["cash"])
    assert (m.to_account, m.from_account) == expected
    assert (m.movement_type, m.payment_method) == (payment_type, "TRANSFER")
    assert (m.payment_method_new, m.transaction_number) == (None, "T-2")
    assert (m.reference, m.invoice, m.pos_session) == (order.display_id, invoice, pos["session"])


def test_without_method_nor_account_is_rejected(pay):
    with pytest.raises(ValidationError, match="al menos una cuenta"):
        pay("TRANSFER")


def test_customer_balance_is_consumed(env, pos, pay):  # noqa: F811
    _give_balance(env, 10000)

    # Con saldo a favor siempre es un ingreso, aunque llegue otro tipo de movimiento.
    order, invoice = pay("CREDIT_BALANCE", payment_type="OUTBOUND")

    m = _movement(order)
    assert (m.movement_type, m.payment_method) == ("INBOUND", "CREDIT_BALANCE")
    assert (m.from_account, m.to_account) == (None, None)
    assert (m.reference, m.invoice) == (f"Consumo Saldo {order.display_id}", invoice)
    assert m.pos_session == pos["session"]
    assert env["customer"].credit_balance == 0


def test_insufficient_customer_balance_is_rejected(env, pay):
    _give_balance(env, 9999)

    with pytest.raises(ValidationError, match="Disponible: \\$9,999, Requerido: \\$10,000"):
        pay("CREDIT_BALANCE")


def test_own_credit_card_cannot_collect(pay):
    debt = Account.objects.create(
        code="2.1.01.994", name="Visa empresa", account_type=AccountType.LIABILITY
    )
    account = TreasuryAccount.objects.create(
        name="Visa empresa",
        account=debt,
        account_type=TreasuryAccount.Type.CREDIT_CARD,
        card_number="1234",
        bank=Bank.objects.create(name="Banco de prueba", code="999"),
    )
    card = PaymentMethod.objects.create(
        name="Visa empresa", method_type="CREDIT_CARD", treasury_account=account
    )

    with pytest.raises(ValidationError, match="no es un medio de cobro"):
        pay("CREDIT_CARD", payment_method_id=card.id)


def test_overpayment_is_capped_at_the_order_total(pos, pay):  # noqa: F811
    order, _ = pay("CASH", amount="15000", payment_method_id=pos["cash"].id)

    assert _movement(order).amount == D("10000")


def test_pending_payment_is_not_posted(pos, pay):  # noqa: F811
    order, _ = pay("CASH", payment_method_id=pos["cash"].id, payment_is_pending=True)

    m = _movement(order)
    assert (m.is_pending_registration, m.journal_entry) == (True, None)


def test_check_is_received_with_its_data(pay):
    bank = Bank.objects.create(name="Banco de prueba", code="999")
    settings = AccountingSettings.get_solo()
    settings.check_portfolio_account = Account.objects.create(
        code="1.1.03.994", name="Cheques en cartera", account_type=AccountType.ASSET
    )
    settings.save()  # crea la cuenta de cartera y el medio de pago "Cheque"
    method = PaymentMethod.objects.get(method_type="CHECK")

    order, invoice = pay(
        "CHECK",
        payment_method_id=method.id,
        check_number="777",
        check_bank_id=bank.id,
        check_issue_date="2026-10-01",
        check_due_date="2026-11-01",
    )

    check = Check.objects.get()
    assert (check.check_number, check.bank, check.amount) == ("777", bank, D("10000"))
    assert (str(check.issue_date), str(check.due_date)) == ("2026-10-01", "2026-11-01")
    assert _movement(order).invoice == invoice


@pytest.mark.parametrize("amount", [None, ""])
@pytest.mark.parametrize("method", ["CASH", "CREDIT_BALANCE"])
def test_single_payment_without_amount_pays_the_whole_order(env, pos, method, amount):  # noqa: F811
    _give_balance(env, 10000)
    order = _order(env)

    _checkout(order, pos, payment_method=method, payment_method_id=pos["cash"].id, amount=amount)

    assert _movement(order).amount == D("10000")


def test_credit_leaves_the_order_unpaid(env, pay):
    env["customer"].credit_limit = D("100000")
    env["customer"].save()

    order, _ = pay("CREDIT")

    assert not TreasuryMovement.objects.filter(sale_order=order).exists()


def test_each_part_overrides_the_general_data(env, pos):  # noqa: F811
    _give_balance(env, 2000)
    env["customer"].credit_limit = D("100000")
    env["customer"].save()
    order = _order(env)

    _checkout(
        order,
        pos,
        payment_method="TRANSFER",
        payment_method_id=pos["cash"].id,
        transaction_number="GENERAL",
        treasury_account_id=env["cash"].id,
        payments=[
            {"method": "CREDIT_BALANCE", "amount": "2000"},
            {"method": "CREDIT", "amount": "1000"},
            {
                "method": "CASH",
                "amount": "3000",
                "payment_method_id": pos["cash"].id,
                "transaction_number": "PROPIO",
                "is_pending": True,
            },
            # Sin medio propio no hereda el general; sí la cuenta, el número y el método.
            {"amount": "4000"},
        ],
    )

    movements = TreasuryMovement.objects.filter(sale_order=order).order_by("id")
    assert [
        (
            m.payment_method,
            m.amount,
            m.payment_method_new_id,
            m.transaction_number,
            m.is_pending_registration,
        )
        for m in movements
    ] == [
        ("CREDIT_BALANCE", D("2000"), None, "GENERAL", False),
        ("CASH", D("3000"), pos["cash"].id, "PROPIO", True),
        ("TRANSFER", D("4000"), None, "GENERAL", False),
    ]
