from datetime import date
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from accounting.fiscal_year_service import FiscalYearClosingService
from accounting.models import (
    Account,
    AccountingSettings,
    AccountType,
    JournalEntry,
    JournalItem,
)
from accounting.services import JournalEntryService
from core.models import PeriodReopenLog, User
from tax.models import AccountingPeriod, TaxPeriod
from tax.services import AccountingPeriodService, TaxPeriodService


@pytest.fixture
def user(db):
    return User.objects.create_superuser("reopener", "reopener@test.com", "x")


def _close_month(year, month):
    tax, _ = TaxPeriod.objects.update_or_create(
        year=year, month=month, defaults={"status": TaxPeriod.Status.CLOSED}
    )
    period, _ = AccountingPeriod.objects.get_or_create(year=year, month=month)
    period.tax_period = tax
    period.status = AccountingPeriod.Status.CLOSED
    period.save()
    return period


def test_closed_month_reopens_accounting_first_then_tax(user):
    period = _close_month(2025, 3)

    with pytest.raises(ValidationError):
        TaxPeriodService.reopen_period(2025, 3, user)

    AccountingPeriodService.reopen_period(2025, 3, user)
    TaxPeriodService.reopen_period(2025, 3, user)

    period.refresh_from_db()
    assert period.status == AccountingPeriod.Status.OPEN
    assert TaxPeriod.objects.get(year=2025, month=3).status == TaxPeriod.Status.OPEN


def test_reopening_fiscal_year_unlocks_its_periods_and_entries(user):
    result = Account.objects.create(
        code="3.4.01", name="Resultado", account_type=AccountType.EQUITY
    )
    retained = Account.objects.create(
        code="3.4.02", name="Acumulados", account_type=AccountType.EQUITY
    )
    cash = Account.objects.create(code="1.1.01.001", name="Caja", account_type=AccountType.ASSET)
    income = Account.objects.create(code="4.1.01", name="Ventas", account_type=AccountType.INCOME)
    settings = AccountingSettings.get_solo()
    settings.partner_current_year_earnings_account = result
    settings.partner_retained_earnings_account = retained
    settings.save()

    sale = JournalEntry.objects.create(date=date(2025, 12, 10), description="Venta")
    JournalItem.objects.create(entry=sale, account=cash, debit=Decimal("1000"), credit=0)
    JournalItem.objects.create(entry=sale, account=income, debit=0, credit=Decimal("1000"))
    JournalEntryService.post_entry(sale)
    for month in range(1, 13):
        _close_month(2025, month)

    FiscalYearClosingService.close_fiscal_year(2025, user)
    FiscalYearClosingService.reopen_fiscal_year(2025, user)

    december = AccountingPeriod.objects.get(year=2025, month=12)
    sale.refresh_from_db()
    assert december.status == AccountingPeriod.Status.OPEN
    assert (sale.status, sale.period_closed) == (JournalEntry.Status.POSTED, False)
    assert PeriodReopenLog.objects.filter(year=2025, month=12).exists()
