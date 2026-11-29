"""GET /api/sales/pricing/effective-sale-price/ resuelve con el motor único (ADR-0163)."""
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory

URL = "/api/sales/pricing/effective-sale-price/"


@pytest.fixture
def api(db):
    from django.contrib.auth import get_user_model

    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser(username="price-ep", password="x"))
    return client


@pytest.fixture
def product(db):
    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    return Product.objects.create(
        name="Tarjeta", category=ProductCategory.objects.create(name="Impresos"), uom=uom, sale_uom=uom,
        purchase_uom=uom, product_type="STORABLE", sale_price_gross=Decimal("1190"),
    )


def test_incompatible_uom_returns_400(api, product):
    kg = UoM.objects.create(name="Kilo", category=UoMCategory.objects.create(name="Peso"), uom_type="REFERENCE")
    response = api.get(URL, {"product_id": product.id, "quantity": 1, "uom_id": kg.id})
    assert response.status_code == 400
    assert "categoría" in str(response.json())


def test_effective_price_uses_engine(api, product):
    PricingRule.objects.create(
        name="Mayorista", product=product, uom=product.uom, operator="GE", min_quantity=Decimal("10"),
        rule_type="FIXED", fixed_price_gross=Decimal("900"),
    )
    response = api.get(URL, {"product_id": product.id, "quantity": 10, "uom_id": product.uom_id})
    assert response.status_code == 200
    assert response.json()["price_gross"] == 900.0
    assert response.json()["price_net"] == 756.0
