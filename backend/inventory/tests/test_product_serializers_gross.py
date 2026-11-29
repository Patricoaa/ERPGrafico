"""ADR-0151: los serializers de producto exponen el bruto como autoridad."""
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory
from inventory.testing import set_base_price

User = get_user_model()


@pytest.fixture
def client(db):
    c = APIClient()
    c.force_authenticate(user=User.objects.create_superuser(username="viewer", password="x"))
    return c


@pytest.fixture
def base(db):
    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    category = ProductCategory.objects.create(name="Impresos")
    return dict(
        name="Tarjeta", category=category, uom=uom, sale_uom=uom, purchase_uom=uom,
        product_type="STORABLE",
    )


def test_patch_pricing_base_gross_derives_net(client, base):
    """ADR-0163: el precio se escribe vía `pricing`; el bruto manda y el neto se deriva."""
    p = Product.objects.create(**base)
    set_base_price(p, 1000)
    r = client.patch(
        f"/api/inventory/products/{p.id}/",
        {"pricing": {"base": {"mode": "FIXED", "gross": "1450"}}}, format="json",
    )
    assert r.status_code == 200, r.data
    rule = p.pricing_rules.get(layer=PricingRule.Layer.BASE, active=True)
    assert (rule.fixed_price_gross, rule.fixed_price) == (Decimal("1450"), Decimal("1218"))


def test_legacy_price_fields_are_no_longer_written(client, base):
    p = Product.objects.create(**base)
    set_base_price(p, 1000)
    r = client.patch(
        f"/api/inventory/products/{p.id}/", {"sale_price": "5000", "sale_price_gross": "1450"},
        format="json",
    )
    assert r.status_code == 200, r.data
    assert "sale_price" not in r.data and "sale_price_gross" not in r.data
    rule = p.pricing_rules.get(layer=PricingRule.Layer.BASE, active=True)
    assert rule.fixed_price_gross == Decimal("1000")


def test_variant_surcharge_written_as_base_rule(client, base):
    tpl = Product.objects.create(**base, has_variants=True)
    set_base_price(tpl, 1190)
    variant = Product.objects.create(**{**base, "name": "Var"}, parent_template=tpl)
    r = client.patch(
        f"/api/inventory/products/{variant.id}/",
        {"pricing": {"base": {"mode": "SURCHARGE", "gross": "119"}}}, format="json",
    )
    assert r.status_code == 200, r.data
    rule = variant.pricing_rules.get(layer=PricingRule.Layer.BASE, active=True)
    assert (rule.base_mode, rule.fixed_price_gross, rule.fixed_price) == (
        "SURCHARGE", Decimal("119"), Decimal("100")
    )


def _base_rule(product, mode, gross):
    return PricingRule.objects.create(
        name="Precio base", product=product, layer=PricingRule.Layer.BASE, base_mode=mode,
        operator="GE", min_quantity=Decimal("0"), uom=product.uom, fixed_price_gross=Decimal(gross),
    )


def test_list_min_variant_price_gross(client, base):
    """ADR-0163: mínimo de los precios de lista de las variantes, desde sus BASE."""
    tpl = Product.objects.create(**base, has_variants=True)
    _base_rule(tpl, "FIXED", "1190")
    Product.objects.create(**{**base, "name": "A"}, parent_template=tpl)  # INHERIT → 1190
    _base_rule(
        Product.objects.create(**{**base, "name": "B"}, parent_template=tpl), "SURCHARGE", "-190"
    )  # 1190 − 190 = 1000
    _base_rule(Product.objects.create(**{**base, "name": "C"}, parent_template=tpl), "FIXED", "2000")
    r = client.get("/api/inventory/products/")
    row = next(x for x in r.data["results"] if x["id"] == tpl.id)
    assert Decimal(str(row["min_variant_price_gross"])) == Decimal("1000")
    assert "min_variant_price" in row


def test_min_variant_price_gross_none_without_variants(client, base):
    p = Product.objects.create(**base)
    set_base_price(p, 1190)
    r = client.get("/api/inventory/products/")
    row = next(x for x in r.data["results"] if x["id"] == p.id)
    assert row["min_variant_price_gross"] is None


def test_min_variant_price_gross_adds_no_queries(client, base):
    def count():
        with CaptureQueriesContext(connection) as ctx:
            assert client.get("/api/inventory/products/").status_code == 200
        return len(ctx)

    tpl = Product.objects.create(**base, has_variants=True)
    set_base_price(tpl, 1190)
    Product.objects.create(**{**base, "name": "A"}, parent_template=tpl)
    first = count()
    for i in range(4):
        Product.objects.create(**{**base, "name": f"V{i}"}, parent_template=tpl)
    assert count() == first
