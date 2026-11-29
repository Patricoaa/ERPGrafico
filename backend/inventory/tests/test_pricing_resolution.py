"""PricingService.resolve_product_price: precio + precio de lista + regla aplicada."""
from datetime import timedelta
from decimal import Decimal

import pytest
from django.utils import timezone

from inventory.models import (
    PricingRule,
    Product,
    ProductCategory,
    UoM,
    UoMCategory,
)
from inventory.services import PricingService, ProductService

LIST = Decimal("1190")


@pytest.fixture
def product(db):
    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    category = ProductCategory.objects.create(name="Impresos")
    product = Product.objects.create(
        name="Tarjeta", category=category, uom=uom, sale_uom=uom, purchase_uom=uom,
        product_type="STORABLE",
    )
    _base(product, "FIXED", LIST)
    return product


def _base(product, mode, gross=None):
    return PricingRule.objects.create(
        name="Precio base", layer="BASE", base_mode=mode, product=product, uom=product.uom,
        operator="GE", min_quantity=Decimal("0"), fixed_price_gross=gross,
    )


def _rule(product, **kwargs):
    defaults = dict(name="Regla", product=product, operator="GE", min_quantity=Decimal("10"), uom=product.uom)
    defaults.update(kwargs)
    return PricingRule.objects.create(**defaults)


def _resolve(product, qty="10"):
    return PricingService.resolve_product_price(product, Decimal(qty), uom=product.uom)


def test_no_rule_returns_base_price_and_source_base(product):
    res = _resolve(product)
    assert res.rule == PricingRule.objects.get(product=product, layer="BASE")
    assert res.source == "BASE"
    assert res.price_gross == LIST
    assert res.list_price_gross == LIST


def test_uom_adjustment_returns_source_rule(product):
    rule = _rule(product, min_quantity=Decimal("0"), rule_type="FIXED", fixed_price_gross=Decimal("952"))
    res = _resolve(product)
    assert res.source == "RULE"
    assert res.price_gross == Decimal("952")
    assert res.list_price_gross == LIST
    assert res.rule == rule


def test_fixed_rule_returns_rule_and_list_price(product):
    rule = _rule(product, rule_type="FIXED", fixed_price_gross=Decimal("1000"))
    res = _resolve(product)
    assert res.rule == rule
    assert res.source == "RULE"
    assert res.price_gross == Decimal("1000")
    assert res.list_price_gross == LIST


def test_package_fixed_rule_returns_unit_price(product):
    rule = _rule(product, rule_type="PACKAGE_FIXED", fixed_price_gross=Decimal("5000"))
    res = _resolve(product, "10")
    assert res.rule == rule
    assert res.price_gross == Decimal("500")


def test_discount_percentage_rule(product):
    rule = _rule(product, rule_type="DISCOUNT_PERCENTAGE", discount_percentage=Decimal("10"))
    res = _resolve(product)
    assert res.rule == rule
    assert res.price_gross == (LIST * Decimal("0.9")).quantize(Decimal("1"))


def test_quantity_below_threshold_ignores_rule(product):
    _rule(product, rule_type="FIXED", fixed_price_gross=Decimal("1000"))
    res = _resolve(product, "5")
    assert res.rule == PricingRule.objects.get(product=product, layer="BASE")
    assert res.source == "BASE"


def test_expired_rule_is_ignored(product):
    _rule(product, rule_type="FIXED", fixed_price_gross=Decimal("1000"), end_date=timezone.localdate() - timedelta(days=1))
    assert _resolve(product).source == "BASE"


def test_inactive_rule_is_ignored(product):
    _rule(product, rule_type="FIXED", fixed_price_gross=Decimal("1000"), active=False)
    assert _resolve(product).source == "BASE"


@pytest.mark.parametrize("kind", ["none", "fixed", "discount"])
def test_get_product_price_matches_resolution(product, kind):
    if kind == "fixed":
        _rule(product, rule_type="FIXED", fixed_price_gross=Decimal("1000"))
    elif kind == "discount":
        _rule(product, rule_type="DISCOUNT_PERCENTAGE", discount_percentage=Decimal("10"))
    qty = Decimal("10")
    assert PricingService.get_product_price(product, qty, uom=product.uom) == PricingService.resolve_product_price(
        product, qty, uom=product.uom
    ).price_gross


def test_surcharge_variant_with_parent_fixed_rule(product):
    """Regresión: variante SURCHARGE + regla FIXED del template padre no debe lanzar UnboundLocalError."""
    variant = Product.objects.create(
        name="Tarjeta Roja", category=product.category, uom=product.uom, sale_uom=product.uom,
        purchase_uom=product.uom, product_type="STORABLE", parent_template=product,
    )
    _base(variant, "SURCHARGE", (Decimal("100") * Decimal("1.19")).quantize(Decimal("1")))
    rule = _rule(product, rule_type="FIXED", fixed_price_gross=Decimal("1000"))
    res = PricingService.resolve_product_price(variant, Decimal("10"), uom=variant.uom)
    assert res.rule == rule
    assert res.source == "RULE"
    assert res.price_gross == Decimal("1000") + (Decimal("100") * Decimal("1.19")).quantize(Decimal("1"))


def test_surcharge_variant_three_paths_agree_with_template_rule(db):
    """ADR-0151: plantilla bruto 1450 + recargo bruto 600 -> 2050 (neto 1723) en las tres rutas."""
    uom = UoM.objects.create(name="U4", category=UoMCategory.objects.create(name="Unit4"), uom_type="REFERENCE")
    cat = ProductCategory.objects.create(name="Cat4")
    common = dict(category=cat, uom=uom, sale_uom=uom, purchase_uom=uom, product_type="STORABLE")
    template = Product.objects.create(name="Plantilla", **common)
    variant = Product.objects.create(name="Variante", parent_template=template, **common)
    _base(template, "FIXED", Decimal("1450"))
    _base(variant, "SURCHARGE", Decimal("600"))

    # Sin regla
    assert PricingService.resolve_product_price(variant, Decimal("1"), uom=uom).price_gross == Decimal("2050")

    # Con regla FIXED de la plantilla (1450): 1450 + 600
    PricingRule.objects.create(
        name="R", product=template, operator="GE", min_quantity=Decimal("1"), uom=uom,
        rule_type="FIXED", fixed_price_gross=Decimal("1450"),
    )
    assert PricingService.resolve_product_price(variant, Decimal("1"), uom=uom).price_gross == Decimal("2050")
    v2 = Product.objects.get(pk=variant.pk)
    ProductService.bulk_annotate_pricing([v2])
    assert v2.annotated_effective_price == Decimal("2050")
    assert v2.annotated_effective_price_net == Decimal("1723")


def test_surcharge_variant_annotation_without_rule_matches(db):
    uom = UoM.objects.create(name="U6", category=UoMCategory.objects.create(name="Unit6"), uom_type="REFERENCE")
    cat = ProductCategory.objects.create(name="Cat6")
    common = dict(category=cat, uom=uom, sale_uom=uom, purchase_uom=uom, product_type="STORABLE")
    template = Product.objects.create(name="Plantilla6", **common)
    variant = Product.objects.create(name="Variante6", parent_template=template, **common)
    _base(template, "FIXED", Decimal("1450"))
    _base(variant, "SURCHARGE", Decimal("600"))
    variant = Product.objects.get(pk=variant.pk)
    ProductService.bulk_annotate_pricing([variant])
    assert variant.annotated_effective_price == Decimal("2050")
    assert variant.annotated_effective_price_net == Decimal("1723")
