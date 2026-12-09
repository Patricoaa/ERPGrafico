"""Los procesos que antes borraban un asiento ahora lo anulan y conservan su número (ADR-0187)."""

from datetime import date
from decimal import Decimal
from unittest.mock import patch

import pytest

from accounting.fiscal_year_service import FiscalYearClosingService
from accounting.models import (
    Account,
    AccountingSettings,
    AccountType,
    JournalEntry,
    JournalEntrySequence,
    JournalItem,
)
from accounting.services import JournalEntryService
from tax.models import AccountingPeriod
from treasury.matching_service import MatchingService
from treasury.models import (
    BankStatement,
    BankStatementLine,
    ReconciliationMatch,
    TreasuryAccount,
    TreasuryMovement,
)
from treasury.services import TreasuryService

pytestmark = pytest.mark.django_db


def draft():
    return JournalEntry.objects.create(description="borrador")


def assert_voided(entry):
    entry.refresh_from_db()
    assert entry.status == JournalEntry.Status.CANCELLED


@pytest.fixture
def bank():
    cash_group = Account.objects.create(
        code=Account.CASH_GROUP_CODE, name="Efectivo", account_type=AccountType.ASSET
    )
    ledger = Account.objects.create(
        code="1.1.01.901", name="Banco", account_type=AccountType.ASSET, parent=cash_group
    )
    return TreasuryAccount.objects.create(name="Banco", account_type="BANK", account=ledger)


@pytest.mark.parametrize(
    "operation",
    [
        lambda movement: TreasuryService.cancel_movement(movement),
        lambda movement: TreasuryService.annul_movement(movement, reason="error de ingreso"),
    ],
    ids=["cancelar", "anular"],
)
def test_a_movement_with_a_draft_entry_voids_it(operation):
    entry = draft()
    movement = TreasuryMovement.objects.create(
        movement_type="ADJUSTMENT", amount=Decimal("100"), journal_entry=entry
    )

    operation(movement)

    movement.refresh_from_db()
    assert (movement.status, movement.journal_entry_id) == (TreasuryMovement.MovementStatus.CANCELLED, None)
    assert_voided(entry)


def test_undoing_a_match_voids_its_draft_difference_entry(bank, django_user_model):
    statement = BankStatement.objects.create(
        treasury_account=bank,
        statement_date=date(2026, 1, 31),
        opening_balance=0,
        closing_balance=0,
        imported_by=django_user_model.objects.create_user(username="conciliadora", password="x"),
    )
    entry = draft()
    match = ReconciliationMatch.objects.create(treasury_account=bank, difference_journal_entry=entry)
    line = BankStatementLine.objects.create(
        statement=statement,
        line_number=1,
        transaction_date=date(2026, 1, 15),
        description="abono",
        credit=100,
        balance=100,
        reconciliation_match=match,
    )

    MatchingService.unmatch(line.id)

    assert_voided(entry)
    assert not ReconciliationMatch.objects.filter(difference_journal_entry=entry).exists()


def test_closing_a_year_without_results_does_not_spend_a_number(django_user_model):
    user = django_user_model.objects.create_user(username="cierre", password="x")
    cash = Account.objects.create(code="1.1", name="Caja", account_type=AccountType.ASSET)
    capital = Account.objects.create(code="3.1", name="Capital", account_type=AccountType.EQUITY)
    settings = AccountingSettings.get_solo()
    settings.partner_current_year_earnings_account = Account.objects.create(
        code="3.4.01", name="Utilidad", account_type=AccountType.EQUITY
    )
    settings.partner_retained_earnings_account = Account.objects.create(
        code="3.4.02", name="Acumulados", account_type=AccountType.EQUITY
    )
    settings.save()
    AccountingPeriod.objects.create(year=2026, month=12)
    AccountingPeriod.objects.create(year=2027, month=1)
    entry = JournalEntry.objects.create(date=date(2026, 12, 15), description="Aporte")
    JournalItem.objects.create(entry=entry, account=cash, debit=100, credit=0)
    JournalItem.objects.create(entry=entry, account=capital, debit=0, credit=100)
    JournalEntryService.post_entry(entry)

    with patch.object(FiscalYearClosingService, "_run_preclosing_validations", return_value={}):
        fiscal_year = FiscalYearClosingService.close_fiscal_year(2026, user)

    assert fiscal_year.closing_entry is None
    numbers = sorted(int(n) for n in JournalEntry.objects.values_list("number", flat=True))
    assert numbers == list(range(1, JournalEntrySequence.objects.get().last_number + 1))
