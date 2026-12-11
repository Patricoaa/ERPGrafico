"""La lista de recepciones envía su costo (suma de las líneas) sin una consulta por fila."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from contacts.models import Contact
from inventory.models import Product, ProductCategory, UoM, UoMCategory, Warehouse
from purchasing.models import PurchaseLine, PurchaseOrder, PurchaseReceipt, PurchaseReceiptLine

pytestmark = pytest.mark.ci_gate

User = get_user_model()
URL = "/api/purchasing/receipts/"


@pytest.fixture
def client(db):
    api = APIClient()
    api.force_authenticate(user=User.objects.create_superuser(username="rcpt", password="x"))
    return api


def _receipt(supplier, warehouse, costs):
    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    product, _ = Product.objects.get_or_create(
        internal_code="P-RC",
        defaults={"name": "Producto", "product_type": Product.Type.STORABLE, "uom": uom, "category": category},
    )
    order = PurchaseOrder.objects.create(supplier=supplier, warehouse=warehouse, total=0, total_net=0, total_tax=0)
    receipt = PurchaseReceipt.objects.create(purchase_order=order, warehouse=warehouse, receipt_date=date(2026, 11, 1), status="CONFIRMED")
    for cost in costs:
        po_line = PurchaseLine.objects.create(order=order, product=product, quantity=Decimal("1"), unit_cost=Decimal(cost), uom=uom)
        PurchaseReceiptLine.objects.create(
            receipt=receipt, purchase_line=po_line, product=product, uom=uom, quantity_received=Decimal("1"), unit_cost=Decimal(cost)
        )
    return receipt


def test_receipt_cost_is_the_sum_of_its_lines(client, db):
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-R")
    supplier = Contact.objects.create(name="Prov", tax_id="33333333-3")
    receipt = _receipt(supplier, warehouse, ["10", "15"])
    empty = _receipt(supplier, warehouse, [])

    rows = {r["id"]: r for r in client.get(URL).json()["results"]}
    assert Decimal(rows[receipt.id]["total_cost"]) == Decimal("25")
    assert Decimal(rows[empty.id]["total_cost"]) == Decimal("0")


def test_cost_does_not_add_queries_per_row(client, db):
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-Q")
    supplier = Contact.objects.create(name="Prov", tax_id="44444444-4")
    _receipt(supplier, warehouse, ["1"])
    with CaptureQueriesContext(connection) as few:
        client.get(URL)
    for _ in range(4):
        _receipt(supplier, warehouse, ["1", "2"])
    with CaptureQueriesContext(connection) as many:
        client.get(URL)
    assert len(many) == len(few)


def test_receipt_lines_send_their_uom_name(client, db):
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-D")
    supplier = Contact.objects.create(name="Prov", tax_id="55555555-5")
    receipt = _receipt(supplier, warehouse, ["3"])

    row = next(r for r in client.get(URL).json()["results"] if r["id"] == receipt.id)
    assert row["lines"][0]["uom_name"] == "unidad"
