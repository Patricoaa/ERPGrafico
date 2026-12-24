"""Una plantilla no se compra ni se usa como material: se elige una de sus variantes (ADR-0240)."""

from decimal import Decimal
from types import SimpleNamespace

import pytest
from django.core.exceptions import ValidationError

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials, BillOfMaterialsLine
from production.serializers import BillOfMaterialsLineSerializer, WorkOrderInitialMaterialSerializer
from production.services import BillOfMaterialsService, WorkOrderService
from purchasing.serializers import PurchaseLineSerializer

pytestmark = pytest.mark.django_db
MESSAGE = "es una plantilla: elija una de sus variantes"


@pytest.fixture
def env():
    unit = UoM.objects.create(
        name="unidad", ratio=1, category=UoMCategory.objects.create(name="Unidades")
    )
    category = ProductCategory.objects.create(name="Test", prefix="TST")

    def product(name, **kwargs):
        return Product.objects.create(name=name, uom=unit, category=category, **kwargs)

    template = product("Papel", has_variants=True)
    return {
        "unit": unit,
        "template": template,
        "variant": product("Papel A4", parent_template=template),
        "ink": product("Tinta"),
        "made": product("Libro", product_type=Product.Type.MANUFACTURABLE),
    }


def _bom_line(env, component, substitute=None):
    data = {"component": component.id, "quantity": "1", "uom": env["unit"].id}
    if substitute:
        data["substitutes"] = [{"component": substitute.id, "priority": 1, "quantity_factor": "1"}]
    return BillOfMaterialsLineSerializer(data=data)


def test_bom_component_must_be_a_variant(env):
    rejected = _bom_line(env, env["template"])
    assert not rejected.is_valid()
    assert MESSAGE in str(rejected.errors["component"])
    accepted = _bom_line(env, env["variant"])
    assert accepted.is_valid(), accepted.errors


def test_bom_substitute_must_be_a_variant(env):
    rejected = _bom_line(env, env["ink"], env["template"])
    assert not rejected.is_valid()
    assert MESSAGE in str(rejected.errors["substitutes"])
    accepted = _bom_line(env, env["ink"], env["variant"])
    assert accepted.is_valid(), accepted.errors


def test_work_order_initial_material_must_be_a_variant(env):
    def material(product):
        return WorkOrderInitialMaterialSerializer(
            data={"component_id": product.id, "quantity_planned": "1", "uom_id": env["unit"].id}
        )

    rejected = material(env["template"])
    assert not rejected.is_valid()
    assert MESSAGE in str(rejected.errors["component_id"])
    accepted = material(env["variant"])
    assert accepted.is_valid(), accepted.errors


def test_work_order_added_material_must_be_a_variant(env):
    request = SimpleNamespace(data={"product_id": env["template"].id, "quantity": "1"})
    with pytest.raises(ValidationError, match=MESSAGE):
        WorkOrderService.add_material_from_request(None, request)


def test_purchase_line_must_be_a_variant(env):
    def line(product):
        return PurchaseLineSerializer(
            data={
                "product": product.id,
                "quantity": "1",
                "uom": env["unit"].id,
                "unit_cost": "10",
            }
        )

    rejected = line(env["template"])
    assert not rejected.is_valid()
    assert MESSAGE in str(rejected.errors["product"])
    accepted = line(env["variant"])
    assert accepted.is_valid(), accepted.errors


def test_an_old_bom_with_a_template_can_still_be_copied(env):
    """Los datos anteriores no se corrigen solos: copiar una LdM antigua no falla."""
    source = BillOfMaterials.objects.create(product=env["made"], name="vieja")
    BillOfMaterialsLine.objects.create(
        bom=source, component=env["template"], quantity=Decimal("1"), uom=env["unit"]
    )
    copy = BillOfMaterials.objects.create(product=env["made"], name="copia", active=False)
    BillOfMaterialsService.clone_lines(source, copy)
    assert copy.lines.get().component_id == env["template"].id
