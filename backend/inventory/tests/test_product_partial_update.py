"""Un PATCH parcial de producto no toca la unidad base que no se envía (#748)."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from inventory.models import (
    Location,
    Product,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)

pytestmark = [pytest.mark.django_db, pytest.mark.ci_gate]

URL = "/api/inventory/products/"


@pytest.fixture
def client():
    api_client = APIClient()
    api_client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="partial", password="x")
    )
    return api_client


@pytest.fixture
def units():
    category = UoMCategory.objects.create(name="Unidades")
    return (
        UoM.objects.create(name="Unidad", ratio=Decimal("1"), category=category),
        UoM.objects.create(name="Caja", ratio=Decimal("10"), category=category),
    )


@pytest.fixture
def make_product(units):
    category = ProductCategory.objects.create(name="Insumos", prefix="INS")

    def make(**extra):
        fields = {"name": "Papel", "category": category, "uom": units[0], "can_be_sold": False}
        return Product.objects.create(**{**fields, **extra})

    return make


def _patch(client, product, body):
    response = client.patch(f"{URL}{product.pk}/", body, format="json")
    product.refresh_from_db()
    return response


def _move_in_and_out(product):
    """Deja movimientos con saldo cero: congela `uom` sin bloquear el archivado."""
    inside = Location.objects.create(
        name="Sala",
        location_type=Location.Type.INTERNAL,
        warehouse=Warehouse.objects.create(name="Central", code="CEN"),
    )
    vendor = Location.objects.create(name="Proveedor", location_type=Location.Type.VENDOR)
    for source, destination in ((vendor, inside), (inside, vendor)):
        StockMove.objects.create(
            product=product,
            source_location=source,
            destination_location=destination,
            quantity=Decimal("1"),
            date=timezone.now().date(),
            description="Prueba",
        )


@pytest.mark.parametrize("other_field", [None, "sale_uom", "purchase_uom"])
def test_archiving_keeps_the_base_unit(client, make_product, units, other_field):
    base, box = units
    product = make_product(**({other_field: box} if other_field else {}))

    response = _patch(client, product, {"is_active": False})

    assert response.status_code == 200, response.data
    assert product.is_active is False
    assert product.uom == base


def test_product_with_stock_moves_can_be_archived_and_restored(client, make_product, units):
    product = make_product()
    _move_in_and_out(product)

    for is_active in (False, True):
        response = _patch(client, product, {"is_active": is_active})
        assert response.status_code == 200, response.data
        assert product.is_active is is_active
    assert product.uom == units[0]


def test_patching_a_unit_of_another_category_is_rejected(client, make_product):
    product = make_product()
    meters = UoM.objects.create(
        name="Metro", ratio=Decimal("1"), category=UoMCategory.objects.create(name="Longitud")
    )

    response = _patch(client, product, {"sale_uom": meters.pk})

    assert response.status_code == 400, response.data
    assert "sale_uom" in response.data["error"]["details"]
    assert product.sale_uom is None


def test_product_without_base_unit_takes_the_sale_unit_sent(client, make_product, units):
    product = make_product(uom=None)

    response = _patch(client, product, {"sale_uom": units[1].pk})

    assert response.status_code == 200, response.data
    assert product.uom == units[1]
