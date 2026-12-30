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
from billing.models import Invoice
from contacts.models import Contact
from inventory.models import Product, ProductCategory, UoM, UoMCategory
from sales.models import SaleLine, SaleOrder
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
    box = TreasuryAccount.objects.create(
        name=f"Caja {number}", account_type="CASH", account=account
    )
    terminal = POSTerminal.objects.create(
        name=f"Caja {number}", code=f"C-{number}", default_treasury_account=box
    )
    terminal.allowed_treasury_accounts.add(box)
    terminal.allowed_payment_methods.add(
        PaymentMethod.objects.create(
            name=f"Efectivo {number}", method_type="CASH", treasury_account=box
        )
    )
    user = User.objects.create_user(username=f"cajero{number}", password="x")
    session = POSService.open_session(
        user=user, terminal_id=terminal.id, opening_balance=Decimal("0")
    )
    for _ in range(movements):
        TreasuryMovement.objects.create(
            movement_type=TreasuryMovement.Type.INBOUND,
            amount=Decimal("1000"),
            to_account=box,
            pos_session=session,
            created_by=user,
            payment_method=TreasuryMovement.Method.CASH,
        )
    return session


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(
        user=grant_pos_operation(User.objects.create_user(username="lector", password="x"))
    )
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
    "id",
    "name",
    "code",
    "location",
    "is_active",
    "payment_terminal_device",
    "payment_terminal_device_name",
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


def _sell(session, catalog, index: int):
    """Venta facturada y cobrada en la sesión, con su propio producto y categoría."""
    category = ProductCategory.objects.create(name=f"Categoría {index}", prefix=f"K{index}")
    product = Product.objects.create(
        name=f"Producto {index}",
        internal_code=f"K-{index}",
        product_type=Product.Type.SERVICE,
        uom=catalog["uom"],
        category=category,
    )
    order = SaleOrder.objects.create(
        customer=catalog["customer"], status="CONFIRMED", total=Decimal("1000")
    )
    SaleLine.objects.create(
        order=order,
        product=product,
        uom=catalog["uom"],
        quantity=Decimal("1"),
        unit_price=Decimal("1000"),
    )
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.BOLETA,
        number=f"B-{index}",
        status=Invoice.Status.POSTED,
        sale_order=order,
        contact=catalog["customer"],
        total=Decimal("1000"),
    )
    TreasuryMovement.objects.create(
        movement_type=TreasuryMovement.Type.INBOUND,
        amount=Decimal("1000"),
        to_account=session.terminal.default_treasury_account,
        pos_session=session,
        invoice=invoice,
        sale_order=order,
        payment_method=TreasuryMovement.Method.CASH,
    )


@pytest.mark.ci_gate
def test_session_summary_queries_do_not_grow_with_sales(api):
    session = _open_box(1, movements=0)
    catalog = {
        "uom": UoM.objects.create(
            name="un", ratio=Decimal("1"), category=UoMCategory.objects.create(name="Un")
        ),
        "customer": Contact.objects.create(name="Cliente", tax_id="12345678-9"),
    }

    def summary():
        with CaptureQueriesContext(connection) as captured:
            response = api.get(f"/api/treasury/pos-sessions/{session.pk}/summary/")
        assert response.status_code == 200
        return len(captured), response.json()

    _sell(session, catalog, 0)
    summary()
    one, _ = summary()
    for index in range(1, 6):
        _sell(session, catalog, index)
    many, data = summary()

    assert len(data["sales_by_category"]) == 6
    assert many <= one
