"""Castigo de la deuda de un contacto y su recuperación: el asiento que dejan."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from contacts.models import Contact
from contacts.services import ContactService
from core.tests.posting_spy import posted_by_service  # noqa: F401
from sales.models import SaleOrder
from treasury.models import TreasuryAccount, TreasuryMovement

pytestmark = pytest.mark.django_db


def _account(code, kind=AccountType.ASSET):
    return Account.objects.create(name=f"Cuenta {code}", code=code, account_type=kind)


@pytest.fixture
def accounts():
    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = _account("1.1.02.901")
    settings.default_uncollectible_expense_account = _account("5.2.901", AccountType.EXPENSE)
    settings.save()
    cash_group = _account(Account.CASH_GROUP_CODE)
    ledger = Account.objects.create(
        name="Banco", code="1.1.01.901", account_type=AccountType.ASSET, parent=cash_group
    )
    bank = TreasuryAccount.objects.create(name="Banco", account_type="BANK", account=ledger)
    return settings.default_receivable_account, settings.default_uncollectible_expense_account, bank


@pytest.fixture
def debtor():
    contact = Contact.objects.create(name="Deudora", tax_id="11111111-1")
    SaleOrder.objects.create(customer=contact, status=SaleOrder.Status.CONFIRMED, total=Decimal("1000"))
    return contact


def lines(entry):
    return {(item.account_id, item.debit, item.credit) for item in entry.items.all()}


def test_write_off_posts_a_balanced_entry(accounts, debtor, posted_by_service):  # noqa: F811
    receivable, expense, _bank = accounts

    total, entry = ContactService.write_off_debt(debtor)

    assert total == Decimal("1000")
    assert posted_by_service == [entry.pk]
    assert entry.status == JournalEntry.Status.POSTED
    assert lines(entry) == {(expense.id, Decimal("1000"), 0), (receivable.id, 0, Decimal("1000"))}
    assert TreasuryMovement.objects.get(journal_entry=entry).amount == Decimal("1000")
    debtor.refresh_from_db()
    assert debtor.credit_blocked is True


def test_recovery_posts_a_balanced_entry(accounts, debtor, posted_by_service):  # noqa: F811
    _receivable, expense, bank = accounts
    ContactService.write_off_debt(debtor)

    entry = ContactService.recover_written_off_debt(debtor, Decimal("400"))

    assert posted_by_service[-1] == entry.pk
    assert entry.status == JournalEntry.Status.POSTED
    assert lines(entry) == {(bank.account_id, Decimal("400"), 0), (expense.id, 0, Decimal("400"))}


@pytest.mark.parametrize("amount", ["-400", "0", "NaN", "Infinity"])
def test_recovery_rejects_an_amount_that_is_not_positive(accounts, debtor, amount):
    ContactService.write_off_debt(debtor)
    entries = JournalEntry.objects.count()

    with pytest.raises(ValidationError):
        ContactService.recover_written_off_debt(debtor, Decimal(amount))

    assert JournalEntry.objects.count() == entries


def test_recovery_needs_a_previous_write_off(accounts, debtor):
    entries = JournalEntry.objects.count()

    with pytest.raises(ValidationError, match="supera"):
        ContactService.recover_written_off_debt(debtor, Decimal("1"))

    assert JournalEntry.objects.count() == entries


def test_recovery_cannot_exceed_what_is_still_written_off(accounts, debtor):
    ContactService.write_off_debt(debtor)
    ContactService.recover_written_off_debt(debtor, Decimal("400"))

    with pytest.raises(ValidationError, match="supera"):
        ContactService.recover_written_off_debt(debtor, Decimal("601"))

    ContactService.recover_written_off_debt(debtor, Decimal("600"))
