"""No se vende un producto apagado, archivado ni una plantilla (#851)."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from inventory.testing import set_base_price
from sales.serializers import CreateSaleOrderSerializer

pytestmark = pytest.mark.django_db

CASES = [
    ({}, None),
    ({"can_be_sold": False}, "no está disponible para venta"),
    ({"is_active": False}, "está archivado"),
    ({"has_variants": True}, "es una plantilla"),
]


@pytest.fixture
def make():
    uom = UoM.objects.create(
        name="Unidad", ratio=Decimal("1"), category=UoMCategory.objects.create(name="Unidad")
    )
    category = ProductCategory.objects.create(name="Impresos", prefix="IMP")

    def _make(name="Tarjeta", **extra):
        product = Product.objects.create(
            name=name,
            category=category,
            uom=uom,
            sale_uom=uom,
            **{"product_type": Product.Type.SERVICE, **extra},
        )
        set_base_price(product, 1190)
        return product

    return _make


@pytest.fixture
def client():
    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="seller", password="x")
    )
    return client


def _order(product, instance=None):
    line = {"product": product.pk, "quantity": 1, "uom": product.uom_id, "unit_price": "1000"}
    return CreateSaleOrderSerializer(
        instance, data={"payment_method": "CASH", "lines": [line]}, partial=True
    )


@pytest.mark.parametrize(("state", "message"), CASES)
def test_creating_a_sale(make, state, message):
    serializer = _order(make(**state))
    assert serializer.is_valid() is (message is None), serializer.errors
    if message:
        assert message in str(serializer.errors)


def test_an_existing_order_keeps_a_retired_product(make):
    from sales.models import SaleOrder

    serializer = _order(make(can_be_sold=False), instance=SaleOrder())
    assert serializer.is_valid(), serializer.errors


@pytest.mark.parametrize(("state", "message"), CASES)
def test_cart_validation_uses_the_same_rule(client, make, state, message):
    product = make(**state)
    items = [{"product_id": product.pk, "quantity": 1, "uom_id": product.uom_id}]
    data = client.post(
        "/api/inventory/products/validate-cart/", {"items": items}, format="json"
    ).json()
    assert data["valid"] is (message is None)
    assert [u["product_id"] for u in data["unsellable"]] == ([product.pk] if message else [])
    if message:
        assert message in data["unsellable"][0]["reason"]


def test_template_figures_only_count_what_can_be_sold(client, make):
    from inventory.models import Stock, Warehouse

    goods = {"product_type": Product.Type.STORABLE, "track_inventory": True}
    template = make("Papel", has_variants=True, **goods)
    on = make("Papel A", parent_template=template, **goods)
    off = make("Papel B", parent_template=template, can_be_sold=False, **goods)
    make("Papel C", parent_template=template, is_active=False, **goods)
    set_base_price(on, 2380)
    warehouse = Warehouse.objects.create(name="Bodega", code="B1")
    for product, quantity in ((on, 3), (off, 50)):
        Stock.objects.create(product=product, warehouse=warehouse, quantity=quantity)

    def row():
        rows = client.get("/api/inventory/products/").json()["results"]
        return next(r for r in rows if r["id"] == template.pk)

    data = row()
    assert (data["variants_count"], data["variants_qty_available"]) == (1, 3)
    assert data["min_variant_price_gross"] == 2380

    # Una plantilla que no se vende (compras, insumos) cuenta todas las activas.
    Product.objects.filter(pk=template.pk).update(can_be_sold=False)
    assert row()["variants_count"] == 2
