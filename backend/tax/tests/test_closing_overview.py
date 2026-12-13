"""Resumen de cierre por ejercicio (ADR-0216): 12 meses, borradores y consultas constantes."""

from datetime import date
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounting.models import JournalEntry
from billing.models import Invoice
from core.models import User
from tax.models import AccountingPeriod, F29Declaration, TaxPeriod

URL = "/api/tax/accounting-periods/overview/?year={}"


def _entry(year, month, status=JournalEntry.State.DRAFT):
    return JournalEntry.objects.create(
        date=date(year, month, 10), description="Asiento", status=status
    )


def _invoice(year, month, number):
    return Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA,
        number=number,
        status=Invoice.Status.DRAFT,
        date=date(year, month, 10),
        total=Decimal("1190"),
        total_net=Decimal("1000"),
        total_tax=Decimal("190"),
    )


def _month(year, month):
    tax, _ = TaxPeriod.objects.get_or_create(year=year, month=month)
    AccountingPeriod.objects.update_or_create(year=year, month=month, defaults={"tax_period": tax})
    F29Declaration.objects.create(tax_period=tax)


def test_returns_twelve_months_with_nulls_for_missing_periods(api_client, db):
    _month(2026, 8)

    data = api_client.get(URL.format(2026)).json()

    assert [row["month"] for row in data] == list(range(1, 13))
    assert data[0]["tax"] is None
    assert data[0]["acct"] is None
    assert data[7]["tax"]["declaration_summary"] is not None
    assert data[7]["acct"]["status"] == "OPEN"


@pytest.mark.invalid_ledger("asiento publicado sin apuntes: solo se cuenta su estado")
def test_counts_drafts_per_month_and_year(api_client, db):
    _entry(2026, 8)
    _entry(2026, 8)
    _entry(2026, 8, status=JournalEntry.State.POSTED)
    _entry(2025, 8)
    _invoice(2026, 9, "1")

    data = api_client.get(URL.format(2026)).json()

    assert data[7]["draft_entries_count"] == 2
    assert data[7]["draft_invoices_count"] == 0
    assert data[8]["draft_invoices_count"] == 1
    assert data[8]["draft_entries_count"] == 0


def test_query_count_does_not_grow_with_periods(api_client, db):
    def count():
        with CaptureQueriesContext(connection) as ctx:
            assert api_client.get(URL.format(2026)).status_code == 200
        return len(ctx)

    _month(2026, 1)
    baseline = count()
    for month in range(2, 13):
        _month(2026, month)
        _entry(2026, month)

    assert count() == baseline


def test_year_is_required_and_bounded(api_client, db):
    assert api_client.get("/api/tax/accounting-periods/overview/").status_code == 400
    assert api_client.get(URL.format(1800)).status_code == 400


def test_requires_view_permission(db):
    client = APIClient()
    client.force_authenticate(user=User.objects.create_user("nadie", "n@test.com", "pass"))

    assert client.get(URL.format(2026)).status_code == 403
