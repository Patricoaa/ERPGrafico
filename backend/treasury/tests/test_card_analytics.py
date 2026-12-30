"""La analítica de tarjetas mide los estados de cuenta que muestra la lista (ADR-0249)."""

from datetime import datetime, timedelta
from decimal import Decimal
from zoneinfo import ZoneInfo

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountType
from treasury.models import Bank, CreditCardStatement, TreasuryAccount

URL = "/api/treasury/card-statements/analytics/"


@pytest.fixture
def client(db):
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser("tc", password="x"))
    return client


@pytest.fixture
def env(db):
    today = timezone.localdate()

    def card(n):
        bank = Bank.objects.create(name=f"Banco {n}", code=f"B{n}")
        account = Account.objects.create(
            name=f"TC {n}", code=f"2.1.09.00{n}", account_type=AccountType.LIABILITY
        )
        return TreasuryAccount.objects.create(
            name=f"TC {n}",
            account=account,
            bank=bank,
            account_type=TreasuryAccount.Type.CREDIT_CARD,
            card_number=f"411111111111111{n}",
        )

    def statement(card_account, amount, status, days_ago):
        cut_off = today - timedelta(days=days_ago)
        return CreditCardStatement.objects.create(
            card_account=card_account,
            period_year=cut_off.year,
            period_month=cut_off.month,
            cut_off_date=cut_off,
            due_date=cut_off + timedelta(days=10),
            billed_amount=Decimal(amount),
            status=status,
        )

    a, b = card(1), card(2)
    return {
        "bank": b.bank_id,
        "card": b.id,
        "since": today - timedelta(days=20),
        "old": statement(a, "1000", CreditCardStatement.Status.OVERDUE, 100),
        "new": statement(b, "2500", CreditCardStatement.Status.OPEN, 5),
        "ancient": statement(a, "7000", CreditCardStatement.Status.PAID, 1500),
    }


def billed(client, query=""):
    response = client.get(f"{URL}?months=24{query}")
    assert response.status_code == 200
    return Decimal(response.json()["summary"]["total_billed"])


def test_without_filters_covers_the_window(client, env):
    assert billed(client) == 3500


@pytest.mark.parametrize(
    ("query", "total"),
    [
        ("&bank={bank}", 2500),
        ("&card_account={card}", 2500),
        ("&status=OVERDUE", 1000),
        ("&cutoff_from={since}", 2500),
        ("&search=2500", 2500),
        ("&search={folio}", 1000),
        # Explicit dates replace the rolling window.
        ("&cutoff_to={since}", 8000),
    ],
)
def test_applies_the_list_filters(client, env, query, total):
    assert billed(client, query.format(**env, folio=env["old"].display_id)) == total


def test_utilization_follows_the_bank_only(client, env):
    data = client.get(f"{URL}?bank={env['bank']}&status=OVERDUE").json()
    assert [row["card_account_id"] for row in data["credit_utilization"]] == [env["card"]]


def test_paid_on_the_due_date_at_night_is_not_late(client, env):
    """A las 23:30 en Chile ya es mañana en UTC: no cuenta como un día de atraso (ADR-0272)."""
    statement = env["old"]
    due = statement.due_date
    statement.status = CreditCardStatement.Status.PAID
    statement.paid_at = datetime(
        due.year, due.month, due.day, 23, 30, tzinfo=ZoneInfo("America/Santiago")
    )
    statement.save()

    rows = client.get(f"{URL}?months=24&granularity=day").json()["payment_performance"]
    row = next(r for r in rows if r["due_date"] == due.isoformat())
    assert (row["paid_at"], row["days_late"]) == (due.isoformat(), None)
