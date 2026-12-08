"""Modo de caja por dispositivo (cuenta) de la sesión POS. ADR-0125, ajustado por ADR-0195:
quien abre elige el modo y quien se une lo hereda."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient

from treasury.models import POSTerminal, TreasuryAccount
from treasury.pos_service import POSService
from treasury.serializers import POSSessionSerializer
from treasury.tests.helpers import grant_pos_operation

User = get_user_model()


@pytest.fixture
def terminal(db):
    from accounting.models import Account, AccountType

    acc = Account.objects.create(
        code="1.1.01.100", name="Caja Chica", account_type=AccountType.ASSET
    )
    ta = TreasuryAccount.objects.create(name="Caja Física", account_type="CASH", account=acc)
    return POSTerminal.objects.create(name="Caja 1", code="CAJA-1", default_treasury_account=ta)


@pytest.fixture
def cashier(db):
    return User.objects.create_user(username="cashier", password="x")


@pytest.fixture
def joiner(db):
    return User.objects.create_user(username="joiner", password="x")


def _open(cashier, terminal, **kw):
    return POSService.open_session(
        user=cashier, terminal_id=terminal.id, opening_balance=Decimal("0"), **kw
    )


def test_open_session_defaults_to_single_for_the_opening_device(cashier, terminal):
    s = _open(cashier, terminal)
    assert s.mode_for(cashier) == "SINGLE" and s.is_multi_user_for(cashier) is False


def test_open_session_multi_only_marks_the_opening_device(cashier, joiner, terminal):
    s = _open(cashier, terminal, mode="MULTI")
    assert s.is_multi_user_for(cashier) is True
    assert s.is_multi_user_for(joiner) is False  # sin unirse no hay modo heredado


def test_open_session_rejects_unknown_mode(cashier, terminal):
    with pytest.raises(ValidationError, match="Modo de caja"):
        _open(cashier, terminal, mode="X")


@pytest.mark.parametrize("mode", ["SINGLE", "MULTI"])
def test_join_inherits_the_openers_mode(cashier, joiner, terminal, mode):
    s = _open(cashier, terminal, mode=mode)
    POSService.join_session(session=s, user=joiner)
    assert s.mode_for(joiner) == mode


def test_joining_again_corrects_a_previous_mode(cashier, joiner, terminal):
    s = _open(cashier, terminal, mode="MULTI")
    s.set_device_mode(joiner, "SINGLE")  # equipo unido antes de ADR-0195
    POSService.join_session(session=s, user=joiner)
    assert s.mode_for(joiner) == "MULTI"


def test_join_rejects_closed_session(cashier, joiner, terminal):
    s = _open(cashier, terminal)
    s.status = "CLOSED"
    s.save()
    with pytest.raises(ValidationError, match="cerrada"):
        POSService.join_session(session=s, user=joiner)


def test_serializer_exposes_my_mode_for_the_request_user(cashier, joiner, terminal):
    s = _open(cashier, terminal, mode="MULTI")

    class Req:
        def __init__(self, user):
            self.user = user

    assert POSSessionSerializer(s, context={"request": Req(cashier)}).data["my_mode"] == "MULTI"
    assert POSSessionSerializer(s, context={"request": Req(joiner)}).data["my_mode"] == "SINGLE"
    assert "mode" not in POSSessionSerializer(s, context={"request": Req(cashier)}).data


def test_open_session_from_request_reads_mode(cashier, terminal):
    class Req:
        user = cashier
        data = {"terminal_id": terminal.id, "opening_balance": "0", "mode": "MULTI"}

    assert POSService.open_session_from_request(Req).is_multi_user_for(cashier) is True


def _api(user):
    api = APIClient()
    api.force_authenticate(user=grant_pos_operation(user))
    return api


@pytest.mark.parametrize("body", [{}, {"mode": "SINGLE"}])
def test_join_session_endpoint_ignores_the_mode_sent_by_the_client(cashier, joiner, terminal, body):
    s = _open(cashier, terminal, mode="MULTI")
    r = _api(joiner).post(f"/api/treasury/pos-sessions/{s.id}/join_session/", body, format="json")
    assert r.status_code == 200, r.content
    assert r.json()["my_mode"] == "MULTI"
    assert s.is_multi_user_for(joiner) is True


def test_session_list_exposes_the_openers_mode_before_joining(cashier, joiner, terminal):
    _open(cashier, terminal, mode="MULTI")
    r = _api(joiner).get("/api/treasury/pos-sessions/?status=OPEN")
    rows = r.json()["results"] if isinstance(r.json(), dict) else r.json()
    assert (rows[0]["opener_mode"], rows[0]["my_mode"]) == ("MULTI", "SINGLE")


def test_session_list_reads_device_modes_without_queries_per_row(joiner):
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    from accounting.models import Account, AccountType

    def open_box(number):
        account = Account.objects.create(
            code=f"1.1.01.{300 + number}", name=f"Caja {number}", account_type=AccountType.ASSET
        )
        box = TreasuryAccount.objects.create(name=f"Caja {number}", account_type="CASH", account=account)
        pos = POSTerminal.objects.create(name=f"Caja {number}", code=f"C-{number}", default_treasury_account=box)
        _open(User.objects.create_user(username=f"u{number}", password="x"), pos, mode="MULTI")

    api = _api(joiner)

    def count():
        with CaptureQueriesContext(connection) as queries:
            assert api.get("/api/treasury/pos-sessions/?status=OPEN").status_code == 200
        return sum("treasury_possessiondevice" in query["sql"] for query in queries)

    open_box(1)
    one = count()
    open_box(2)
    open_box(3)
    assert count() == one
