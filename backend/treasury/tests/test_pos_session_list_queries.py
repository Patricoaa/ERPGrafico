"""El listado de sesiones de caja no hace consultas por fila (I14, #592)."""

import re
from collections import Counter
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounting.models import Account, AccountType
from treasury.models import PaymentMethod, POSTerminal, TreasuryAccount, TreasuryMovement
from treasury.pos_service import POSService
from treasury.tests.helpers import grant_pos_operation

User = get_user_model()
URL = "/api/treasury/pos-sessions/?status=OPEN"


def _open_box(number: int, *, movements: int = 2):
    """Sesión abierta sobre una caja configurada (cuenta y método permitidos) y con movimientos."""
    account = Account.objects.create(
        code=f"1.1.01.{300 + number}", name=f"Caja {number}", account_type=AccountType.ASSET
    )
    box = TreasuryAccount.objects.create(name=f"Caja {number}", account_type="CASH", account=account)
    terminal = POSTerminal.objects.create(name=f"Caja {number}", code=f"C-{number}", default_treasury_account=box)
    terminal.allowed_treasury_accounts.add(box)
    terminal.allowed_payment_methods.add(
        PaymentMethod.objects.create(name=f"Efectivo {number}", method_type="CASH", treasury_account=box)
    )
    user = User.objects.create_user(username=f"cajero{number}", password="x")
    session = POSService.open_session(user=user, terminal_id=terminal.id, opening_balance=Decimal("0"))
    for _ in range(movements):
        TreasuryMovement.objects.create(
            movement_type=TreasuryMovement.Type.INBOUND, amount=Decimal("1000"), to_account=box,
            pos_session=session, created_by=user, payment_method=TreasuryMovement.Method.CASH,
        )
    return session


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(user=grant_pos_operation(User.objects.create_user(username="lector", password="x")))
    return client


def _queries(api) -> Counter:
    with CaptureQueriesContext(connection) as captured:
        assert api.get(URL).status_code == 200
    return Counter(" ".join(re.findall(r'(?:FROM|JOIN) "(\w+)"', q["sql"])[:3]) for q in captured)


@pytest.mark.ci_gate
def test_session_list_queries_do_not_grow_with_rows(api):
    _open_box(1)
    api.get(URL)  # consultas que solo ocurren la primera vez
    one = _queries(api)
    _open_box(2)
    _open_box(3)
    extra = _queries(api) - one
    assert not extra, f"Consultas que crecen con las filas: {dict(extra)}"


TERMINAL_FIELDS = {
    "id", "name", "code", "location", "is_active", "payment_terminal_device", "payment_terminal_device_name",
}


def test_list_sends_a_light_terminal_and_no_movements(api):
    _open_box(1)
    row = api.get(URL).json()["results"][0]
    assert set(row["terminal_details"]) == TERMINAL_FIELDS
    assert "cash_movements" not in row
    assert row["treasury_account_name"] == "Caja 1"


def test_detail_keeps_the_movements(api):
    session = _open_box(1)
    data = api.get(f"/api/treasury/pos-sessions/{session.id}/").json()
    assert set(data["terminal_details"]) == TERMINAL_FIELDS
    assert len(data["cash_movements"]) == 2
