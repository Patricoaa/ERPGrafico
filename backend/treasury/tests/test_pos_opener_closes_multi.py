"""Quien abrió una caja multiusuario puede identificarse para cerrarla (ADR-0193, #576)."""

import pytest
from rest_framework.test import APIClient

from treasury.tests.helpers import grant_pos_operation
from treasury.tests.test_pos_operator_cash_and_close import (  # noqa: F401
    HEADER,
    User,
    _close,
    _identify,
    _open,
    ana,
    cash_account,
    terminal,
)


@pytest.fixture
def treasurer(db):
    # Abre y opera la caja, pero no crea ventas: no es operador de venta.
    return grant_pos_operation(User.objects.create_user(username="treasurer", password="x"))


@pytest.fixture
def api(treasurer):
    c = APIClient()
    c.force_authenticate(user=treasurer)
    return c


@pytest.fixture
def session(treasurer, terminal, cash_account):  # noqa: F811
    return _open(treasurer, terminal, cash_account, "MULTI")


def _operator_ids(api, session, query=""):
    r = api.get(f"/api/treasury/pos-sessions/{session.id}/operators/{query}")
    assert r.status_code == 200, r.content
    return {o["id"] for o in r.json()}


def _try_identify(api, session, operator, purpose):
    return api.post(
        f"/api/treasury/pos-sessions/{session.id}/identify_operator/",
        {"operator_id": operator.id, "tab_key": "t1", "purpose": purpose},
        format="json",
    )


def test_opener_without_sales_permission_identifies_and_closes(api, session, treasurer):
    token = _identify(api, session, treasurer, "SESSION_CLOSE")["token"]

    response = _close(api, session, **{HEADER: token})

    assert response.status_code == 200, response.content
    session.refresh_from_db()
    assert session.closed_by == treasurer


@pytest.mark.parametrize("purpose", ["DRAFT", "CASH_MOVEMENT", "PARTNER_WITHDRAWAL", "DOCUMENT_EDIT"])
def test_opener_without_sales_permission_is_not_operator_for_other_purposes(api, session, treasurer, purpose):
    assert _try_identify(api, session, treasurer, purpose).status_code == 400
    assert treasurer.id not in _operator_ids(api, session, f"?purpose={purpose}")


def test_operator_list_includes_opener_only_to_close(api, session, treasurer, ana):  # noqa: F811
    assert _operator_ids(api, session) == {ana.id}
    assert _operator_ids(api, session, "?purpose=SESSION_CLOSE") == {ana.id, treasurer.id}


def test_inactive_opener_is_not_listed(api, session, treasurer):
    device = grant_pos_operation(User.objects.create_user(username="device", password="x"))
    api.force_authenticate(user=device)
    User.objects.filter(pk=treasurer.pk).update(is_active=False)

    assert treasurer.id not in _operator_ids(api, session, "?purpose=SESSION_CLOSE")
