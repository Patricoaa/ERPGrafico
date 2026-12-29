"""Cobro de un cheque propio desde la API (#978): el dinero sale del banco y el pasivo se salda."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType
from treasury.check_service import CheckService
from treasury.models import Bank, Check, TreasuryAccount, TreasuryMovement

pytestmark = pytest.mark.django_db

AMOUNT = Decimal("150000")


@pytest.fixture
def client():
    user = get_user_model().objects.create_superuser(username="cheques", password="x")
    api = APIClient()
    api.force_authenticate(user=user)
    return api


@pytest.fixture
def bank():
    return Bank.objects.create(name="Banco Cheques", code="BCH")


def _treasury_account(name, code, account_type, kind, **extra):
    account = Account.objects.create(name=name, code=code, account_type=account_type)
    return TreasuryAccount.objects.create(name=name, account=account, account_type=kind, **extra)


@pytest.fixture
def bank_account(bank):
    return _treasury_account(
        "BCI Cte",
        "1.1.01.080",
        AccountType.ASSET,
        TreasuryAccount.Type.CHECKING,
        bank=bank,
        account_number="123",
    )


@pytest.fixture
def liability_account():
    return _treasury_account(
        "Cheques Girados por Pagar",
        "2.1.05.001",
        AccountType.LIABILITY,
        TreasuryAccount.Type.ISSUED_CHECKS,
    )


@pytest.fixture
def issued(bank, bank_account, liability_account):
    # Sin contrapartida (proveedores), la emisión no genera asiento.
    settings = AccountingSettings.get_solo()
    settings.default_payable_account = Account.objects.create(
        name="Proveedores", code="2.1.01.001", account_type=AccountType.LIABILITY
    )
    settings.save()
    return CheckService.issue(
        bank_id=bank.id,
        check_number="P-0001",
        amount=AMOUNT,
        issue_date="2026-06-01",
        due_date="2026-07-01",
        payment_account=bank_account,
        issued_check_account=liability_account,
    )


def test_cashing_an_issued_check_settles_the_liability_from_the_bank(
    client, issued, bank_account, liability_account
):
    assert liability_account.fresh_balance() == AMOUNT

    response = client.post(f"/api/treasury/checks/{issued.id}/clear/")

    assert response.status_code == 200, response.data
    issued.refresh_from_db()
    assert issued.status == Check.Status.CLEARED
    assert liability_account.fresh_balance() == 0
    assert bank_account.fresh_balance() == -AMOUNT
    movement = issued.settlement_movement
    assert (movement.from_account, movement.to_account) == (bank_account, liability_account)
    assert movement.created_by.username == "cheques"
    entry = {i.account_id: (i.debit, i.credit) for i in movement.journal_entry.items.all()}
    assert entry == {
        liability_account.account_id: (AMOUNT, 0),
        bank_account.account_id: (0, AMOUNT),
    }


def test_cashing_twice_moves_the_money_once(client, issued):
    client.post(f"/api/treasury/checks/{issued.id}/clear/")
    movements = TreasuryMovement.objects.count()

    response = client.post(f"/api/treasury/checks/{issued.id}/clear/")

    assert response.status_code == 400
    assert TreasuryMovement.objects.count() == movements


def test_issued_check_without_bank_account_is_not_cashed(client, issued):
    Check.objects.filter(pk=issued.pk).update(payment_account=None)

    response = client.post(f"/api/treasury/checks/{issued.id}/clear/")

    assert response.status_code == 400
    issued.refresh_from_db()
    assert issued.status == Check.Status.ISSUED


def test_clearing_a_received_check_moves_nothing(client, bank, bank_account):
    portfolio = _treasury_account(
        "Cheques en Cartera",
        "1.1.03.001",
        AccountType.ASSET,
        TreasuryAccount.Type.CHECK_PORTFOLIO,
    )
    check = CheckService.receive(
        bank_id=bank.id,
        check_number="R-0001",
        amount=AMOUNT,
        issue_date="2026-06-01",
        due_date="2026-07-01",
        portfolio_account=portfolio,
    )
    CheckService.deposit(check, bank_account)
    movements = TreasuryMovement.objects.count()

    response = client.post(f"/api/treasury/checks/{check.id}/clear/")

    assert response.status_code == 200
    assert response.data["status"] == Check.Status.CLEARED
    assert TreasuryMovement.objects.count() == movements
