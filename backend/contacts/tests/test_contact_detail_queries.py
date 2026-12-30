"""The contact record read its order history query by query: 3,016 queries for 500 orders."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from billing.models import Invoice
from contacts.models import Contact
from inventory.models import Product, ProductCategory, Stock, UoM, UoMCategory, Warehouse
from production.models import WorkOrder, WorkOrderMaterial
from purchasing.models import PurchaseLine, PurchaseOrder
from sales.models import SaleLine, SaleOrder
from treasury.models import TreasuryMovement

pytestmark = pytest.mark.ci_gate


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="viewer", password="x")
    )
    return client


@pytest.fixture
def contact(db):
    return Contact.objects.create(
        name="Cliente", tax_id="11111111-1", credit_limit=Decimal("100000")
    )


@pytest.fixture
def catalog(db):
    return {
        "uom": UoM.objects.create(
            name="un", ratio=Decimal("1"), category=UoMCategory.objects.create(name="Unidades")
        ),
        "category": ProductCategory.objects.create(name="Papel", prefix="PAP"),
        "warehouse": Warehouse.objects.create(name="Central", code="WH-D"),
    }


def _sale(contact) -> SaleOrder:
    """Invoiced for 600 and partly paid: 450 pending."""
    order = SaleOrder.objects.create(
        customer=contact, status=SaleOrder.Status.CONFIRMED, total=Decimal("500")
    )
    Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA,
        number=f"F-{order.pk}",
        status=Invoice.Status.POSTED,
        sale_order=order,
        contact=contact,
        total=Decimal("600"),
    )
    TreasuryMovement.objects.create(
        movement_type="INBOUND", amount=Decimal("150"), sale_order=order, contact=contact
    )
    return order


def _history(contact, catalog, index: int) -> None:
    """One sale, one purchase and one work order, each with its own product."""
    product = Product.objects.create(
        name=f"Producto {index}",
        internal_code=f"P-{index}",
        product_type=Product.Type.STORABLE,
        uom=catalog["uom"],
        category=catalog["category"],
    )
    Stock.objects.create(product=product, warehouse=catalog["warehouse"], quantity=Decimal("10"))
    SaleLine.objects.create(
        order=_sale(contact),
        product=product,
        uom=catalog["uom"],
        quantity=Decimal("1"),
        unit_price=Decimal("500"),
    )
    purchase = PurchaseOrder.objects.create(
        supplier=contact, status="CONFIRMED", warehouse=catalog["warehouse"]
    )
    PurchaseLine.objects.create(
        order=purchase,
        product=product,
        uom=catalog["uom"],
        quantity=Decimal("2"),
        unit_cost=Decimal("10"),
    )
    TreasuryMovement.objects.create(
        movement_type="OUTBOUND", amount=Decimal("5"), purchase_order=purchase, contact=contact
    )
    work_order = WorkOrder.objects.create(
        description=f"OT {index}",
        related_contact=contact,
        product=product,
        warehouse=catalog["warehouse"],
        stage_data={"product_description": f"Trabajo {index}"},
    )
    WorkOrderMaterial.objects.create(
        work_order=work_order, component=product, quantity_planned=Decimal("1"), uom=catalog["uom"]
    )


def _get(api, url: str) -> tuple[int, dict]:
    with CaptureQueriesContext(connection) as captured:
        response = api.get(url)
    assert response.status_code == 200
    return len(captured), response.json()


def test_contact_detail_query_count_does_not_grow_with_orders(api, contact):
    url = f"/api/contacts/{contact.pk}/"
    _sale(contact)
    _get(api, url)  # first-request-only queries
    one, _ = _get(api, url)

    for _ in range(5):
        _sale(contact)
    many, data = _get(api, url)

    assert many <= one
    assert Decimal(data["credit_balance_used"]) == Decimal("2700")
    assert Decimal(data["credit_available"]) == Decimal("97300")
    assert Decimal(data["credit_aging"]["current"]) == Decimal("2700")


def test_insights_query_count_does_not_grow_with_history(api, contact, catalog):
    url = f"/api/contacts/{contact.pk}/insights/"
    _history(contact, catalog, 0)
    _get(api, url)
    one, _ = _get(api, url)

    for index in range(1, 6):
        _history(contact, catalog, index)
    many, data = _get(api, url)

    assert many <= one
    for section in ("sales", "purchases", "work_orders"):
        assert data[section]["count"] == len(data[section]["orders"]) == 6
    # The history table titles each work order with it.
    assert data["work_orders"]["orders"][0]["product_description"] == "Trabajo 5"


def test_credit_figures_read_fresh_orders_in_constant_queries(contact):
    _sale(contact)
    with CaptureQueriesContext(connection) as one:
        assert contact.credit_available == Decimal("99550")
    for _ in range(5):
        _sale(contact)

    # Same instance: a credit sale is validated against the current debt, not a snapshot.
    with CaptureQueriesContext(connection) as many:
        assert contact.credit_available == Decimal("97300")
    assert len(many) <= len(one)
