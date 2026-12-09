"""API key TUU en proveedores de terminal: escritura cifrada, no exposición y unicidad."""

import json
from datetime import date, timedelta

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from treasury.models import TerminalSyncPayload, TerminalSyncRun
from treasury.terminal_sync_service import eligible_providers
from treasury.tests.helpers import make_terminal_provider

URL = "/api/treasury/terminal-providers/"
KEY = "tuu-plain-key-ABC123"


@pytest.fixture
def client(db):
    c = APIClient()
    c.force_authenticate(user=get_user_model().objects.create_superuser(username="pkadmin", password="x"))
    return c


def _tuu(key=None, active=True, name=None):
    p = make_terminal_provider(name=name)
    if key:
        p.set_api_key(key)
    p.is_active = active
    p.save()
    return p


def test_duplicate_tuu_key_rejected(client):
    other = _tuu(KEY, name="TUU Otro")
    mine = _tuu()
    resp = client.patch(f"{URL}{mine.pk}/", {"api_key": KEY}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["api_key"] == [f"Esta API key ya está asignada al proveedor {other.name}."]


def test_same_key_allowed_when_other_inactive(client):
    _tuu(KEY, active=False)
    mine = _tuu()
    resp = client.patch(f"{URL}{mine.pk}/", {"api_key": KEY}, format="json")
    assert resp.status_code == 200
    mine.refresh_from_db()
    assert mine.get_api_key() == KEY


def test_editing_own_key_allowed(client):
    mine = _tuu(KEY)
    resp = client.patch(f"{URL}{mine.pk}/", {"api_key": KEY, "notes": "x"}, format="json")
    assert resp.status_code == 200


def test_api_key_never_returned(client):
    base = _tuu()
    payload = {
        "name": "TUU Nuevo",
        "provider_type": "TUU",
        "supplier": base.supplier_id,
        "receivable_account": base.receivable_account_id,
        "commission_expense_account": base.commission_expense_account_id,
        "commission_iva_account": base.commission_iva_account_id,
        "api_key": KEY,
    }
    resp = client.post(URL, payload, format="json")
    assert resp.status_code == 201, resp.content
    body = resp.json()
    assert body["has_api_key"] is True
    assert "api_key" not in body
    assert "gateway_config" not in body
    assert "api_key_encrypted" not in json.dumps(body)
    assert KEY not in json.dumps(body)
    listing = client.get(URL)
    assert KEY not in listing.content.decode()
    assert "api_key_encrypted" not in listing.content.decode()


def test_blank_api_key_keeps_existing(client):
    mine = _tuu(KEY)
    for value in ("", "   "):
        resp = client.patch(f"{URL}{mine.pk}/", {"api_key": value}, format="json")
        assert resp.status_code == 200
    resp = client.patch(f"{URL}{mine.pk}/", {"name": "Renombrado"}, format="json")
    assert resp.status_code == 200
    mine.refresh_from_db()
    assert mine.get_api_key() == KEY
    assert resp.json()["has_api_key"] is True


def test_reactivating_inactive_provider_with_duplicate_stored_key_rejected(client):
    other = _tuu(KEY, name="TUU Activo")
    dormant = _tuu(KEY, active=False, name="TUU Dormido")
    resp = client.patch(f"{URL}{dormant.pk}/", {"is_active": True}, format="json")
    assert resp.status_code == 400
    assert resp.json()["error"]["details"]["api_key"] == [f"Esta API key ya está asignada al proveedor {other.name}."]


def test_remove_api_key_keeps_type_and_stops_sync(client):
    mine = _tuu(KEY)
    resp = client.delete(f"{URL}{mine.pk}/api-key/")
    assert resp.status_code == 200
    assert resp.json()["has_api_key"] is False
    mine.refresh_from_db()
    assert mine.get_api_key() == ""
    assert mine.provider_type == "TUU"
    assert mine not in eligible_providers()


def test_remove_api_key_without_key_is_ok(client):
    mine = _tuu()
    assert client.delete(f"{URL}{mine.pk}/api-key/").status_code == 200


def test_remove_api_key_requires_change_permission(db):
    mine = _tuu(KEY)
    user = get_user_model().objects.create_user(username="pkplain", password="x")
    plain = APIClient()
    plain.force_authenticate(user=user)
    assert plain.delete(f"{URL}{mine.pk}/api-key/").status_code == 403
    mine.refresh_from_db()
    assert mine.get_api_key() == KEY

    user.user_permissions.add(
        Permission.objects.get(content_type__app_label="treasury", codename="change_paymentterminalprovider")
    )
    plain.force_authenticate(user=get_user_model().objects.get(pk=user.pk))
    assert plain.delete(f"{URL}{mine.pk}/api-key/").status_code == 200


def test_list_exposes_masked_key_and_monthly_usage(client, django_assert_num_queries):
    mine = _tuu(KEY, name="TUU A")
    run = TerminalSyncRun.objects.create(
        provider=mine,
        trigger=TerminalSyncRun.Trigger.MANUAL,
        start_date=date(2026, 1, 1),
        end_date=date(2026, 1, 2),
        started_at=timezone.now(),
    )
    payloads = [
        TerminalSyncPayload.objects.create(
            run=run,
            report=TerminalSyncPayload.Report.GENERAL,
            chunk_start=run.start_date,
            chunk_end=run.end_date,
            page=page,
            http_status=200,
        )
        for page in (1, 2, 3)
    ]
    # La de un mes anterior no cuenta.
    TerminalSyncPayload.objects.filter(pk=payloads[0].pk).update(created_at=timezone.now() - timedelta(days=45))
    _tuu(name="TUU B")

    with CaptureQueriesContext(connection) as two_rows:
        rows = {row["name"]: row for row in client.get(URL).json()}

    assert rows["TUU A"]["masked_key"] == "••••-C123"
    assert rows["TUU A"]["used_this_month"] == 2
    assert rows["TUU B"]["masked_key"] is None
    assert rows["TUU B"]["used_this_month"] == 0

    _tuu(name="TUU C")
    with django_assert_num_queries(len(two_rows)):
        client.get(URL)


def test_unreadable_stored_key_has_no_mask(client):
    mine = _tuu(name="TUU Rota")
    mine.gateway_config = {"api_key_encrypted": "no-es-un-token"}
    mine.save()
    row = client.get(f"{URL}{mine.pk}/").json()
    assert row["has_api_key"] is True
    assert row["masked_key"] is None
