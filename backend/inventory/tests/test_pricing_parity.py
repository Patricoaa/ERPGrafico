"""Paridad línea/listado (ADR-0163): resolve_product_price y bulk_annotate_pricing dan el mismo precio."""
from decimal import Decimal

import pytest

from inventory.models import PricingRule, Product, ProductCategory, UoM, UoMCategory
from inventory.services import PricingService, ProductService


@pytest.fixture
def base(db):
    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    category = ProductCategory.objects.create(name="Impresos")
    return dict(category=category, uom=uom, sale_uom=uom, purchase_uom=uom, product_type="STORABLE")


def _base_rule(product, mode="FIXED", gross=None):
    return PricingRule.objects.create(
        name="Precio base", layer="BASE", base_mode=mode, product=product, uom=product.uom,
        operator="GE", min_quantity=Decimal("0"), fixed_price_gross=gross,
    )


@pytest.fixture
def template(base):
    product = Product.objects.create(name="Plantilla", **base)
    _base_rule(product, gross=Decimal("1190"))
    return product


def _variant(template, base, mode=None, gross=None):
    """INHERIT: sin BASE propia; FIXED (antes OVERRIDE) y SURCHARGE: BASE propia."""
    variant = Product.objects.create(name=f"Variante {mode or 'INHERIT'}", parent_template=template, **base)
    if mode:
        _base_rule(variant, mode, gross)
    return variant


def _rule(**kw):
    defaults = dict(name="R", operator="GE", min_quantity=Decimal("1"), rule_type="FIXED")
    defaults.update(kw)
    return PricingRule.objects.create(**defaults)


def _both(product):
    p = Product.objects.select_related("uom").get(pk=product.pk)
    line = PricingService.resolve_product_price(p, Decimal("1"), uom=p.uom).price_gross
    ProductService.bulk_annotate_pricing([p])
    return line, p.annotated_effective_price


def test_parity_plain_product(template):
    assert _both(template) == (1190, 1190)


def test_parity_category_rule(template, base):
    _rule(category=base["category"], uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(template) == (900, 900)


def test_parity_inherit_variant_uses_template_rule(template, base):
    variant = _variant(template, base)
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(variant) == (900, 900)


def test_parity_override_variant_ignores_template_rule(template, base):
    variant = _variant(template, base, "FIXED", Decimal("1500"))
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(variant) == (1500, 1500)


def test_parity_inactive_template_rule_ignored(template, base):
    variant = _variant(template, base)
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"), active=False)
    assert _both(variant) == (1190, 1190)


def test_parity_surcharge_variant(template, base):
    variant = _variant(template, base, "SURCHARGE", Decimal("100"))
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(variant) == (1000, 1000)


def test_parity_variant_template_not_in_list(template, base):
    variant = _variant(template, base)
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"), min_quantity=Decimal("0"))
    line, listed = _both(variant)
    assert line == listed == 900


def test_bulk_query_count_is_constant(template, base):
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    for i in range(3):
        _base_rule(Product.objects.create(name=f"Simple {i}", **base), gross=Decimal("500"))
        _variant(template, base)
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))

    def count(n):
        products = list(Product.objects.select_related("uom").exclude(pk=template.pk).order_by("pk")[:n])
        with CaptureQueriesContext(connection) as ctx:
            ProductService.bulk_annotate_pricing(products)
        return len(ctx.captured_queries)

    assert count(2) == count(6)


def test_product_without_uom_returns_base_price(template, base):
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    Product.objects.filter(pk=template.pk).update(uom=None)
    p = Product.objects.get(pk=template.pk)
    res = PricingService.resolve_product_price(p, Decimal("1"), uom=None)
    assert (res.price_gross, res.source) == (1190, "BASE")
    assert res.rule == PricingRule.objects.get(product=template, layer="BASE")


def test_parity_open_product(base):
    product = Product.objects.create(name="Abierto", **base)
    _base_rule(product, "OPEN")
    line, listed = _both(product)
    assert line is None
    assert listed is None


def test_parity_surcharge_base_rule(template, base):
    variant = _variant(template, base, "SURCHARGE", Decimal("100"))
    assert _both(variant) == (1290, 1290)
    res = PricingService.resolve_product_price(variant, Decimal("1"), uom=base["uom"])
    assert res.rule == PricingRule.objects.get(product=variant, layer="BASE")
    assert res.source == "BASE"


def test_parity_variant_inherits_open_template(base):
    template = Product.objects.create(name="Plantilla abierta", **base)
    _base_rule(template, "OPEN")
    assert _both(_variant(template, base)) == (None, None)


def test_bulk_without_base_annotates_none(base):
    product = Product.objects.create(name="Sin base", **base)
    p = Product.objects.select_related("uom").get(pk=product.pk)
    ProductService.bulk_annotate_pricing([p])
    assert (p.annotated_effective_price, p.annotated_effective_price_net) == (None, None)


def test_line_reuses_cached_template_without_extra_query(template, base):
    """Una variante con `parent_template` en caché no vuelve a pedir la plantilla (detalle, provenance)."""
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    variant = _variant(template, base)
    simple = Product.objects.select_related("uom").get(pk=template.pk)
    cached = Product.objects.select_related("uom", "parent_template").get(pk=variant.pk)

    def count(p):
        with CaptureQueriesContext(connection) as ctx:
            PricingService.resolve_product_price(p, Decimal("1"), uom=p.uom)
        return len(ctx.captured_queries)

    assert count(cached) == count(simple)


def test_parity_inactive_template(template, base):
    """Una plantilla archivada sigue dando su base y sus reglas a la variante (en línea y listado)."""
    variant = _variant(template, base)
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    Product.objects.filter(pk=template.pk).update(is_active=False)
    assert _both(variant) == (900, 900)


def test_parity_own_surcharge_over_open_template(base):
    template = Product.objects.create(name="Plantilla abierta", **base)
    _base_rule(template, "OPEN")
    variant = _variant(template, base, "SURCHARGE", Decimal("100"))
    assert _both(variant) == (None, None)


def test_template_surcharge_base_is_no_base(base):
    """Una plantilla con BASE SURCHARGE (I5 lo impide) no da un modo SURCHARGE sin bruto: no hay base."""
    from inventory.pricing_engine import NoBasePrice

    template = Product.objects.create(name="Plantilla mal", **base)
    _base_rule(template, "SURCHARGE", Decimal("100"))
    variant = _variant(template, base)
    p = Product.objects.select_related("uom").get(pk=variant.pk)
    with pytest.raises(NoBasePrice):
        PricingService.resolve_product_price(p, Decimal("1"), uom=p.uom)
