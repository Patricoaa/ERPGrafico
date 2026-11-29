"""ADR-0151: recorrido del bug del producto 11 (bruto 1450 se degradaba a 1449) por la API real."""
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory
from inventory.services import PricingService
from inventory.testing import set_base_price

User = get_user_model()


@pytest.fixture
def client(db):
    c = APIClient()
    c.force_authenticate(user=User.objects.create_superuser(username="e2e", password="x"))
    return c


@pytest.fixture
def product(db):
    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    product = Product.objects.create(
        name="Tarjeta", category=ProductCategory.objects.create(name="Impresos"),
        uom=uom, sale_uom=uom, purchase_uom=uom, product_type="STORABLE",
    )
    set_base_price(product, 1000)
    return product


def _patch(client, product, gross):
    """ADR-0163: el precio de venta se escribe solo vía `pricing` (BASE); el bruto manda."""
    r = client.patch(
        f"/api/inventory/products/{product.id}/",
        {"pricing": {"base": {"mode": "FIXED", "gross": gross}}}, format="json",
    )
    assert r.status_code == 200, r.data
    base = product.pricing_rules.get(layer=PricingRule.Layer.BASE, active=True)
    return (base.fixed_price_gross, base.fixed_price)


def test_gross_write_is_idempotent(client, product):
    assert _patch(client, product, 1450) == (Decimal("1450"), Decimal("1218"))
    assert _patch(client, product, 1450) == (Decimal("1450"), Decimal("1218"))
    assert product.pricing_rules.filter(layer=PricingRule.Layer.BASE).count() == 1


def test_pricing_service_exposes_gross(client, product):
    _patch(client, product, 1450)
    price = PricingService.get_effective_sale_price(product.id, 1)
    assert price["price_gross"] == 1450
