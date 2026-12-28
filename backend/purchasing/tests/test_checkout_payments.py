"""Pago al registrar una OC: varios medios y cheque."""

import json
from decimal import Decimal

import pytest

from accounting.models import Account, AccountType
from purchasing.models import PurchaseOrder
from treasury.models import (
    Bank,
    CardPurchaseGroup,
    Check,
    PaymentMethod,
    TreasuryAccount,
    TreasuryMovement,
)

from .test_checkout_decimal_cost import URL, checkout  # noqa: F401

pytestmark = pytest.mark.django_db


@pytest.fixture
def pay(checkout):  # noqa: F811
    """Registra una OC de $1.190 con los campos de pago dados."""
    Account.objects.get_or_create(
        code=Account.CASH_GROUP_CODE,
        defaults={"name": "Efectivo", "account_type": AccountType.ASSET},
    )
    bank = Bank.objects.create(name="Banco OC", code="BOC")
    kinds = TreasuryAccount.Type
    accounts = {
        "CASH": {"account_type": kinds.CASH},
        "CHECK": {"account_type": kinds.CHECKING, "bank": bank, "account_number": "1"},
        "CREDIT_CARD": {"account_type": kinds.CREDIT_CARD, "bank": bank, "card_number": "4111"},
    }
    methods = {}
    for n, (kind, extra) in enumerate(accounts.items()):
        code, account_type = (
            ("2.1.09.95", AccountType.LIABILITY)
            if kind == "CREDIT_CARD"
            else ("1.1.01.95", AccountType.ASSET)
        )
        account = Account.objects.create(code=f"{code}{n}", name=kind, account_type=account_type)
        treasury = TreasuryAccount.objects.create(name=kind, account=account, **extra)
        methods[kind] = PaymentMethod.objects.create(
            name=kind, method_type=kind, treasury_account=treasury, settlement_account=treasury
        )

    def part(method, amount, **extra):
        if method == "CHECK":
            extra = {"check_number": "77", "check_bank_id": bank.id, **extra}
        return {
            "method": method,
            "amount": amount,
            "payment_method_id": methods[method].id,
            **extra,
        }

    pay = lambda **payment: checkout((1, 1000), payment=payment)  # noqa: E731
    pay.part = part
    return pay


def _single(part):
    return {**part, "payment_method": part["method"]}


def test_each_method_is_registered_with_its_own_amount(pay):
    parts = [
        pay.part("CASH", 190),
        pay.part("CHECK", 400),
        pay.part("CREDIT_CARD", 600, installments=3),
    ]
    response = pay(payment_method="CASH", amount=1190, payments=json.dumps(parts))

    assert response.status_code == 201, response.content
    movements = TreasuryMovement.objects.filter(movement_type="OUTBOUND")
    assert sorted(m.amount for m in movements) == [190, 400, 600]
    assert Check.objects.get().amount == Decimal("400")
    assert CardPurchaseGroup.objects.get().installments == 3


def test_a_partial_payment_with_several_methods_leaves_the_rest_pending(pay):
    parts = [pay.part("CASH", 100), pay.part("CASH", 200)]
    response = pay(payment_method="CASH", amount=300, payments=json.dumps(parts))

    assert response.status_code == 201, response.content
    assert PurchaseOrder.objects.get().pending_amount == 890


def test_paying_more_than_the_order_is_rejected(pay):
    parts = [pay.part("CASH", 1000), pay.part("CASH", 1000)]
    response = pay(payment_method="CASH", amount=2000, payments=json.dumps(parts))

    assert response.status_code == 400
    assert "supera el total" in response.json()["error"]
    assert not PurchaseOrder.objects.exists()


def test_a_check_payment_answers_with_its_movement(pay):
    response = pay(**_single(pay.part("CHECK", 1190)))

    assert response.status_code == 201, response.content
    assert response.json()["payment"]["id"] == Check.objects.get().receipt_movement_id
