"""`post_entry` no publica lo que G60 prohíbe (#600)."""

import pytest
from django.core.exceptions import ValidationError

from accounting.models import Account, AccountType, JournalEntry, JournalItem
from accounting.services import JournalEntryService


@pytest.mark.django_db
@pytest.mark.parametrize("lines", [0, 1])
def test_post_entry_requires_two_lines(lines):
    account = Account.objects.create(name="Caja", code="1.1.01.777", account_type=AccountType.ASSET)
    entry = JournalEntry.objects.create(description="incompleto")
    for _ in range(lines):
        JournalItem.objects.create(entry=entry, account=account)  # 0/0: cuadra, pero no es un asiento

    with pytest.raises(ValidationError, match="al menos dos apuntes"):
        JournalEntryService.post_entry(entry)

    entry.refresh_from_db()
    assert entry.status == JournalEntry.Status.DRAFT
