"""Reopening a fiscal year must cancel its closing and opening entries in their own dates (#728)."""

from datetime import date
from decimal import Decimal

import pytest
from django.db.models import Sum

from accounting.fiscal_year_service import FiscalYearClosingService
from accounting.models import (
    Account,
    AccountingSettings,
    AccountType,
    FiscalYear,
    JournalEntry,
    JournalItem,
)
from accounting.services import JournalEntryService
from core.models import User
from tax.models import AccountingPeriod

YEAR_START, YEAR_END = date(2025, 1, 1), date(2025, 12, 31)


@pytest.fixture
def closed_year(db):
    """2025 with one sale of 1000, all its periods closed and the fiscal year closed."""
    user = User.objects.create_superuser("closer", "closer@test.com", "x")

    def account(code, kind):
        return Account.objects.create(code=code, name=code, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.partner_current_year_earnings_account = account("3.4.01", AccountType.EQUITY)
    settings.partner_retained_earnings_account = account("3.4.02", AccountType.EQUITY)
    settings.save()
    cash = account("1.1.01.001", AccountType.ASSET)
    income = account("4.1.01", AccountType.INCOME)

    sale = JournalEntry.objects.create(date=date(2025, 12, 10), description="Venta")
    JournalItem.objects.create(entry=sale, account=cash, debit=Decimal("1000"), credit=0)
    JournalItem.objects.create(entry=sale, account=income, debit=0, credit=Decimal("1000"))
    JournalEntryService.post_entry(sale)
    for month in range(1, 13):
        _close_period(2025, month)

    FiscalYearClosingService.close_fiscal_year(2025, user)
    return user


def _close_period(year, month):
    period, _ = AccountingPeriod.objects.get_or_create(year=year, month=month)
    period.status = AccountingPeriod.Status.CLOSED
    period.save()


def _balance(code, end, start=date(2000, 1, 1)):
    totals = JournalItem.objects.filter(
        account__code=code,
        entry__status__in=JournalEntry.balance_affecting_statuses(),
        entry__date__range=(start, end),
    ).aggregate(debit=Sum("debit"), credit=Sum("credit"))
    return (totals["debit"] or 0) - (totals["credit"] or 0)


def _assert_year_restored():
    assert _balance("4.1.01", YEAR_END, YEAR_START) == -1000
    assert _balance("3.4.01", YEAR_END) == 0
    assert _balance("1.1.01.001", date(2027, 12, 31)) == 1000


def test_reopening_restores_the_year_and_closing_again_gives_the_same_result(closed_year):
    FiscalYearClosingService.reopen_fiscal_year(2025, closed_year)

    _assert_year_restored()

    for month in range(1, 13):
        _close_period(2025, month)
    fiscal_year = FiscalYearClosingService.close_fiscal_year(2025, closed_year)
    assert fiscal_year.net_result == Decimal("1000")


def test_reopening_does_not_depend_on_the_current_month_being_open(closed_year):
    today = date.today()
    _close_period(today.year, today.month)

    FiscalYearClosingService.reopen_fiscal_year(2025, closed_year)

    _assert_year_restored()


def test_reopening_reverses_entries_left_closed_by_a_period_reclose(closed_year):
    # Reopening and closing December again turns the closing entry from POSTED into CLOSED
    december = AccountingPeriod.objects.get(year=2025, month=12)
    december.status = AccountingPeriod.Status.OPEN
    december.save()
    _close_period(2025, 12)

    FiscalYearClosingService.reopen_fiscal_year(2025, closed_year)

    _assert_year_restored()


def test_closing_does_not_duplicate_the_balance_sheet(closed_year):
    assert _balance("1.1.01.001", date(2027, 12, 31)) == 1000
    assert Account.objects.get(code="1.1.01.001").balance == Decimal("1000")
    assert FiscalYear.objects.get(year=2025).opening_entry is None


def test_reopening_removes_an_opening_entry_generated_before_729(closed_year):
    opening = JournalEntry(date=date(2026, 1, 1), description="Asiento de Apertura 2026")
    opening.is_manual = False
    opening.save()
    for code, debit, credit in (("1.1.01.001", 1000, 0), ("3.4.02", 0, 1000)):
        JournalItem.objects.create(
            entry=opening, account=Account.objects.get(code=code), debit=debit, credit=credit
        )
    JournalEntryService.post_entry(opening)
    FiscalYear.objects.filter(year=2025).update(opening_entry=opening)
    assert _balance("1.1.01.001", date(2027, 12, 31)) == 2000

    FiscalYearClosingService.reopen_fiscal_year(2025, closed_year)

    _assert_year_restored()
