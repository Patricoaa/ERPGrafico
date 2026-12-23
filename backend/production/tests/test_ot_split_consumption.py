"""A BOM line no single material covers is split by priority across materials (ADR-0237, #833)."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from production.models import WorkOrder, WorkOrderMaterial
from production.services import WorkOrderService
from production.tests.test_ot_equivalent_selection import env  # noqa: F401


def rows(ot):
    return list(ot.materials.order_by("id"))


def test_a_line_no_material_covers_alone_is_split_by_priority(env):  # noqa: F811
    primary = env["product"]("PRIM", stock="3", cost=100)
    eq1 = env["product"]("EQ1", stock="4", cost=80)
    eq2 = env["product"]("EQ2", stock="5", cost=60)
    env["line"](primary, quantity="10", subs=[(eq1, "1"), (eq2, "1")])
    found = rows(env["make_ot"]())
    assert [(m.component_id, m.quantity_planned) for m in found] == [
        (primary.id, Decimal("3.00")),
        (eq1.id, Decimal("4.00")),
        (eq2.id, Decimal("3.00")),
    ]
    assert {m.bom_line_group for m in found} == {1}
    assert sum(m.quantity_planned for m in found) == Decimal("10")


def test_the_split_respects_the_factor_and_the_rows_add_up(env):  # noqa: F811
    primary = env["product"]("PRIM", stock="3", cost=100)
    eq = env["product"]("EQ", stock="15", cost=60)
    env["line"](primary, quantity="10", subs=[(eq, "2")])
    first, second = rows(env["make_ot"]())
    assert first.quantity_planned == Decimal("3.00")
    # 7 left in primary terms, at 2 of the equivalent per primary unit
    assert second.quantity_planned == Decimal("14.00")
    assert second.equivalence_factor == Decimal("2")
    total = first.quantity_planned + second.quantity_planned / second.equivalence_factor
    assert total == Decimal("10")


def test_a_shortfall_stays_on_the_primary_when_even_the_sum_falls_short(env):  # noqa: F811
    primary = env["product"]("PRIM", stock="3")
    eq = env["product"]("EQ", stock="2")
    env["line"](primary, quantity="10", subs=[(eq, "1")])
    (only,) = rows(env["make_ot"]())
    assert only.component_id == primary.id
    assert only.quantity_planned == Decimal("10.00")


def _three(env):  # noqa: F811
    primary = env["product"]("PRIM", stock="3", cost=100)
    eq1 = env["product"]("EQ1", stock="8", cost=80)
    eq2 = env["product"]("EQ2", stock="9", cost=60)
    env["line"](primary, quantity="10", subs=[(eq1, "1"), (eq2, "1")])
    return primary, eq1, eq2


def test_update_volume_splits_the_group_again(env):  # noqa: F811
    primary, eq1, eq2 = _three(env)
    ot = env["make_ot"]()
    assert [m.quantity_planned for m in rows(ot)] == [Decimal("3.00"), Decimal("7.00")]
    WorkOrderService.update_volume(ot, 1.5, env["unit"].id)
    assert [(m.component_id, m.quantity_planned) for m in rows(ot)] == [
        (primary.id, Decimal("3.00")),
        (eq1.id, Decimal("8.00")),
        (eq2.id, Decimal("4.00")),
    ]


def test_update_volume_can_collapse_the_group_to_one_row(env):  # noqa: F811
    _primary, eq1, _eq2 = _three(env)
    ot = env["make_ot"]()
    WorkOrderService.update_volume(ot, 0.5, env["unit"].id)
    assert [(m.component_id, m.quantity_planned) for m in rows(ot)] == [(eq1.id, Decimal("5.00"))]


def test_changing_to_a_material_already_in_the_group_is_rejected(env):  # noqa: F811
    _primary, eq1, _eq2 = _three(env)
    ot = env["make_ot"]()
    first = rows(ot)[0]
    with pytest.raises(ValidationError):
        WorkOrderService.change_material(work_order=ot, material_id=first.id, component_id=eq1.id)


def test_add_group_material_creates_a_row_with_zero_planned_in_rectification(env):  # noqa: F811
    primary = env["product"]("PRIM", stock="30")
    eq = env["product"]("EQ", stock="50")
    env["line"](primary, quantity="10", subs=[(eq, "1")])
    ot = env["make_ot"]()
    (base,) = rows(ot)
    with pytest.raises(ValidationError):  # only while rectifying
        WorkOrderService.add_group_material(work_order=ot, material_id=base.id, component_id=eq.id)
    ot.current_stage = WorkOrder.Stage.RECTIFICATION
    ot.save(update_fields=["current_stage"])
    created = WorkOrderService.add_group_material(
        work_order=ot, material_id=base.id, component_id=eq.id
    )
    assert created.quantity_planned == 0
    assert created.bom_line_group == base.bom_line_group
    assert created.component_id == eq.id
    with pytest.raises(ValidationError):  # one row per material
        WorkOrderService.add_group_material(work_order=ot, material_id=base.id, component_id=eq.id)
    # the real quantity can then be declared on both rows
    WorkOrderService.rectify_production(
        ot,
        material_adjustments=[
            {"material_id": base.id, "actual_quantity": "6"},
            {"material_id": created.id, "actual_quantity": "4"},
        ],
    )
    assert WorkOrderMaterial.objects.get(pk=created.id).quantity_actual == Decimal("4")
