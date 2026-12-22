"""BillOfMaterialsService owns every write of BOM lines (ADR-0237)."""

from decimal import Decimal

import pytest

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials
from production.services import BillOfMaterialsService


@pytest.fixture
def env(db):
    units, _ = UoMCategory.objects.get_or_create(name="Unidades")
    unit, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": units})
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})

    def product(code, **kwargs):
        return Product.objects.create(
            name=code, internal_code=code, uom=unit, category=category, **kwargs
        )

    made = product("F", product_type=Product.Type.MANUFACTURABLE)
    return {"unit": unit, "product": product, "made": made}


def test_create_and_replace_drop_the_client_id_and_recreate_lines(env):
    a, b = env["product"]("A"), env["product"]("B")
    bom = BillOfMaterials.objects.create(product=env["made"], name="v1")
    first = BillOfMaterialsService.create_lines(
        bom, [{"id": 999, "component": a, "quantity": Decimal("2"), "uom": env["unit"]}]
    )
    assert first[0].pk != 999

    BillOfMaterialsService.replace_lines(
        bom, [{"component": b, "quantity": Decimal("1"), "uom": env["unit"]}]
    )
    assert [line.component_id for line in bom.lines.all()] == [b.id]


def test_clone_keeps_every_field_including_sequence(env):
    a = env["product"]("A")
    source = BillOfMaterials.objects.create(product=env["made"], name="src")
    BillOfMaterialsService.create_lines(
        source,
        [
            {
                "component": a,
                "quantity": Decimal("3"),
                "uom": env["unit"],
                "sequence": 40,
                "is_outsourced": True,
                "unit_price": 500,
                "document_type": "BOLETA",
            }
        ],
    )
    target = BillOfMaterials.objects.create(product=env["product"]("G"), name="dst")
    BillOfMaterialsService.clone_lines(source, target)

    line = target.lines.get()
    assert (line.component_id, line.quantity, line.sequence) == (a.id, Decimal("3"), 40)
    assert (line.is_outsourced, line.unit_price, line.document_type) == (True, 500, "BOLETA")


def test_component_stock_is_what_is_available(env):
    from inventory.models import Stock, Warehouse
    from production.models import WorkOrder, WorkOrderMaterial
    from production.serializers import BillOfMaterialsLineSerializer

    paper = env["product"]("PAP")
    Stock.objects.create(
        product=paper,
        warehouse=Warehouse.objects.create(name="B", code="WH-B"),
        quantity=Decimal("10"),
    )
    ot = WorkOrder.objects.create(description="OT")
    WorkOrderMaterial.objects.create(
        work_order=ot, component=paper, quantity_planned=Decimal("4"), uom=env["unit"]
    )
    bom = BillOfMaterials.objects.create(product=env["made"], name="v1")
    (line,) = BillOfMaterialsService.create_lines(
        bom, [{"component": paper, "quantity": Decimal("1"), "uom": env["unit"]}]
    )
    assert BillOfMaterialsLineSerializer(line).data["component_stock"] == 6.0
