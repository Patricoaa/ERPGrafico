"""Fixture para comprobar que un camino publica sus asientos con post_entry (#487)."""

import pytest

from accounting.services import JournalEntryService


@pytest.fixture
def posted_by_service(monkeypatch):
    """Los ids de los asientos que pasaron por `post_entry` durante el test."""
    posted: list[int] = []
    original = JournalEntryService.post_entry

    def spy(entry):
        result = original(entry)
        posted.append(entry.pk)
        return result

    monkeypatch.setattr(JournalEntryService, "post_entry", spy)
    return posted
