"""Manufacturable quantity with equivalents costs the same queries whatever the row count (I14)."""

from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from inventory.models import Product, ProductCategory, Stock, UoM, UoMCategory, Warehouse
from inventory.selectors import products_with_availability_data
from inventory.services import ProductService
from production.models import BillOfMaterials, BillOfMaterialsLine, BillOfMaterialsLineSubstitute


@pytest.fixture
def build(db):
    units, _ = UoMCategory.objects.get_or_create(name="Unidades")
    unit, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": units})
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-EQ")
    counter = iter(range(1000))

    def make(kind):
        n = next(counter)
        product = Product.objects.create(
            name=f"{kind}{n}",
            internal_code=f"{kind}{n}",
            uom=unit,
            category=category,
            product_type=(Product.Type.MANUFACTURABLE if kind == "F" else Product.Type.STORABLE),
        )
        if kind != "F":
            Stock.objects.create(product=product, warehouse=warehouse, quantity=Decimal("10"))
        return product

    def manufacturable(equivalents):
        product = make("F")
        bom = BillOfMaterials.objects.create(product=product, name="b", active=True)
        line = BillOfMaterialsLine.objects.create(
            bom=bom, component=make("C"), quantity=Decimal("2"), uom=unit
        )
        for i in range(equivalents):
            BillOfMaterialsLineSubstitute.objects.create(
                line=line, component=make("E"), priority=i + 1
            )
        return product

    return manufacturable


def _listing_queries():
    with CaptureQueriesContext(connection) as ctx:
        products = list(products_with_availability_data().filter(product_type="MANUFACTURABLE"))
        ProductService.bulk_annotate_reserved_qty(products)
        quantities = [p.get_manufacturable_quantity() for p in products]
    return len(ctx), quantities


def test_availability_listing_does_not_grow_with_products_or_equivalents(build):
    build(2)
    one, qty = _listing_queries()
    assert qty == [15.0]  # (10 + 10 + 10) units of material, 2 per batch
    for _ in range(3):
        build(3)
    many, quantities = _listing_queries()
    assert len(quantities) == 4
    assert many == one
