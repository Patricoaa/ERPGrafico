"""``?ordering=`` de las listas: cada clave declarada se puede pedir en los dos sentidos (ADR-0158 §6)."""

from datetime import date

import pytest
from django.contrib.auth import get_user_model
from django.urls import resolve
from rest_framework.test import APIClient

LISTS = [
    "/api/treasury/terminal-sales/",
    "/api/treasury/terminal-sync-runs/",
    "/api/treasury/movements/",
    "/api/treasury/statement-lines/",
    "/api/accounting/entries/",
    "/api/accounting/rcv-documents/",
    "/api/accounting/rcv-imports/",
    "/api/billing/invoices/",
    "/api/production/orders/",
    "/api/inventory/counts/",
    "/api/inventory/documents/",
    "/api/core/users/",
    "/api/tax/fiscal-matches/",
]


@pytest.fixture
def client(db):
    c = APIClient()
    c.force_authenticate(
        user=get_user_model().objects.create_superuser(username="ordering", password="x")
    )
    return c


@pytest.mark.django_db
@pytest.mark.parametrize("url", LISTS)
def test_every_ordering_field_runs(client, url):
    view = resolve(url).func.cls
    fields = view.ordering_fields
    assert fields
    for field in fields:
        for ordering in (field, f"-{field},-id"):
            response = client.get(url, {"ordering": ordering})
            assert response.status_code == 200, (url, ordering, response.content[:300])


@pytest.mark.django_db
def test_users_sort_by_visible_name(client):
    User = get_user_model()
    User.objects.create_user(username="zeta", first_name="Ana", last_name="Pérez")
    User.objects.create_user(username="bruno")

    rows = client.get("/api/core/users/", {"ordering": "display_name,id"}).json()["results"]

    names = [r["username"] for r in rows if r["username"] in {"zeta", "bruno"}]
    assert names == ["zeta", "bruno"]


@pytest.mark.django_db
def test_journal_entries_sort_by_date(client):
    from accounting.models import JournalEntry

    older = JournalEntry.objects.create(date=date(2026, 1, 1), description="a")
    newer = JournalEntry.objects.create(date=date(2026, 2, 1), description="b")

    def ids(ordering):
        response = client.get("/api/accounting/entries/", {"ordering": ordering})
        return [r["id"] for r in response.json()["results"]]

    assert ids("date,id") == [older.id, newer.id]
    assert ids("-date,-id") == [newer.id, older.id]
