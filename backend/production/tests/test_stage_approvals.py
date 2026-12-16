"""Ciclo de las aprobaciones de etapa de una OT (ADR-0229)."""

import pytest
from django.core.exceptions import ValidationError

from inventory.models import Product, ProductCategory, UoM, UoMCategory, Warehouse
from production.serializers import WorkOrderSerializer
from production.services import WorkOrderService
from workflow.models import Task, TaskEvent
from workflow.services import WorkflowService

pytestmark = pytest.mark.django_db


@pytest.fixture
def user(django_user_model):
    return django_user_model.objects.create_superuser("approver", "a@example.com", "x")


@pytest.fixture
def make_order():
    category = UoMCategory.objects.create(name="Unidades")
    uom = UoM.objects.create(name="Un", category=category, ratio=1)
    product_category = ProductCategory.objects.create(name="Impresos", prefix="IMP")
    Warehouse.objects.create(name="Bodega", code="B1")
    product = Product.objects.create(
        name="Folleto",
        category=product_category,
        product_type="MANUFACTURABLE",
        uom=uom,
        track_inventory=True,
    )

    def _make(**stage_data):
        phases = {"prepress": True, "press": True, "postpress": True}
        return WorkOrderService.create_manual(
            product, 10, "Folletos", uom=uom, stage_data={"phases": phases, **stage_data}
        )

    return _make


def _go(order, stage, user):
    WorkOrderService.transition_to(order, stage, user=user, notes="motivo")


def _task(order, stage):
    return Task.objects.get(task_type=f"OT_{stage}_APPROVAL", object_id=order.pk)


def _approve(order, stage, user, **kwargs):
    WorkflowService.complete_task(_task(order, stage), user, **kwargs)


def test_design_approval_asks_for_comment_and_evidence(make_order, user):
    order = make_order(design_needed=True)
    _go(order, "PREPRESS", user)

    requirements = WorkOrderSerializer(order).data["workflow_tasks"][-1]["requirements"]
    assert set(requirements) == {"comment", "evidence"}
    with pytest.raises(ValueError, match="comentario"):
        _approve(order, "PREPRESS", user, notes="   ")
    with pytest.raises(ValueError, match="Adjunte"):
        _approve(order, "PREPRESS", user, notes="Aprobado por correo")


def test_reentering_a_later_stage_lets_the_same_user_approve_again(make_order, user):
    order = make_order()
    for stage in ("PREPRESS", "PRESS"):
        _go(order, stage, user)
        _approve(order, stage, user)
    _go(order, "POSTPRESS", user)

    _go(order, "PREPRESS", user)
    _approve(order, "PREPRESS", user)
    _go(order, "PRESS", user)
    _approve(order, "PRESS", user)

    assert _task(order, "PRESS").status == Task.Status.COMPLETED


def test_cancelled_approval_is_required_again(make_order, user):
    order = make_order()
    _go(order, "PREPRESS", user)
    _approve(order, "PREPRESS", user)
    _go(order, "PRESS", user)
    _go(order, "PREPRESS", user)  # cancels the pending press approval
    _approve(order, "PREPRESS", user)
    _go(order, "PRESS", user)

    assert _task(order, "PRESS").status == Task.Status.PENDING
    with pytest.raises(ValidationError, match="aprobaciones pendientes"):
        _go(order, "POSTPRESS", user)


def test_rejected_approval_can_be_restarted_in_place(make_order, user):
    order = make_order()
    _go(order, "PREPRESS", user)
    WorkflowService.reject_task(task=_task(order, "PREPRESS"), user=user, notes="Color mal")

    WorkOrderService.restart_stage_approval(order, user=user, reason="Se corrigió el color")

    task = _task(order, "PREPRESS")
    assert task.status == Task.Status.PENDING
    assert task.events.filter(action=TaskEvent.Action.REOPENED, notes="Se corrigió el color")
    _approve(order, "PREPRESS", user)


def test_restart_needs_a_rejected_or_cancelled_approval(make_order, user):
    order = make_order()
    _go(order, "PREPRESS", user)

    with pytest.raises(ValidationError, match="no está rechazada"):
        WorkOrderService.restart_stage_approval(order, user=user, reason="x")


def test_design_requirement_is_fixed_once_prepress_starts(make_order, user):
    order = make_order(design_needed=True)
    _go(order, "PREPRESS", user)

    with pytest.raises(ValidationError, match="diseño"):
        WorkOrderService.update_mfg_section(order, "prepress", {"design_needed": False}, user=user)

    WorkOrderService.update_mfg_section(
        order, "prepress", {"design_needed": True, "prepress_specs": "CMYK"}, user=user
    )
