"""Saldos contabilizados materializados en Account (ADR-0115)."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import transaction
from rest_framework.test import APIClient

from accounting.balances import refresh_account_totals
from accounting.models import Account, AccountType, JournalEntry, JournalItem
from accounting.services import JournalEntryService


@pytest.fixture
def accounts(db):
    return {
        "a": Account.objects.create(code="1.1.01", name="Caja", account_type=AccountType.ASSET),
        "b": Account.objects.create(code="1.1.02", name="Banco", account_type=AccountType.ASSET),
    }


def _entry(status, items):
    entry = JournalEntry.objects.create(date=date(2026, 8, 1), description="t", status=JournalEntry.State.DRAFT)
    for account, debit, credit in items:
        JournalItem.objects.create(entry=entry, account=account, debit=Decimal(debit), credit=Decimal(credit))
    if status == JournalEntry.State.POSTED:
        difference = sum(Decimal(debit) - Decimal(credit) for _, debit, credit in items)
        if difference:
            JournalItem.objects.create(
                entry=entry, account=_counterpart(),
                debit=max(-difference, Decimal("0")), credit=max(difference, Decimal("0")),
            )
        JournalEntryService.post_entry(entry)
    return entry


def _counterpart():
    """Cuenta que cuadra los asientos publicados; ninguna prueba comprueba sus saldos."""
    return Account.objects.get_or_create(
        code="9.9.99", defaults={"name": "Contrapartida", "account_type": AccountType.ASSET}
    )[0]


def _totals(account):
    account.refresh_from_db()
    return account.posted_debit_total, account.posted_credit_total, account.posted_items_count


@pytest.mark.django_db
def test_publishing_an_entry_updates_both_accounts(accounts):
    _entry(JournalEntry.Status.POSTED, [(accounts["a"], 100, 0), (accounts["b"], 0, 100)])

    assert _totals(accounts["a"]) == (100, 0, 1)
    assert _totals(accounts["b"]) == (0, 100, 1)


@pytest.mark.django_db
def test_draft_entries_do_not_count(accounts):
    _entry(JournalEntry.Status.DRAFT, [(accounts["a"], 100, 0)])

    assert _totals(accounts["a"]) == (0, 0, 0)


@pytest.mark.django_db
def test_cancelling_a_posted_entry_removes_its_totals(accounts):
    entry = _entry(JournalEntry.Status.POSTED, [(accounts["a"], 100, 0)])
    entry.status = JournalEntry.Status.CANCELLED
    entry.save()

    assert _totals(accounts["a"]) == (0, 0, 0)


@pytest.mark.django_db
def test_posted_lines_cannot_change_so_totals_stay(accounts):
    entry = _entry(JournalEntry.Status.POSTED, [(accounts["a"], 100, 0)])
    before = _totals(accounts["a"])

    with pytest.raises(ValidationError), transaction.atomic():
        JournalItem.objects.create(entry=entry, account=accounts["a"], debit=Decimal("50"), credit=Decimal("0"))
    with pytest.raises(ValidationError), transaction.atomic():
        entry.items.all().delete()

    assert _totals(accounts["a"]) == before == (100, 0, 1)


@pytest.mark.django_db
def test_list_reports_materialized_totals_with_hierarchy(accounts):
    """La lista devuelve los saldos materializados aun con jerarquía (sin joins de suma)."""
    parent = Account.objects.create(code="1", name="Activo", account_type=AccountType.ASSET)
    leaf = Account.objects.create(code="1.1", name="Hijo", account_type=AccountType.ASSET, parent=parent)
    Account.objects.create(code="1.2", name="Hermano", account_type=AccountType.ASSET, parent=parent)
    _entry(JournalEntry.Status.POSTED, [(leaf, 100, 0)])

    user = get_user_model().objects.create_superuser("accts", "accts@test.com", "pass")
    client = APIClient(HTTP_HOST="localhost")
    client.force_authenticate(user=user)
    rows = {row["code"]: row for row in client.get("/api/accounting/accounts/").json()}

    assert Decimal(str(rows["1.1"]["debit_total"])) == Decimal("100")
    assert Decimal(str(rows["1.2"]["debit_total"])) == Decimal("0")


@pytest.mark.django_db
def test_full_recalculation_restores_drifted_totals(accounts):
    _entry(JournalEntry.Status.POSTED, [(accounts["a"], 100, 0)])
    Account.objects.filter(pk=accounts["a"].pk).update(posted_debit_total=999, posted_items_count=7)

    refresh_account_totals([accounts["a"].pk])

    assert _totals(accounts["a"]) == (100, 0, 1)


@pytest.mark.django_db
def test_transition_on_a_reloaded_entry_refreshes_totals(accounts):
    entry = _entry(JournalEntry.Status.POSTED, [(accounts["a"], 100, 0)])
    reloaded = JournalEntry.objects.get(pk=entry.pk)
    reloaded.status = JournalEntry.Status.REVERSAL
    reloaded.save()

    assert _totals(accounts["a"]) == (100, 0, 1)  # reversal still affects balances
    reloaded = JournalEntry.objects.get(pk=entry.pk)
    reloaded.status = JournalEntry.Status.CANCELLED
    reloaded.save()

    assert _totals(accounts["a"]) == (0, 0, 0)


@pytest.mark.django_db
def test_list_rolls_descendants_up_into_parents(accounts):
    """#655: a parent shows its subtree's totals, even when the list is filtered."""
    parent = Account.objects.create(code="1.1", name="Corrientes", account_type=AccountType.ASSET)
    accounts["a"].parent = parent
    accounts["a"].save()
    _entry(JournalEntry.Status.POSTED, [(accounts["a"], 100, 0), (accounts["b"], 0, 100)])

    user = get_user_model().objects.create_superuser("rollup", "r@example.com", "x")
    client = APIClient()
    client.force_authenticate(user)
    for query in ("", "?search=Corrientes"):
        data = client.get(f"/api/accounting/accounts/{query}").json()
        rows = data["results"] if isinstance(data, dict) else data
        row = next(r for r in rows if r["code"] == "1.1")
        assert (Decimal(row["debit_total"]), Decimal(row["credit_total"]), Decimal(row["balance"])) == (100, 0, 100)
