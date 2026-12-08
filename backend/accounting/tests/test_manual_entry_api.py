"""Alta y edición manual de asientos por la API: el servidor valida las líneas y fija el estado (#561)."""

import uuid

import pytest
from rest_framework.test import APIClient

from accounting.models import Account, AccountType, JournalEntry

pytestmark = pytest.mark.django_db

URL = "/api/accounting/entries/"


@pytest.fixture
def client(django_user_model):
    api = APIClient()
    api.force_authenticate(django_user_model.objects.create_superuser("contadora", "c@example.invalid", "x"))
    return api


@pytest.fixture
def accounts():
    return [
        Account.objects.create(code=f"1.9.0{n}", name=f"Cuenta {n}", account_type=AccountType.ASSET)
        for n in (1, 2)
    ]


@pytest.fixture
def payload(accounts):
    """La forma que envía el formulario web."""
    debit, credit = accounts
    return {
        "date": "2026-01-15",
        "description": "Ajuste manual",
        "is_manual": True,
        "items": [
            {"account": str(debit.id), "partner": None, "label": "d", "debit": 500, "credit": 0},
            {"account": str(credit.id), "partner": None, "label": "h", "debit": 0, "credit": 500},
        ],
    }


def create(client, data):
    return client.post(URL, data, format="json", HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()))


def lines(entry):
    return sorted((int(item.debit), int(item.credit)) for item in entry.items.all())


def test_creates_a_draft_with_its_lines(client, payload):
    response = create(client, payload)

    assert response.status_code == 201, response.data
    entry = JournalEntry.objects.get(pk=response.data["id"])
    assert (entry.status, entry.is_manual) == ("DRAFT", True)
    assert lines(entry) == [(0, 500), (500, 0)]


def test_the_client_cannot_set_status_origin_or_source(client, payload):
    payload.update(status="POSTED", is_manual=False, source_object_id=99)

    response = create(client, payload)

    assert response.status_code == 201, response.data
    entry = JournalEntry.objects.get(pk=response.data["id"])
    assert (entry.status, entry.is_manual, entry.source_object_id) == ("DRAFT", True, None)


@pytest.mark.parametrize(
    "bad_line",
    [
        {"debit": -500},
        {"credit": -500},
        {"debit": 500, "credit": 500},
        {"debit": "10.5"},
        {"account": ""},
        {"account": 999999},
    ],
    ids=["debe-negativo", "haber-negativo", "ambos-lados", "decimales", "sin-cuenta", "cuenta-inexistente"],
)
def test_rejects_an_invalid_line_without_saving_anything(client, payload, bad_line):
    payload["items"][0].update(bad_line)

    response = create(client, payload)

    assert response.status_code == 400, response.data
    assert not JournalEntry.objects.exists()


def test_rejects_an_account_with_subaccounts(client, payload, accounts):
    parent = accounts[0]
    Account.objects.create(code="1.9.01.01", name="Hija", account_type=AccountType.ASSET, parent=parent)

    response = create(client, payload)

    assert response.status_code == 400, response.data
    assert "subcuentas" in str(response.data)
    assert not JournalEntry.objects.exists()


def test_update_rejects_invalid_lines_and_keeps_the_previous_ones(client, payload):
    entry_id = create(client, payload).data["id"]
    payload["items"][0]["debit"] = -500
    payload["items"][1]["credit"] = -500

    response = client.patch(f"{URL}{entry_id}/", payload, format="json")

    assert response.status_code == 400, response.data
    assert lines(JournalEntry.objects.get(pk=entry_id)) == [(0, 500), (500, 0)]


def test_update_replaces_lines_and_ignores_status_and_origin(client, payload):
    entry_id = create(client, payload).data["id"]
    payload["items"][0]["debit"] = 700
    payload["items"][1]["credit"] = 700

    response = client.patch(
        f"{URL}{entry_id}/", {**payload, "status": "POSTED", "is_manual": False}, format="json"
    )

    assert response.status_code == 200, response.data
    entry = JournalEntry.objects.get(pk=entry_id)
    assert (entry.status, entry.is_manual) == ("DRAFT", True)
    assert lines(entry) == [(0, 700), (700, 0)]


def test_update_without_items_keeps_the_lines(client, payload):
    entry_id = create(client, payload).data["id"]

    response = client.patch(f"{URL}{entry_id}/", {"description": "Otra glosa"}, format="json")

    assert response.status_code == 200, response.data
    entry = JournalEntry.objects.get(pk=entry_id)
    assert entry.description == "Otra glosa"
    assert lines(entry) == [(0, 500), (500, 0)]


def test_update_rejects_a_line_without_account(client, payload):
    """En un PATCH, DRF no exige los campos obligatorios de las líneas anidadas."""
    entry_id = create(client, payload).data["id"]
    del payload["items"][0]["account"]

    response = client.patch(f"{URL}{entry_id}/", payload, format="json")

    assert response.status_code == 400, response.data
    assert lines(JournalEntry.objects.get(pk=entry_id)) == [(0, 500), (500, 0)]
