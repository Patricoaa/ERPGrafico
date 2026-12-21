"""Open work orders reserve stock in the component's base unit (#829)."""

from decimal import Decimal

import pytest

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from inventory.reservations import open_ot_reservations
from inventory.services import ProductService
from production.models import WorkOrder, WorkOrderMaterial


@pytest.fixture
def env(db):
    units, _ = UoMCategory.objects.get_or_create(name="Unidades")
    unit, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": units})
    dozen = UoM.objects.create(name="docena", ratio=12, category=units)
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    paper = Product.objects.create(
        name="Papel",
        internal_code="PAP-R",
        product_type=Product.Type.STORABLE,
        uom=unit,
        category=category,
    )
    ot = WorkOrder.objects.create(description="OT")

    def plan(quantity, uom, consumed="0"):
        return WorkOrderMaterial.objects.create(
            work_order=ot,
            component=paper,
            quantity_planned=Decimal(quantity),
            quantity_consumed=Decimal(consumed),
            uom=uom,
        )

    return {"unit": unit, "dozen": dozen, "paper": paper, "plan": plan}


def test_a_material_planned_in_dozens_reserves_units(env):
    env["plan"]("2", env["dozen"])
    env["plan"]("5", env["unit"])
    assert open_ot_reservations([env["paper"].id])[env["paper"].id] == Decimal("29")


def test_only_what_is_left_to_consume_counts(env):
    env["plan"]("3", env["dozen"], consumed="1")
    assert open_ot_reservations([env["paper"].id])[env["paper"].id] == Decimal("24")


def test_the_three_readers_agree(env):
    env["plan"]("2", env["dozen"])
    paper = Product.objects.get(pk=env["paper"].pk)
    assert paper.get_qty_reserved() == Decimal("24")
    ProductService.bulk_annotate_reserved_qty([paper])
    assert paper.annotated_qty_reserved == Decimal("24")
