"""El usuario arma el conteo: empieza vacío y las líneas se agregan y quitan una a una."""

from decimal import Decimal
from unittest.mock import patch

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import (
    InventoryCount,
    InventoryCountLine,
    Product,
    ProductBarcode,
    ProductCategory,
    Stock,
    Warehouse,
)
from inventory.services import InventoryCountService

pytestmark = pytest.mark.django_db


@pytest.fixture
def user():
    return get_user_model().objects.create_superuser(username="lines_admin", password="x")


@pytest.fixture
def warehouse():
    return Warehouse.objects.create(name="Principal", code="WH-LN")


@pytest.fixture
def make_product():
    category = ProductCategory.objects.create(name="Insumos")

    def make(name, **kwargs):
        kwargs.setdefault("product_type", Product.Type.STORABLE)
        product = Product.objects.create(name=name, category=category, **kwargs)
        # save() fuerza track_inventory según el tipo; los casos negativos lo pisan en la base.
        if "track_inventory" in kwargs:
            Product.objects.filter(pk=product.pk).update(track_inventory=kwargs["track_inventory"])
        return product

    return make


@pytest.fixture
def count(warehouse, user):
    return InventoryCountService.create_count(warehouse_id=warehouse.id, user=user)


def test_new_count_starts_empty(warehouse, user, make_product):
    Stock.objects.create(product=make_product("Papel"), warehouse=warehouse, quantity=Decimal("5"))
    count = InventoryCountService.create_count(warehouse_id=warehouse.id, user=user)
    assert count.lines.count() == 0
    assert count.status == InventoryCount.Status.IN_PROGRESS


def test_add_line_snapshots_stock(count, warehouse, make_product):
    product = make_product("Papel")
    Stock.objects.create(product=product, warehouse=warehouse, quantity=Decimal("7"))

    InventoryCountService.add_line(count_id=count.id, product_id=product.id)

    line = count.lines.get()
    assert line.theoretical_qty == Decimal("7")
    assert line.counted_qty is None
    with pytest.raises(ValidationError, match="ya está en el conteo"):
        InventoryCountService.add_line(count_id=count.id, product_id=product.id)
    assert count.lines.count() == 1


def test_add_line_rejects_non_storable(count, make_product):
    service = make_product("Diseño", product_type=Product.Type.SERVICE)
    with pytest.raises(ValidationError):
        InventoryCountService.add_line(count_id=count.id, product_id=service.id)


def test_add_storables(count, make_product):
    wanted = make_product("Sin stock")
    make_product("Servicio", product_type=Product.Type.SERVICE)
    make_product("Archivado", is_active=False)
    make_product("Plantilla", has_variants=True)
    make_product("Sin control", track_inventory=False)

    assert InventoryCountService.add_storable_lines(count_id=count.id) == 1

    line = count.lines.get()
    assert (line.product_id, line.theoretical_qty) == (wanted.id, Decimal("0"))
    assert InventoryCountService.add_storable_lines(count_id=count.id) == 0


def test_remove_line(count, warehouse, user, make_product):
    product = make_product("Papel")
    other = InventoryCountService.create_count(warehouse_id=warehouse.id, user=user)
    InventoryCountService.add_line(count_id=count.id, product_id=product.id)
    InventoryCountService.add_line(count_id=other.id, product_id=product.id)

    with pytest.raises(ValidationError):
        InventoryCountService.remove_line(count_id=count.id, line_id=other.lines.get().id)
    InventoryCountService.remove_line(count_id=count.id, line_id=count.lines.get().id)

    assert count.lines.count() == 0
    assert other.lines.count() == 1


def test_applied_count_rejects_changes(count, make_product):
    product = make_product("Papel")
    InventoryCount.objects.filter(pk=count.pk).update(status=InventoryCount.Status.APPLIED)
    with pytest.raises(ValidationError, match="en progreso"):
        InventoryCountService.add_line(count_id=count.id, product_id=product.id)
    with pytest.raises(ValidationError, match="en progreso"):
        InventoryCountService.add_storable_lines(count_id=count.id)
    with pytest.raises(ValidationError, match="en progreso"):
        InventoryCountService.remove_line(count_id=count.id, line_id=1)


def test_apply_empty_count_rejected(count, user):
    with pytest.raises(ValidationError, match="no tiene líneas"):
        InventoryCountService.apply_count(count_id=count.id, user=user)
    count.refresh_from_db()
    assert count.status == InventoryCount.Status.IN_PROGRESS


def test_endpoints(count, user, make_product):
    api = APIClient()
    api.force_authenticate(user=user)
    product = make_product("Papel")
    make_product("Tinta")
    base = f"/api/inventory/counts/{count.id}"

    added = api.post(f"{base}/add_line/", {"product": product.id}, format="json")
    assert (added.status_code, added.json()["total_products"]) == (200, 1)
    bulk = api.post(f"{base}/add_storables/")
    assert (bulk.status_code, bulk.json()["total_products"]) == (200, 2)
    line_id = bulk.json()["lines"][0]["id"]
    removed = api.post(f"{base}/remove_line/", {"line_id": line_id}, format="json")
    assert (removed.status_code, removed.json()["total_products"]) == (200, 1)
    assert api.post(f"{base}/add_line/", {}, format="json").status_code == 400


def test_added_lines_leave_history(count, make_product):
    make_product("Papel")
    InventoryCountService.add_storable_lines(count_id=count.id)

    history = InventoryCountLine.history.filter(id=count.lines.get().id)
    assert list(history.values_list("history_type", flat=True)) == ["+"]


@pytest.mark.parametrize("operation", ["save_lines", "apply_count"])
def test_save_and_apply_lock_the_count(count, user, make_product, operation):
    InventoryCountService.add_line(count_id=count.id, product_id=make_product("Papel").id)
    kwargs = {"save_lines": {"updates": []}, "apply_count": {"user": user}}[operation]

    with patch.object(
        InventoryCount.objects, "select_for_update", wraps=InventoryCount.objects.select_for_update
    ) as lock:
        getattr(InventoryCountService, operation)(count_id=count.id, **kwargs)

    assert lock.called


def test_lines_carry_barcodes_without_queries_per_line(count, user, make_product):
    """ADR-0221: el escaneo del conteo compara contra los códigos de cada línea."""
    client = APIClient()
    client.force_authenticate(user=user)
    url = f"/api/inventory/counts/{count.id}/"

    def add(name):
        product = make_product(name)
        ProductBarcode.objects.create(product=product, code=f"EAN-{name}")
        InventoryCountService.add_line(count_id=count.id, product_id=product.id)

    def queries():
        with CaptureQueriesContext(connection) as ctx:
            assert client.get(url).status_code == 200
        return len(ctx)

    add("Uno")
    one = queries()
    add("Dos")
    add("Tres")
    assert queries() == one

    line_id = count.lines.order_by("id").first().id
    saved = client.post(
        f"{url}save_lines/", {"lines": [{"line_id": line_id, "counted_qty": 2}]}, format="json"
    ).data
    assert saved["total_products"] == 3
    assert [b["code"] for line in saved["lines"] for b in line["product_barcodes"]].count(
        "EAN-Uno"
    ) == 1
