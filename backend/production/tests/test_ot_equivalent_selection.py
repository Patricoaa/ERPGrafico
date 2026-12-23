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
    env["line"](primary, subs=[(env["product"]("EQ", stock="0.5", cost=80), "1")])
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


# ── Cambio manual del material (ADR-0237, #832) ───────────────────────────────


def _ot_with_equivalent(env, *, qty=2, factor="1.5", stock_primary="10", stock_eq="10"):
    primary = env["product"]("PRIM", stock=stock_primary, cost=90)
    eq = env["product"]("EQ", stock=stock_eq, cost=60)
    env["line"](primary, quantity="2", subs=[(eq, factor)])
    ot = env["make_ot"](qty=qty)
    return ot, primary, eq, ot.materials.get()


def test_changing_to_an_equivalent_follows_its_factor_cost_and_group(env):
    ot, primary, eq, mat = _ot_with_equivalent(env)
    assert mat.component_id == primary.id and mat.quantity_planned == Decimal("4.00")

    WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=eq.id)

    mat.refresh_from_db()
    assert mat.component_id == eq.id
    assert mat.quantity_planned == Decimal("6.00")  # 4 * 1.5
    assert mat.unit_cost_snapshot == Decimal("60")
    assert mat.standard_unit_cost == Decimal("60")  # 90 / 1.5
    assert mat.equivalence_factor == Decimal("1.5")
    assert mat.primary_component_id == primary.id
    assert mat.bom_line_group == 1
    from production.models import WorkOrderHistory

    assert WorkOrderHistory.objects.filter(
        work_order=ot, notes__contains="cambiado por 'EQ'"
    ).exists()


def test_changing_back_to_the_primary_restores_the_plan(env):
    ot, primary, eq, mat = _ot_with_equivalent(env)
    WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=eq.id)
    WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=primary.id)
    mat.refresh_from_db()
    assert mat.component_id == primary.id
    assert mat.quantity_planned == Decimal("4.00")
    assert mat.standard_unit_cost == Decimal("90")


def test_the_reservation_moves_with_the_material(env):
    from inventory.reservations import open_ot_reservations

    ot, primary, eq, mat = _ot_with_equivalent(env)
    assert open_ot_reservations([primary.id, eq.id]) == {primary.id: Decimal("4.00")}
    WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=eq.id)
    assert open_ot_reservations([primary.id, eq.id]) == {eq.id: Decimal("6.00")}


def test_a_material_outside_the_line_is_rejected(env):
    from django.core.exceptions import ValidationError

    ot, _, _, mat = _ot_with_equivalent(env)
    stranger = env["product"]("OTHER", stock="10")
    with pytest.raises(ValidationError, match="no es equivalente"):
        WorkOrderService.change_material(
            work_order=ot, material_id=mat.id, component_id=stranger.id
        )


def test_a_line_without_equivalents_or_a_manual_row_cannot_change(env):
    from django.core.exceptions import ValidationError

    plain = env["product"]("PLAIN", stock="10")
    env["line"](plain)
    ot = env["make_ot"]()
    (mat,) = materials(ot)
    with pytest.raises(ValidationError, match="no tiene equivalentes"):
        WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=plain.id)
    mat.source = "MANUAL"
    mat.save()
    with pytest.raises(ValidationError, match="no tiene equivalentes"):
        WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=plain.id)


def test_a_closed_ot_cannot_change_material(env):
    from django.core.exceptions import ValidationError

    from production.models import WorkOrder

    ot, _, eq, mat = _ot_with_equivalent(env)
    ot.status = WorkOrder.Status.FINISHED
    ot.save(update_fields=["status"])
    with pytest.raises(ValidationError, match="cerrada"):
        WorkOrderService.change_material(work_order=ot, material_id=mat.id, component_id=eq.id)


def test_the_options_list_each_material_with_what_it_has_available(env):
    # The primary (3 on hand) cannot cover the 4 needed, so the OT starts on the equivalent.
    ot, primary, eq, mat = _ot_with_equivalent(env, stock_primary="3", stock_eq="10")
    assert mat.component_id == eq.id
    options = WorkOrderService.material_options(ot)
    by_component = {o["component_id"]: o for o in options[mat.id]}
    assert by_component[eq.id]["is_current"] and not by_component[eq.id]["is_primary"]
    assert by_component[eq.id]["quantity"] == 6.0
    assert (
        by_component[eq.id]["available"] == 10.0 - 6.0 + 6.0
    )  # its own hold is not counted against it
    assert by_component[primary.id]["is_primary"] and not by_component[primary.id]["is_current"]
    assert by_component[primary.id]["quantity"] == 4.0
    assert by_component[primary.id]["available"] == 3.0


def test_the_endpoints_need_change_or_view_permission(env, django_user_model):
    from rest_framework.test import APIClient

    ot, _, eq, mat = _ot_with_equivalent(env)
    client = APIClient()
    client.force_authenticate(django_user_model.objects.create_superuser("su", "a@b.c", "x"))
    got = client.get(f"/api/production/orders/{ot.id}/material-options/")
    assert got.status_code == 200 and str(mat.id) in got.json()
    done = client.post(
        f"/api/production/orders/{ot.id}/change_material/",
        {"material_id": mat.id, "component_id": eq.id},
        format="json",
    )
    assert done.status_code == 200
    assert ot.materials.get().component_id == eq.id
