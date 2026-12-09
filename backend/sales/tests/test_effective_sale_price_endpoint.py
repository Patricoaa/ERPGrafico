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


def _product(name, mode=None, gross=None):
    uom = UoM.objects.create(name=f"Unidad {name}", category=UoMCategory.objects.create(name=f"Unit {name}"), uom_type="REFERENCE")
    product = Product.objects.create(
        name=name, category=ProductCategory.objects.create(name=f"Impresos {name}"), uom=uom, sale_uom=uom,
        purchase_uom=uom, product_type="STORABLE",
    )
    if mode:
        PricingRule.objects.create(
            name="Precio base", layer="BASE", base_mode=mode, product=product, uom=uom,
            operator="GE", min_quantity=Decimal("0"), fixed_price_gross=gross,
        )
    return product


@pytest.fixture
def product(db):
    return _product("Tarjeta", "FIXED", Decimal("1190"))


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
    assert response.json()["source"] == "RULE"
    assert response.json()["rule_id"] == PricingRule.objects.get(name="Mayorista").id


def test_base_price_reports_base_rule(api, product):
    response = api.get(URL, {"product_id": product.id, "quantity": 1})
    assert response.status_code == 200
    body = response.json()
    assert (body["price_gross"], body["source"]) == (1190.0, "BASE")
    assert body["rule_id"] == PricingRule.objects.get(product=product, layer="BASE").id


def test_open_product_returns_null_price(api, db):
    product = _product("Abierto", "OPEN")
    response = api.get(URL, {"product_id": product.id, "quantity": 1})
    assert response.status_code == 200
    assert response.json() == {
        "price": None, "price_gross": None, "price_net": None, "source": "OPEN", "rule_id": None,
    }


def test_missing_base_returns_409(api, db):
    product = _product("Sin base")
    response = api.get(URL, {"product_id": product.id, "quantity": 1})
    assert response.status_code == 409
    assert "precio base" in response.json()["error"]


def test_inherit_variant_of_template_without_base_returns_409(api, db):
    """Review Focus 2: el dato ya mal guardado (variante INHERIT, plantilla sin BASE) da 409, no 500."""
    template = _product("Plantilla sin base")
    variant = Product.objects.create(
        name="Variante", category=template.category, uom=template.uom, sale_uom=template.uom,
        purchase_uom=template.uom, product_type="STORABLE", parent_template=template,
    )
    response = api.get(URL, {"product_id": variant.id, "quantity": 1})
    assert response.status_code == 409


def test_requires_view_product_permission(db, product):
    from django.contrib.auth import get_user_model
    from django.contrib.auth.models import Permission

    user = get_user_model().objects.create_user(username="no-perm", password="x")
    client = APIClient()
    client.force_authenticate(user=user)
    params = {"product_id": product.id}
    assert client.get(URL, params).status_code == 403

    user.user_permissions.add(Permission.objects.get(codename="view_product", content_type__app_label="inventory"))
    user = get_user_model().objects.get(pk=user.pk)  # descarta la caché de permisos
    client.force_authenticate(user=user)
    assert client.get(URL, params).status_code == 200
