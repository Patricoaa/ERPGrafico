"""Reglas del stock guardado (inventory/integrity.py, #488)."""

from decimal import Decimal

import pytest

from inventory.integrity import stock_violations
from inventory.models import (
    Location,
    Product,
    ProductCategory,
    Stock,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)

pytestmark = pytest.mark.django_db
D = Decimal


@pytest.fixture
def env():
    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    product = Product.objects.create(
        name="Afiche", internal_code="AFI-488", product_type=Product.Type.STORABLE,
        uom=uom, category=cat, cost_price=D("0"),
    )
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-488")
    return {
        "product": product, "warehouse": warehouse,
        "internal": Location.objects.create(name="Interno", location_type="INTERNAL", warehouse=warehouse),
        "vendor": Location.objects.create(name="Proveedor", location_type="VENDOR"),
        "customer": Location.objects.create(name="Cliente", location_type="CUSTOMER"),
    }


def move(env, qty, source, destination):
    return StockMove.objects.create(
        product=env["product"], quantity=D(qty), source_location=env[source], destination_location=env[destination],
    )


def rules(violations):
    return sorted(v.rule for v in violations)


def stock(env, qty):
    """Fija la fila de stock; un movimiento ya la crea y la actualiza solo."""
    Stock.objects.update_or_create(
        product=env["product"], warehouse=env["warehouse"], defaults={"quantity": D(qty)},
    )


def test_stock_kept_by_the_moves_has_no_violations(env):
    move(env, "10", "vendor", "internal")
    move(env, "4", "internal", "customer")
    assert Stock.objects.get(product=env["product"]).quantity == D("6")
    assert stock_violations() == []


def test_stored_quantity_must_equal_moves(env):
    move(env, "10", "vendor", "internal")
    stock(env, "9")
    assert rules(stock_violations()) == ["S1"]


def test_moves_without_a_stock_row(env):
    move(env, "10", "vendor", "internal")
    Stock.objects.all().delete()
    assert rules(stock_violations()) == ["S1b"]


def test_moves_that_net_to_zero_need_no_row(env):
    move(env, "5", "vendor", "internal")
    move(env, "5", "internal", "customer")
    assert stock_violations() == []


def test_negative_quantity_is_reported_even_if_it_matches_its_moves(env):
    move(env, "3", "internal", "customer")
    assert Stock.objects.get(product=env["product"]).quantity == D("-3")
    assert rules(stock_violations()) == ["S2"]


def test_moves_between_external_locations_do_not_count(env):
    move(env, "7", "vendor", "customer")
    assert stock_violations() == []
