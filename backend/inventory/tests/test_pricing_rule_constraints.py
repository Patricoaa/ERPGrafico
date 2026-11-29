"""Invariantes de BD de PricingRule.layer/base_mode (#276 fase 3, ADR-0163): I1, I2 e I7."""
import datetime
from decimal import Decimal

import pytest
from django.db import IntegrityError, transaction

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory


@pytest.fixture
def category(db):
    return ProductCategory.objects.create(name="Impresos")


@pytest.fixture
def product(category):
    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE"
    )
    return Product.objects.create(
        name="Tarjeta", category=category, uom=uom, sale_uom=uom, purchase_uom=uom,
        product_type="STORABLE",
    )


def _base(product, **overrides):
    values = {
        "name": "Precio base", "product": product, "layer": PricingRule.Layer.BASE,
        "base_mode": PricingRule.BaseMode.FIXED, "operator": "GE",
        "min_quantity": Decimal("0"), "fixed_price_gross": Decimal("1190"),
    }
    values.update(overrides)
    return PricingRule.objects.create(**values)


def _assert_rejected(**kwargs):
    with pytest.raises(IntegrityError), transaction.atomic():
        _base(**kwargs)


def test_valid_base_rule_is_created(product):
    rule = _base(product)
    assert rule.layer == PricingRule.Layer.BASE


def test_base_requires_product_and_no_category(product, category):
    _assert_rejected(product=None)
    _assert_rejected(product=product, category=category)


def test_base_rejects_dates_and_quantity_condition(product):
    _assert_rejected(product=product, end_date=datetime.date(2027, 1, 1))
    _assert_rejected(product=product, start_date=datetime.date(2026, 1, 1))
    # `save()` normaliza la condición de la BASE; la constraint se prueba sin pasar por él.
    base = _base(product)
    for change in ({"min_quantity": Decimal("5")}, {"max_quantity": Decimal("5")}, {"operator": "BT"}):
        with pytest.raises(IntegrityError), transaction.atomic():
            PricingRule.objects.filter(pk=base.pk).update(**change)


def test_base_requires_mode(product):
    _assert_rejected(product=product, base_mode=None)


def test_adjustment_rejects_mode(product):
    with pytest.raises(IntegrityError), transaction.atomic():
        PricingRule.objects.create(
            name="Mayorista", product=product, layer=PricingRule.Layer.ADJUSTMENT,
            base_mode=PricingRule.BaseMode.FIXED, fixed_price_gross=Decimal("1000"),
        )


def test_one_active_base_per_product(product):
    _base(product)
    _assert_rejected(product=product)
    inactive = _base(product, active=False)
    assert inactive.pk is not None


def test_fixed_base_requires_positive_gross(product):
    _assert_rejected(product=product, fixed_price_gross=Decimal("0"))
    _assert_rejected(product=product, fixed_price_gross=None)
    open_base = _base(product, base_mode=PricingRule.BaseMode.OPEN, fixed_price_gross=None)
    assert open_base.pk is not None


def test_existing_rules_default_to_adjustment(product):
    rule = PricingRule.objects.create(
        name="Mayorista", product=product, min_quantity=Decimal("10"),
        fixed_price_gross=Decimal("1000"),
    )
    assert rule.layer == PricingRule.Layer.ADJUSTMENT
    assert rule.base_mode is None


def test_product_has_no_sale_price_columns():
    """ADR-0163: el precio de venta vive solo en PricingRule; Product no tiene columnas de precio."""
    import django.apps
    import pytest as _pytest

    from inventory.models import Product

    legacy = {
        "sale_price", "sale_price_gross", "is_dynamic_pricing",
        "price_inheritance_mode", "price_surcharge", "price_surcharge_gross",
    }
    assert legacy.isdisjoint({f.name for f in Product._meta.get_fields()})
    with _pytest.raises(LookupError):
        django.apps.apps.get_model("inventory", "ProductUoMPrice")


def test_base_save_normalizes_condition(product):
    """El default `min_quantity=1.0` violaba I1: la BASE fija su condición al guardarse."""
    rule = PricingRule.objects.create(
        name="Precio base", product=product, layer=PricingRule.Layer.BASE,
        base_mode=PricingRule.BaseMode.FIXED, fixed_price_gross=Decimal("1190"),
        operator="LE", max_quantity=Decimal("5"),
    )
    rule.refresh_from_db()
    assert (rule.operator, rule.min_quantity, rule.max_quantity) == ("GE", Decimal("0"), None)


def test_two_products_each_have_active_base(product, category):
    """I2 es por producto: otro producto tiene su propia BASE activa."""
    other = Product.objects.create(
        name="Otro", category=category, uom=product.uom, sale_uom=product.uom,
        purchase_uom=product.uom, product_type="STORABLE",
    )
    _base(product)
    _base(other)
    assert PricingRule.objects.filter(layer=PricingRule.Layer.BASE, active=True).count() == 2
