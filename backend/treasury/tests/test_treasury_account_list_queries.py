"""#583: the treasury account and credit line lists queried balances and relations row by row."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounting.models import Account, AccountType
from treasury.models import (
    Bank,
    CardPendingCharge,
    CreditLine,
    PaymentMethod,
    TreasuryAccount,
    TreasuryMovement,
)

from .helpers import make_terminal_provider

pytestmark = pytest.mark.ci_gate


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser(username="viewer", password="x"))
    return client


def _account(number: int, kind: str, **extra) -> TreasuryAccount:
    is_card = kind == TreasuryAccount.Type.CREDIT_CARD  # a card is debt: liability ledger account
    ledger = Account.objects.create(
        name=f"Cuenta {number}",
        code=f"{'2.1.01' if is_card else '1.1.01'}.{500 + number}",
        account_type=AccountType.LIABILITY if is_card else AccountType.ASSET,
    )
    return TreasuryAccount.objects.create(name=f"Cuenta {number}", account_type=kind, account=ledger, **extra)


def _make_accounts(index: int) -> None:
    """A checking account with a drawn credit line and a terminal provider, and a credit card with charges."""
    bank = Bank.objects.create(name=f"Banco {index}", code=f"B{index}")
    checking = _account(index * 2, TreasuryAccount.Type.CHECKING, bank=bank, account_number=f"{index}")
    PaymentMethod.objects.create(name=f"Transferencia {index}", method_type="TRANSFER", treasury_account=checking)
    provider = make_terminal_provider(name=f"Proveedor {index}")
    provider.bank_treasury_account = checking
    provider.save()
    line = CreditLine.objects.create(
        treasury_account=checking, code=f"L-{index}", currency="CLP", credit_limit=Decimal("1000"),
        interest_rate=Decimal("1"), rate_basis="MONTHLY", valid_from=date(2026, 1, 1),
        valid_until=date(2028, 1, 1), status="ACTIVE",
    )
    for kind, amount in (("CREDIT_LINE_DRAW", "300"), ("CREDIT_LINE_REPAY", "100")):
        TreasuryMovement.objects.create(
            movement_type=kind, amount=Decimal(amount), to_account=checking, credit_line=line
        )
    card = _account(
        index * 2 + 1, TreasuryAccount.Type.CREDIT_CARD, bank=bank, account_number=f"9{index}",
        credit_limit=Decimal("5000"), card_number=f"400000000000{index}",
    )
    PaymentMethod.objects.create(name=f"Tarjeta {index}", method_type="CREDIT_CARD", treasury_account=card)
    CardPendingCharge.objects.create(card_account=card, amount=Decimal("250"), charge_type="FEE", date=date.today())


def _list(api, url: str) -> tuple[int, list]:
    with CaptureQueriesContext(connection) as captured:
        response = api.get(url, {"page_size": 50})
    assert response.status_code == 200
    return len(captured), response.data["results"]


@pytest.mark.parametrize(
    ("url", "per_index"), [("/api/treasury/accounts/", 2), ("/api/treasury/credit-lines/", 1)]
)
def test_list_query_count_does_not_grow_with_rows(api, url, per_index):
    _make_accounts(1)
    _list(api, url)  # first-request-only queries
    one, rows = _list(api, url)
    before = len(rows)

    for index in range(2, 6):
        _make_accounts(index)
    many, rows = _list(api, url)

    assert len(rows) >= before + 4 * per_index
    assert many <= one


def test_list_figures_match_the_models(api):
    _make_accounts(1)

    rows = {row["id"]: row for row in _list(api, "/api/treasury/accounts/")[1]}

    for account in TreasuryAccount.objects.filter(pk__in=rows):
        row = rows[account.pk]
        assert Decimal(row["available_liquidity"]) == account.available_liquidity
        expected = account.available_credit
        assert row["available_credit"] == (None if expected is None else float(expected))
    (line,) = _list(api, "/api/treasury/credit-lines/")[1]
    assert Decimal(line["used_amount"]) == CreditLine.objects.get().used_amount == Decimal("200")
    assert Decimal(line["available_amount"]) == Decimal("800")


def test_dashboard_stats_add_up_bank_and_cash(api):
    """The endpoint asked for an account type that does not exist and always answered 500."""
    _make_accounts(1)

    response = api.get("/api/treasury/dashboard/stats/")

    assert response.status_code == 200
    bank = TreasuryAccount.objects.get(account_type=TreasuryAccount.Type.CHECKING)
    assert response.data["bank_total"] == bank.current_balance
    assert response.data["total_available"] == response.data["bank_total"] + response.data["cash_total"]
