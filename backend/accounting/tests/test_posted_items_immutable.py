"""Los apuntes de un asiento que afecta saldos no cambian (G62, accounting/immutability.py)."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import transaction

from accounting.models import Account, AccountType, JournalEntry, JournalItem
from accounting.services import JournalEntryService
from accounting.tests.entries import post_balanced

pytestmark = pytest.mark.django_db

LOCKED = "sus apuntes no cambian"


@pytest.fixture
def account():
    return Account.objects.create(name="Caja", code="1.1.01.777", account_type=AccountType.ASSET)


def _draft(**kwargs) -> JournalEntry:
    return JournalEntry.objects.create(description="inmutable", **kwargs)


def _posted(**kwargs) -> JournalEntry:
    return post_balanced(_draft(**kwargs))


def _rejected(action) -> None:
    # El borrado de Django deja la transacción marcada al fallar: se aísla en un punto de retorno.
    with pytest.raises(ValidationError, match=LOCKED):
        with transaction.atomic():
            action()


def _lines(entry):
    return list(entry.items.order_by("id").values_list("account_id", "debit", "credit", "label"))


@pytest.mark.parametrize("status", JournalEntry.balance_affecting_statuses())
def test_lines_of_an_entry_that_affects_balances_are_locked(account, status):
    entry = _posted()
    JournalEntry.objects.filter(pk=entry.pk).update(status=status)
    item = entry.items.first()
    before = _lines(entry)

    def edit():
        item.label = "otra"
        item.save()

    _rejected(lambda: JournalItem.objects.create(entry=entry, account=account, debit=Decimal("5")))
    _rejected(edit)
    _rejected(item.delete)
    _rejected(lambda: entry.items.all().delete())
    assert _lines(entry) == before


def test_status_is_read_from_the_database_not_from_memory(account):
    entry = _draft()
    stale = JournalEntry.objects.get(pk=entry.pk)  # sigue diciendo DRAFT
    post_balanced(entry)

    _rejected(lambda: JournalItem.objects.create(entry=stale, account=account, debit=Decimal("5")))


def test_a_line_cannot_leave_a_posted_entry():
    posted, draft = _posted(), _draft()
    item = posted.items.first()

    def move():
        item.entry = draft
        item.save()

    _rejected(move)
    assert posted.items.count() == 2


def test_a_line_cannot_enter_a_posted_entry(account):
    posted, draft = _posted(), _draft()
    item = JournalItem.objects.create(entry=draft, account=account, debit=Decimal("5"))

    def move():
        item.entry = posted
        item.save()

    _rejected(move)
    assert posted.items.count() == 2


def test_discard_refuses_a_posted_entry():
    entry = _posted()
    _rejected(lambda: JournalEntryService.discard(entry))
    assert entry.items.count() == 2


def test_draft_lines_are_free(account):
    entry = _draft()
    item = JournalItem.objects.create(entry=entry, account=account, debit=Decimal("5"))
    item.debit = Decimal("7")
    item.save()
    item.delete()
    JournalItem.objects.create(entry=entry, account=account, debit=Decimal("5"))
    JournalEntryService.discard(entry)
    assert not JournalEntry.objects.filter(pk=entry.pk).exists()


def test_void_and_reverse_still_work():
    voided = JournalEntryService.void(_posted())
    assert voided.status == JournalEntry.Status.CANCELLED

    reversal = JournalEntryService.reverse_entry(_posted(is_manual=True))
    assert reversal.status == JournalEntry.Status.REVERSAL
    assert reversal.items.count() == 2
