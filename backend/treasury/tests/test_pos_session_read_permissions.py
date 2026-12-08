"""ADR-0191 (#575): leer sesiones de caja exige ver sesiones u operar la caja."""

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from rest_framework.test import APIClient

from treasury.models import POSSession, TreasuryAccount

BASE = "/api/treasury/pos-sessions/"
VIEW = "treasury.view_possession"
OPERATE = "treasury.add_treasurymovement"
READS = ("", "{pk}/", "{pk}/summary/", "{pk}/overview/", "{pk}/activity/", "{pk}/operators/")


def _client(username, *perms):
    user = get_user_model().objects.create_user(username=username, password="x")
    for perm in perms:
        app_label, codename = perm.split(".")
        user.user_permissions.add(Permission.objects.get(content_type__app_label=app_label, codename=codename))
    client = APIClient()
    client.force_authenticate(user=user)
    return client


@pytest.fixture
def session(db):
    """Sesión abierta de otra persona: la regla no distingue propias de ajenas."""
    owner = get_user_model().objects.create_user(username="titular_575", password="x")
    account = TreasuryAccount.objects.create(name="Caja 575", account_type="CASH")
    return POSSession.objects.create(user=owner, treasury_account=account, opening_balance=1000)


@pytest.mark.parametrize("path", READS)
def test_read_is_denied_without_either_permission(session, path):
    response = _client("sin_permisos").get(BASE + path.format(pk=session.pk))
    assert response.status_code == 403


@pytest.mark.parametrize("perm", [VIEW, OPERATE])
@pytest.mark.parametrize("path", READS)
def test_read_is_allowed_with_either_permission(session, path, perm):
    response = _client("con_permiso", perm).get(BASE + path.format(pk=session.pk))
    assert response.status_code == 200


@pytest.mark.parametrize("path", ["current/", "justify_options/"])
def test_own_session_and_justify_options_stay_open(db, path):
    assert _client("sin_permisos").get(BASE + path).status_code == 200


@pytest.mark.parametrize("perm", [VIEW, OPERATE])
def test_session_pdf_is_allowed_with_either_permission(session, perm):
    response = _client("con_permiso", perm).get(f"/api/core/documents/treasury.possession/{session.pk}/pdf/")
    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"


def test_session_pdf_is_denied_without_either_permission(session):
    response = _client("sin_permisos").get(f"/api/core/documents/treasury.possession/{session.pk}/pdf/")
    assert response.status_code == 403


def test_operating_the_till_does_not_open_other_document_views(session):
    """La excepción es del PDF: ficha documental y relacionados siguen exigiendo `view_possession`."""
    client = _client("cajero", OPERATE)
    url = f"/api/core/documents/treasury.possession/{session.pk}/"
    assert client.get(url).status_code == 403
    assert client.get(url + "relations/").status_code == 403


@pytest.mark.parametrize("topic", ["treasury.possession", "treasury.possession.1"])
def test_live_topic_follows_the_read_rule(db, topic):
    from core.consumers import _required_permissions

    assert set(_required_permissions(topic)) == {VIEW, OPERATE}
