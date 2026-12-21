"""Product.get_manufacturable_quantity: yield, negative stock, services and unconvertible units (#829)."""

from decimal import Decimal

import pytest

from inventory.models import Product, ProductCategory, Stock, UoM, UoMCategory, Warehouse
from production.models import BillOfMaterials, BillOfMaterialsLine


@pytest.fixture
def env(db):
    units, _ = UoMCategory.objects.get_or_create(name="Unidades")
    weight, _ = UoMCategory.objects.get_or_create(name="Peso")
    unit, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": units})
    kg, _ = UoM.objects.get_or_create(name="kg", defaults={"ratio": 1, "category": weight})
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-MQ")

    def component(code, stock, **kwargs):
        product = Product.objects.create(
            name=code,
            internal_code=code,
            product_type=kwargs.pop("product_type", Product.Type.STORABLE),
            uom=kwargs.pop("uom", unit),
            category=category,
            **kwargs,
        )
        if stock is not None:
            Stock.objects.create(product=product, warehouse=warehouse, quantity=Decimal(stock))
        return product

    product = Product.objects.create(
        name="Fabricado",
        internal_code="F-MQ",
        product_type=Product.Type.MANUFACTURABLE,
        uom=unit,
        category=category,
    )
    bom = BillOfMaterials.objects.create(product=product, name="BOM", active=True)

    def line(comp, quantity, **kwargs):
        return BillOfMaterialsLine.objects.create(
            bom=bom, component=comp, quantity=Decimal(quantity), **kwargs
        )

    return {
        "unit": unit,
        "kg": kg,
        "product": product,
        "bom": bom,
        "component": component,
        "line": line,
    }


def quantity(env):
    return Product.objects.get(pk=env["product"].pk).get_manufacturable_quantity()


def test_minimum_across_lines(env):
    env["line"](env["component"]("A", "10"), "2")
    env["line"](env["component"]("B", "9"), "3")
    assert quantity(env) == 3.0


def test_yield_multiplies_what_a_batch_makes(env):
    env["bom"].yield_quantity = Decimal("10")
    env["bom"].save()
    env["line"](env["component"]("A", "10"), "2")
    # 5 batches of 10 units
    assert quantity(env) == 50.0


def test_yield_in_another_unit_is_converted_to_the_product_unit(env):
    dozen = UoM.objects.create(name="docena", ratio=12, category=env["unit"].category)
    env["bom"].yield_quantity = Decimal("1")
    env["bom"].yield_uom = dozen
    env["bom"].save()
    env["line"](env["component"]("A", "4"), "1")
    assert quantity(env) == 48.0


def test_negative_stock_is_no_capacity(env):
    env["line"](env["component"]("A", "-5"), "1")
    assert quantity(env) == 0.0


def test_service_and_outsourced_lines_do_not_limit(env):
    env["line"](env["component"]("A", "6"), "2")
    env["line"](env["component"]("SRV", None, product_type=Product.Type.SERVICE), "1")
    env["line"](env["component"]("OUT", None), "1", is_outsourced=True, unit_price=100)
    assert quantity(env) == 3.0


def test_only_services_leave_it_unconstrained(env):
    env["line"](env["component"]("SRV", None, product_type=Product.Type.SERVICE), "1")
    assert quantity(env) is None


def test_unconvertible_units_make_it_not_manufacturable(env):
    env["line"](env["component"]("A", "100"), "1", uom=env["kg"])
    env["line"](env["component"]("B", "100"), "1")
    assert quantity(env) == 0.0
