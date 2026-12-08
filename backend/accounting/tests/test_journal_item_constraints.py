"""La base rechaza un apunte inválido, también por los caminos que no ejecutan validadores (#561)."""

import pytest
from django.db import IntegrityError, transaction

from accounting.models import Account, AccountType, JournalEntry, JournalItem

pytestmark = pytest.mark.django_db

INVALID = {"debe-negativo": (-100, 0), "haber-negativo": (0, -100), "ambos-lados": (50, 50)}


@pytest.fixture
def entry():
    return JournalEntry.objects.create(description="prueba", status=JournalEntry.Status.DRAFT)


@pytest.fixture
def account():
    return Account.objects.create(code="1.9.01", name="Pruebas", account_type=AccountType.ASSET)


@pytest.mark.parametrize("debit, credit", INVALID.values(), ids=INVALID.keys())
def test_bulk_create_cannot_insert_an_invalid_line(entry, account, debit, credit):
    with pytest.raises(IntegrityError), transaction.atomic():
        JournalItem.objects.bulk_create([JournalItem(entry=entry, account=account, debit=debit, credit=credit)])


@pytest.mark.parametrize("debit, credit", INVALID.values(), ids=INVALID.keys())
def test_update_cannot_make_a_line_invalid(entry, account, debit, credit):
    item = JournalItem.objects.create(entry=entry, account=account, debit=100, credit=0)

    with pytest.raises(IntegrityError), transaction.atomic():
        JournalItem.objects.filter(pk=item.pk).update(debit=debit, credit=credit)


@pytest.mark.parametrize("debit, credit", [(100, 0), (0, 100), (0, 0)])
def test_valid_lines_are_accepted(entry, account, debit, credit):
    JournalItem.objects.bulk_create([JournalItem(entry=entry, account=account, debit=debit, credit=credit)])
    assert entry.items.count() == 1
