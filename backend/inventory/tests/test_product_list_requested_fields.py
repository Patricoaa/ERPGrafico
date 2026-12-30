"""`GET /inventory/products/?fields=`: solo lo pedido, sin calcular lo demás (ADR-0274)."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, UoM, UoMCategory

pytestmark = pytest.mark.django_db
URL = "/api/inventory/products/"


@pytest.fixture
def client(django_user_model):
    cat = UoMCategory.objects.create(name="Unidades RF")
    Product.objects.create(
        name="Afiche",
        product_type=Product.Type.SERVICE,
        uom=UoM.objects.create(name="un RF", ratio=1, category=cat),
        category=ProductCategory.objects.create(name="RF", prefix="RF"),
    )
    api = APIClient()
    api.force_authenticate(django_user_model.objects.create_superuser("rf", "", "x"))
    return api


def _row_and_sql(client, params):
    with CaptureQueriesContext(connection) as queries:
        response = client.get(URL, params)
    assert response.status_code == 200
    return response.json()["results"][0], " ".join(q["sql"] for q in queries)


def test_returns_only_the_requested_fields_and_always_the_id(client):
    row, sql = _row_and_sql(client, {"fields": "name, qty_available,desconocido"})
    assert set(row) == {"id", "name", "qty_available"}
    assert "annotated_last_purchase_price" not in sql
    assert "annotated_preferred_supplier_name" not in sql


def test_without_fields_returns_everything(client):
    row, sql = _row_and_sql(client, {})
    assert {"last_purchase_price", "preferred_supplier_name", "frozen_fields"} <= set(row)
    assert "annotated_last_purchase_price" in sql


def test_a_requested_annotation_keeps_its_value(client):
    row, sql = _row_and_sql(client, {"fields": "last_purchase_price"})
    assert row["last_purchase_price"] == 0.0
    assert "annotated_last_purchase_price" in sql
