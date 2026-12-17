"""Integridad de datos de la OT: unidad de fabricación, materiales y comando de revisión."""

from decimal import Decimal
from io import StringIO

import pytest
from django.core.exceptions import ValidationError
from django.core.management import call_command

from inventory.models import Location, Product, ProductCategory, UoM, UoMCategory, Warehouse
from production.models import WorkOrder, WorkOrderMaterial
from production.services import WorkOrderService
from workflow.models import Task
from workflow.services import WorkflowService

pytestmark = pytest.mark.django_db


@pytest.fixture
def shop():
    category = UoMCategory.objects.create(name="Unidades")
    unit = UoM.objects.create(name="Un", category=category, ratio=1)
    hundred = UoM.objects.create(name="Ciento", category=category, ratio=100)
    product_category = ProductCategory.objects.create(name="Impresos", prefix="IMP")
    warehouse = Warehouse.objects.create(name="Bodega", code="B1")
    Location.objects.create(name="Principal", location_type="INTERNAL", warehouse=warehouse)
    Location.objects.create(name="Producción", location_type="PRODUCTION", warehouse=warehouse)
    common = {"category": product_category, "uom": unit, "track_inventory": True}
    product = Product.objects.create(name="Folleto", product_type="MANUFACTURABLE", **common)
    paper = Product.objects.create(name="Papel", product_type="STORABLE", **common)

    def _order(uom=unit, **stage_data):
        return WorkOrderService.create_manual(
            product, 10, "Folletos", uom=uom, warehouse=warehouse, stage_data=stage_data or None
        )

    return {"order": _order, "product": product, "paper": paper, "unit": unit, "hundred": hundred}


def _finish(order, user):
    WorkOrderService.transition_to(order, "RECTIFICATION")
    approval = Task.objects.get(object_id=order.pk, task_type="OT_RECTIFICATION_APPROVAL")
    WorkflowService.complete_task(approval, user)
    WorkOrderService.transition_to(order, "FINISHED")


def test_finishing_a_manual_order_receives_stock_in_its_own_unit(shop, admin_user):
    order = shop["order"](uom=shop["hundred"])

    _finish(order, admin_user)

    assert shop["product"].qty_on_hand == Decimal("1000")


@pytest.mark.parametrize("status", [WorkOrder.Status.FINISHED, WorkOrder.Status.CANCELLED])
def test_closed_order_rejects_material_changes(shop, status):
    order = shop["order"]()
    material = WorkOrderService.add_material(order, shop["paper"], Decimal("2"))
    order.status = status
    order.save()

    with pytest.raises(ValidationError, match="cerrada"):
        WorkOrderService.add_material(order, shop["paper"], Decimal("1"))
    with pytest.raises(ValidationError, match="cerrada"):
        WorkOrderService.update_material(
            work_order=order, material_id=material.pk, quantity=Decimal("5")
        )
    with pytest.raises(ValidationError, match="cerrada"):
        WorkOrderService.remove_material(order, material.pk)


@pytest.mark.parametrize("quantity", [Decimal("0"), Decimal("-3")])
def test_material_quantity_must_be_positive(shop, quantity):
    order = shop["order"]()

    with pytest.raises(ValidationError, match="mayor que cero"):
        WorkOrderService.add_material(order, shop["paper"], quantity)
    material = WorkOrderService.add_material(order, shop["paper"], Decimal("2"))
    with pytest.raises(ValidationError, match="mayor que cero"):
        WorkOrderService.update_material(
            work_order=order, material_id=material.pk, quantity=quantity
        )


def test_audit_command_reports_without_changing_anything(shop):
    skipped = shop["order"](phases={"prepress": True, "press": True})
    WorkOrderService.transition_to(skipped, "PREPRESS")
    Task.objects.filter(object_id=skipped.pk, task_type="OT_PREPRESS_APPROVAL").update(
        status=Task.Status.CANCELLED
    )
    WorkOrder.objects.filter(pk=skipped.pk).update(current_stage="PRESS")
    converted = shop["order"](uom=shop["hundred"])
    WorkOrder.objects.filter(pk=converted.pk).update(status="FINISHED", current_stage="FINISHED")
    negative = shop["order"]()
    WorkOrderMaterial.objects.create(
        work_order=negative, component=shop["paper"], quantity_planned=-3, uom=shop["unit"]
    )
    before = list(WorkOrder.objects.order_by("pk").values("pk", "status", "current_stage"))
    out = StringIO()

    call_command("audit_work_orders", stdout=out)

    report = out.getvalue()
    assert f"avanzó sin aprobación: OT-{skipped.number}" in report
    assert f"terminada en otra unidad: OT-{converted.number}" in report
    assert f"material sin cantidad válida: OT-{negative.number}" in report
    assert list(WorkOrder.objects.order_by("pk").values("pk", "status", "current_stage")) == before


def test_scaled_quantities_are_rounded_to_two_decimals(shop):
    from production.models import BillOfMaterials, BillOfMaterialsLine

    bom = BillOfMaterials.objects.create(
        product=shop["product"], active=True, yield_quantity=3, yield_uom=shop["unit"]
    )
    BillOfMaterialsLine.objects.create(
        bom=bom, component=shop["paper"], quantity=1, uom=shop["unit"]
    )

    order = shop["order"]()

    assert order.materials.get().quantity_planned == Decimal("3.33")


def test_a_typed_quantity_admits_two_decimals(shop, admin_user):
    from rest_framework.test import APIClient

    order = shop["order"]()
    client = APIClient()
    client.force_authenticate(user=admin_user)

    response = client.post(
        f"/api/production/orders/{order.pk}/add_material/",
        {"product_id": shop["paper"].pk, "quantity": "1.255", "uom_id": shop["unit"].pk},
        format="json",
    )

    assert response.status_code == 400, response.data
    assert "2 decimales" in response.data["error"]
