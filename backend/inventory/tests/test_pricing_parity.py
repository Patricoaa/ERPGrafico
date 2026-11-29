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


@pytest.fixture
def template(base):
    return Product.objects.create(name="Plantilla", sale_price_gross=Decimal("1190"), **base)


def _variant(template, base, **kw):
    return Product.objects.create(name=f"Variante {kw.get('price_inheritance_mode')}", parent_template=template, **base, **kw)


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
    variant = _variant(template, base, price_inheritance_mode="INHERIT")
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(variant) == (900, 900)


def test_parity_override_variant_ignores_template_rule(template, base):
    variant = _variant(template, base, price_inheritance_mode="OVERRIDE", sale_price_gross=Decimal("1500"))
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(variant) == (1500, 1500)


def test_parity_inactive_template_rule_ignored(template, base):
    variant = _variant(template, base, price_inheritance_mode="INHERIT")
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"), active=False)
    assert _both(variant) == (1190, 1190)


def test_parity_surcharge_variant(template, base):
    variant = _variant(template, base, price_inheritance_mode="SURCHARGE", price_surcharge_gross=Decimal("100"))
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    assert _both(variant) == (1000, 1000)


def test_parity_variant_template_not_in_list(template, base):
    variant = _variant(template, base, price_inheritance_mode="INHERIT")
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"), min_quantity=Decimal("0"))
    line, listed = _both(variant)
    assert line == listed == 900


def test_bulk_query_count_is_constant(template, base):
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    for i in range(3):
        Product.objects.create(name=f"Simple {i}", sale_price_gross=Decimal("500"), **base)
        _variant(template, base, price_inheritance_mode="INHERIT")
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))

    def count(n):
        products = list(Product.objects.select_related("uom").exclude(pk=template.pk).order_by("pk")[:n])
        with CaptureQueriesContext(connection) as ctx:
            ProductService.bulk_annotate_pricing(products)
        return len(ctx.captured_queries)

    assert count(2) == count(6)


def test_product_without_uom_returns_list_price(template, base):
    _rule(product=template, uom=base["uom"], fixed_price_gross=Decimal("900"))
    Product.objects.filter(pk=template.pk).update(uom=None)
    p = Product.objects.get(pk=template.pk)
    res = PricingService.resolve_product_price(p, Decimal("1"), uom=None)
    assert (res.price_gross, res.source) == (1190, "LIST")


def test_line_reuses_cached_template_without_extra_query(template, base):
    """Una variante con `parent_template` en caché no vuelve a pedir la plantilla (detalle, provenance)."""
    from django.db import connection
    from django.test.utils import CaptureQueriesContext

    variant = _variant(template, base, price_inheritance_mode="INHERIT")
    simple = Product.objects.select_related("uom").get(pk=template.pk)
    cached = Product.objects.select_related("uom", "parent_template").get(pk=variant.pk)

    def count(p):
        with CaptureQueriesContext(connection) as ctx:
            PricingService.resolve_product_price(p, Decimal("1"), uom=p.uom)
        return len(ctx.captured_queries)

    assert count(cached) == count(simple)
