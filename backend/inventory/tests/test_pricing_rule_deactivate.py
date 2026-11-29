"""Una regla de precio no se borra (deletion-policy: `active` propio); se desactiva y reactiva por PATCH."""
from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory
from inventory.testing import set_base_price


@pytest.fixture
def product(db):
    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )
    product = Product.objects.create(
        name="Tarjeta", category=ProductCategory.objects.create(name="Impresos"), uom=uom,
        sale_uom=uom, purchase_uom=uom, product_type="STORABLE",
    )
    set_base_price(product, 1190)
    return product


@pytest.fixture
def api(db):
    from django.contrib.auth import get_user_model

    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="rule-toggle", password="x")
    )
    return client


@pytest.fixture
def rule(product):
    return PricingRule.objects.create(
        name="Mayorista", product=product, operator="GE", min_quantity=Decimal("10"),
        uom=product.uom, fixed_price_gross=Decimal("1000"),
    )


def _url(rule):
    return f"/api/inventory/pricing-rules/{rule.pk}/"


def test_delete_is_not_allowed(api, rule):
    assert api.delete(_url(rule)).status_code == 405
    assert PricingRule.objects.filter(pk=rule.pk).exists()


def test_patch_active_toggles_without_touching_prices(api, rule):
    assert api.patch(_url(rule), {"active": False}, format="json").status_code == 200
    rule.refresh_from_db()
    assert rule.active is False
    assert (rule.fixed_price, rule.fixed_price_gross) == (Decimal("840"), Decimal("1000"))

    assert api.patch(_url(rule), {"active": True}, format="json").status_code == 200
    rule.refresh_from_db()
    assert rule.active is True


def test_rule_of_open_price_product_can_be_deactivated_but_not_reactivated(api, rule, product):
    set_base_price(product, mode="OPEN")

    assert api.patch(_url(rule), {"active": False}, format="json").status_code == 200
    rule.refresh_from_db()
    assert rule.active is False

    response = api.patch(_url(rule), {"active": True}, format="json")
    assert response.status_code == 400
    assert "product" in response.json()["error"]["details"]
