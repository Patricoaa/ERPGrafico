"""OT creation proposes the first material with stock and keeps a stable group (ADR-0237, #832)."""

from decimal import Decimal

import pytest

from inventory.models import Product, ProductCategory, Stock, UoM, UoMCategory, Warehouse
from production.models import (
    BillOfMaterials,
    BillOfMaterialsLine,
    BillOfMaterialsLineSubstitute,
)
from production.services import WorkOrderService


@pytest.fixture
def env(db):
    units, _ = UoMCategory.objects.get_or_create(name="Unidades")
    unit, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": units})
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-OT")
    other = Warehouse.objects.create(name="Otra", code="WH-OT2")

    def product(code, stock=None, cost=0, where=warehouse, **kwargs):
        p = Product.objects.create(
            name=code, internal_code=code, uom=unit, category=category, cost_price=cost, **kwargs
        )
        if stock is not None:
            Stock.objects.create(product=p, warehouse=where, quantity=Decimal(stock))
        return p

    made = product("F", product_type=Product.Type.MANUFACTURABLE)
    bom = BillOfMaterials.objects.create(product=made, name="b", active=True)

    def line(component, quantity="2", subs=()):
        ln = BillOfMaterialsLine.objects.create(
            bom=bom, component=component, quantity=Decimal(quantity), uom=unit
        )
        for i, (comp, factor) in enumerate(subs):
            BillOfMaterialsLineSubstitute.objects.create(
                line=ln, component=comp, priority=i + 1, quantity_factor=Decimal(factor)
            )
        return ln

    def make_ot(qty=1):
        return WorkOrderService.create_manual(
            made, Decimal(qty), "OT", uom=unit, warehouse=warehouse
        )

    return {"unit": unit, "product": product, "line": line, "make_ot": make_ot, "other": other}


def materials(ot):
    return list(ot.materials.order_by("bom_line_group"))


def test_the_primary_is_kept_when_it_has_stock(env):
    primary = env["product"]("PRIM", stock="10", cost=100)
    env["line"](primary, subs=[(env["product"]("EQ", stock="10", cost=80), "1")])
    (mat,) = materials(env["make_ot"]())
    assert mat.component_id == primary.id
    assert mat.primary_component_id == primary.id
    assert mat.bom_line_group == 1
    assert mat.standard_unit_cost == Decimal("100")


def test_the_first_equivalent_with_stock_is_proposed_when_the_primary_runs_short(env):
    primary = env["product"]("PRIM", stock="1", cost=100)
    empty = env["product"]("EQ1", stock="0", cost=70)
    ok = env["product"]("EQ2", stock="10", cost=60)
    env["line"](primary, subs=[(empty, "1"), (ok, "1")])
    (mat,) = materials(env["make_ot"]())
    assert mat.component_id == ok.id
    assert mat.primary_component_id == primary.id
    assert mat.unit_cost_snapshot == Decimal("60")  # what is really planned to be used
    assert mat.standard_unit_cost == Decimal("100")  # what the recipe says it should cost


def test_the_equivalent_quantity_uses_its_factor(env):
    primary = env["product"]("PRIM", stock="0", cost=90)
    eq = env["product"]("EQ", stock="10", cost=60)
    env["line"](primary, quantity="2", subs=[(eq, "1.5")])
    (mat,) = materials(env["make_ot"](qty=2))
    assert mat.component_id == eq.id
    assert mat.quantity_planned == Decimal("6.00")  # 2 per unit * 2 units * 1.5
    assert mat.standard_unit_cost == Decimal("60")  # 90 / 1.5


def test_the_primary_stays_when_no_material_covers_the_quantity(env):
    primary = env["product"]("PRIM", stock="1", cost=100)
    env["line"](primary, subs=[(env["product"]("EQ", stock="1", cost=80), "1")])
    (mat,) = materials(env["make_ot"]())
    assert mat.component_id == primary.id


def test_only_the_stock_of_the_ot_warehouse_counts(env):
    primary = env["product"]("PRIM", stock="0", cost=100)
    elsewhere = env["product"]("EQ", stock="50", cost=80, where=env["other"])
    env["line"](primary, subs=[(elsewhere, "1")])
    (mat,) = materials(env["make_ot"]())
    assert mat.component_id == primary.id


def test_every_line_gets_its_own_stable_group(env):
    env["line"](env["product"]("A", stock="10"))
    env["line"](env["product"]("B", stock="10"))
    mats = materials(env["make_ot"]())
    assert [m.bom_line_group for m in mats] == [1, 2]
