"""Vista previa de anular una OT y su coincidencia con la anulación (issue #999)."""

from datetime import date

import pytest
from django.core.exceptions import ValidationError

from billing.models import Invoice
from contacts.models import Contact
from inventory.models import Warehouse
from production.models import WorkOrder
from production.services import WorkOrderService
from purchasing.models import PurchaseOrder, PurchaseReceipt
from workflow.models import Task

pytestmark = pytest.mark.django_db
Stage = WorkOrder.Stage


@pytest.fixture
def purchase_order(db):
    supplier = Contact.objects.create(name="Proveedor 999", tax_id="76111111-1")

    def make(work_order, status):
        return PurchaseOrder.objects.create(supplier=supplier, work_order=work_order, status=status)

    return make


def _impact(client, work_order):
    response = client.get(f"/api/production/orders/{work_order.pk}/annul_impact/")
    assert response.status_code == 200
    return response.json()


def test_impact_lists_what_the_annulment_cancels(api_client, work_order_factory, purchase_order):
    wo = work_order_factory(current_stage=Stage.MATERIAL_ASSIGNMENT)
    draft, confirmed = purchase_order(wo, "DRAFT"), purchase_order(wo, "CONFIRMED")
    purchase_order(wo, "CANCELLED")
    WorkOrderService.transition_to(wo, Stage.MATERIAL_APPROVAL)
    open_tasks = Task.objects.filter(object_id=wo.pk, status__in=["PENDING", "IN_PROGRESS"]).count()

    impact = _impact(api_client, wo)

    assert impact["blocked_reason"] is None
    assert {po["id"] for po in impact["purchase_orders_affected"]} == {draft.pk, confirmed.pk}
    assert impact["open_tasks_count"] == open_tasks > 0


def test_annulling_cancels_a_confirmed_purchase_order(
    api_client, work_order_factory, purchase_order
):
    """La OC se cancelaba sin motivo, obligatorio si está confirmada, y la anulación fallaba."""
    wo = work_order_factory(current_stage=Stage.MATERIAL_ASSIGNMENT)
    po = purchase_order(wo, "CONFIRMED")

    response = api_client.post(
        f"/api/production/orders/{wo.pk}/annul/", {"notes": "Cliente desistió"}, format="json"
    )

    assert response.status_code == 200, response.content
    po.refresh_from_db()
    wo.refresh_from_db()
    assert (po.status, wo.status) == ("CANCELLED", "CANCELLED")


@pytest.mark.parametrize(
    "state",
    [
        {"current_stage": Stage.FINISHED, "status": "FINISHED"},
        {"current_stage": Stage.RECTIFICATION, "status": "IN_PROGRESS"},
    ],
)
def test_impact_explains_a_stage_that_blocks(api_client, work_order_factory, state):
    wo = work_order_factory(**state)

    reason = _impact(api_client, wo)["blocked_reason"]

    assert "No se puede anular" in reason
    with pytest.raises(ValidationError, match="No se puede anular"):
        WorkOrderService.annul_work_order(wo, notes="x")


def test_a_received_purchase_order_without_invoice_is_reverted(
    api_client, work_order_factory, purchase_order
):
    wo = work_order_factory(current_stage=Stage.MATERIAL_ASSIGNMENT)
    receipt = PurchaseReceipt.objects.create(
        purchase_order=purchase_order(wo, "CONFIRMED"),
        warehouse=Warehouse.objects.create(name="Bodega 999", code="B999"),
        receipt_date=date(2026, 12, 1),
        status="CONFIRMED",
    )
    assert _impact(api_client, wo)["blocked_reason"] is None

    WorkOrderService.annul_work_order(wo, notes="x")

    receipt.refresh_from_db()
    assert receipt.status == "CANCELLED"


def test_a_received_and_invoiced_purchase_order_blocks(
    api_client, work_order_factory, purchase_order
):
    wo = work_order_factory(current_stage=Stage.MATERIAL_ASSIGNMENT)
    po = purchase_order(wo, "CONFIRMED")
    warehouse = Warehouse.objects.create(name="Bodega 999", code="B999")
    PurchaseReceipt.objects.create(
        purchase_order=po, warehouse=warehouse, receipt_date=date(2026, 12, 1), status="CONFIRMED"
    )
    Invoice.objects.create(
        purchase_order=po,
        contact=po.supplier,
        dte_type="PURCHASE_INV",
        number="77",
        status="POSTED",
    )

    assert po.display_id in _impact(api_client, wo)["blocked_reason"]
    with pytest.raises(ValidationError, match="No se puede anular"):
        WorkOrderService.annul_work_order(wo, notes="x")
