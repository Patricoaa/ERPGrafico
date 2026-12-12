"""Unidades de categorías distintas (#707): crear materiales falla; leer avisa y no rompe."""

import logging
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials, BillOfMaterialsLine, WorkOrder
from production.selectors import ProductionSelectorExt
from production.services import WorkOrderService


def _uom(name, category):
    group, _ = UoMCategory.objects.get_or_create(name=category)
    return UoM.objects.create(name=name, ratio=1, category=group)


def _product(code, uom, **kwargs):
    category, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    return Product.objects.create(
        name=code, internal_code=code, uom=uom, category=category, **kwargs
    )


@pytest.fixture
def recipe(db):
    unit = _uom("unidad-707", "Unidades 707")
    weight = _uom("kilo-707", "Peso 707")
    product = _product("FAB-707", unit, product_type=Product.Type.MANUFACTURABLE)
    component = _product("COMP-707", unit, product_type=Product.Type.STORABLE)
    bom = BillOfMaterials.objects.create(product=product, active=True, yield_quantity=1)
    line = BillOfMaterialsLine.objects.create(
        bom=bom, component=component, quantity=Decimal("2"), uom=unit
    )
    return {"product": product, "bom": bom, "line": line, "weight": weight}


@pytest.mark.django_db
def test_creating_a_work_order_fails_and_leaves_nothing_behind(recipe):
    BillOfMaterials.objects.filter(pk=recipe["bom"].pk).update(yield_uom=recipe["weight"])

    with pytest.raises(ValidationError):
        WorkOrderService.create_manual(recipe["product"], Decimal("10"), "OT")

    assert not WorkOrder.objects.exists()


@pytest.mark.django_db
def test_reading_the_bom_cost_logs_and_keeps_the_unconverted_quantity(recipe, caplog):
    BillOfMaterialsLine.objects.filter(pk=recipe["line"].pk).update(uom=recipe["weight"])
    Product.objects.filter(pk=recipe["line"].component_id).update(cost_price=Decimal("100"))
    bom = BillOfMaterials.objects.get(pk=recipe["bom"].pk)

    with caplog.at_level(logging.WARNING, logger="production.selectors"):
        total = ProductionSelectorExt.get_total_cost(bom)

    assert total == 200.0
    assert "Unidades sin convertir" in caplog.text
