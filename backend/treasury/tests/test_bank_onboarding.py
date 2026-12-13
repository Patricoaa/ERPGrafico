"""Alta atómica de banco con cuentas y tarjetas (ADR-0213)."""

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from accounting.models import Account, AccountType
from treasury.models import Bank, PaymentMethod, TreasuryAccount

URL = "/api/treasury/banks/onboard/"


@pytest.fixture
def payload(db):
    Account.objects.get_or_create(
        code=Account.CASH_GROUP_CODE,
        defaults={"name": "Efectivo y Equivalentes", "account_type": AccountType.ASSET},
    )
    cash = Account.objects.create(
        name="Banco", code=f"{Account.CASH_GROUP_CODE}.900", account_type=AccountType.ASSET
    )
    debt = Account.objects.create(
        name="Tarjeta", code="2.1.09.900", account_type=AccountType.LIABILITY
    )
    return {
        "name": "Banco Alta",
        "accounts": [
            {
                "name": "Corriente",
                "account_number": "123",
                "account": cash.id,
                "tenders": ["TRANSFER"],
            }
        ],
        "cards": [
            {"name": "Visa", "card_number": "4111", "account": debt.id, "credit_limit": "1000"}
        ],
    }


def _client(*codenames):
    user = get_user_model().objects.create_user(username="alta", password="x")
    user.user_permissions.set(Permission.objects.filter(codename__in=codenames))
    client = APIClient()
    client.force_authenticate(user)
    return client


def _allowed():
    return _client("add_bank", "add_treasuryaccount")


@pytest.mark.django_db
def test_onboard_creates_bank_accounts_and_cards(payload):
    res = _allowed().post(URL, payload, format="json")

    assert res.status_code == 201, res.data
    accounts = TreasuryAccount.objects.filter(bank_id=res.data["id"])
    assert {a.account_type for a in accounts} == {"CHECKING", "CREDIT_CARD"}
    assert sorted(
        PaymentMethod.objects.filter(treasury_account__in=accounts).values_list(
            "method_type", flat=True
        )
    ) == ["CREDIT_CARD", "TRANSFER"]


@pytest.mark.django_db
def test_onboard_bank_alone(payload):
    res = _allowed().post(URL, {"name": "Solo Banco"}, format="json")

    assert res.status_code == 201, res.data
    assert not TreasuryAccount.objects.exists()


@pytest.mark.django_db
def test_onboard_leaves_nothing_when_one_item_fails(payload):
    # La tarjeta repite la cuenta contable de la corriente: el modelo la rechaza.
    payload["cards"][0]["account"] = payload["accounts"][0]["account"]

    res = _allowed().post(URL, payload, format="json")

    assert res.status_code == 400
    assert res.data["detail"].startswith("Visa: ")
    assert not Bank.objects.filter(name="Banco Alta").exists()
    assert not TreasuryAccount.objects.exists()
    assert not PaymentMethod.objects.exists()


@pytest.mark.django_db
def test_onboard_requires_both_permissions(payload):
    res = _client("add_bank").post(URL, payload, format="json")

    assert res.status_code == 403
    assert not Bank.objects.exists()
