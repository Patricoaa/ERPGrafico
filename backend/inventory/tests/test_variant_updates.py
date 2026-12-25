"""Nombre, SKU y códigos de las variantes guardados junto con su plantilla (#851)."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from contacts.models import Contact
from inventory.models import Product, ProductBarcode, ProductCategory, UoM, UoMCategory, Warehouse

pytestmark = pytest.mark.django_db


@pytest.fixture
def env():
    uom = UoM.objects.create(
        name="Unidad", ratio=1, category=UoMCategory.objects.create(name="Unidad")
    )
    category = ProductCategory.objects.create(name="Impresos", prefix="IMP")

    def make(name, **kwargs):
        return Product.objects.create(
            name=name, uom=uom, category=category, can_be_sold=False, **kwargs
        )

    template = make("Tarjeta", has_variants=True)
    a = make("Tarjeta A", parent_template=template, code="SKU-A")
    b = make("Tarjeta B", parent_template=template, code="SKU-B")
    ProductBarcode.objects.create(product=a, code="111")
    ProductBarcode.objects.create(product=b, code="222")
    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="updates", password="x")
    )
    return {"template": template, "a": a, "b": b, "other": make("Otro", code="X"), "client": client}


def _save(env, *rows, status=200, **data):
    url = f"/api/inventory/products/{env['template'].pk}/"
    response = env["client"].patch(url, {**data, "variant_updates": list(rows)}, format="json")
    assert response.status_code == status, response.content
    for key in ("template", "a", "b"):
        env[key] = Product.objects.get(pk=env[key].pk)
    return response.json() if status == 200 else response.json()["error"]["details"]


def _codes(product):
    return sorted(product.barcodes.values_list("code", flat=True))


def test_saves_name_sku_and_barcodes_with_the_template(env):
    _save(
        env,
        {"id": env["a"].pk, "name": "Tarjeta premium", "code": "NUEVO"},
        {"id": env["b"].pk, "barcodes": [{"code": "222"}, {"code": "333"}]},
        name="Tarjetas",
    )
    assert (env["a"].name, env["a"].variant_display_name) == ("Tarjeta premium",) * 2
    assert (env["a"].code, _codes(env["a"])) == ("NUEVO", ["111"])
    assert (env["b"].code, _codes(env["b"])) == ("SKU-B", ["222", "333"])
    assert env["template"].name == "Tarjetas"
    _save(env, {"id": env["a"].pk, "name": "", "code": ""})
    assert (env["a"].name, env["a"].code) == ("Tarjetas", None)


def test_two_variants_can_swap_sku_and_barcodes(env):
    _save(
        env,
        {"id": env["a"].pk, "code": "SKU-B", "barcodes": [{"code": "222"}]},
        {"id": env["b"].pk, "code": "SKU-A", "barcodes": [{"code": "111"}]},
    )
    assert (env["a"].code, _codes(env["a"])) == ("SKU-B", ["222"])
    assert (env["b"].code, _codes(env["b"])) == ("SKU-A", ["111"])


@pytest.mark.parametrize(
    ("row", "field"),
    [
        ({"code": "X"}, "code"),
        ({"code": "SKU-A"}, "code"),
        ({"code": "111"}, "code"),
        ({"code": "x" * 51}, "code"),
        ({"code": 5}, "code"),
        ({"name": "x" * 256}, "name"),
        ({"barcodes": [{"code": "111"}]}, "barcodes"),
        ({"barcodes": "x"}, "barcodes"),
        ({"pricing": {"base": {"mode": "FIXED", "gross": 0}}}, "pricing.base.gross"),
    ],
)
def test_an_error_names_its_row_and_nothing_is_saved(env, row, field):
    first = {"id": env["a"].pk, "name": "No se guarda"}
    details = _save(env, first, {"id": env["b"].pk, **row}, status=400, name="Tampoco")
    assert f"variant_updates.1.{field}" in details
    assert (env["a"].name, env["template"].name) == ("Tarjeta A", "Tarjeta")
    assert (env["b"].code, _codes(env["b"])) == ("SKU-B", ["222"])


def test_rejects_foreign_or_repeated_variants(env):
    row = {"id": env["a"].pk, "name": "Uno"}
    assert "variant_updates.1.id" in _save(env, row, row, status=400)
    assert "variant_updates.0.id" in _save(env, {"id": env["other"].pk}, status=400)


def test_saves_sale_warehouse_and_supplier_and_clears_them(env):
    warehouse = Warehouse.objects.create(name="Central", code="CEN")
    supplier = Contact.objects.create(name="Papelera", tax_id="76.111.111-1")
    _save(
        env,
        {
            "id": env["a"].pk,
            "can_be_sold": True,
            "receiving_warehouse": warehouse.pk,
            "preferred_supplier": supplier.pk,
            "pricing": {"base": {"mode": "FIXED", "gross": 1190}},
        },
    )
    assert env["a"].can_be_sold is True
    assert (env["a"].receiving_warehouse_id, env["a"].preferred_supplier_id) == (
        warehouse.pk,
        supplier.pk,
    )
    assert env["b"].can_be_sold is False
    _save(
        env,
        {
            "id": env["a"].pk,
            "can_be_sold": False,
            "receiving_warehouse": None,
            "preferred_supplier": None,
        },
    )
    assert env["a"].can_be_sold is False
    assert (env["a"].receiving_warehouse_id, env["a"].preferred_supplier_id) == (None, None)


def test_selling_a_variant_needs_a_base_price(env):
    details = _save(env, {"id": env["a"].pk, "can_be_sold": True}, status=400)
    assert "variant_updates.0.pricing.base" in details
    env["a"].refresh_from_db()
    assert env["a"].can_be_sold is False


@pytest.mark.parametrize(
    ("row", "field"),
    [
        ({"can_be_sold": "si"}, "can_be_sold"),
        ({"receiving_warehouse": 0}, "receiving_warehouse"),
        ({"receiving_warehouse": "x"}, "receiving_warehouse"),
        ({"preferred_supplier": 0}, "preferred_supplier"),
    ],
)
def test_invalid_sale_warehouse_or_supplier_is_rejected_in_its_row(env, row, field):
    details = _save(env, {"id": env["a"].pk, **row}, status=400)
    assert f"variant_updates.0.{field}" in details


def test_an_archived_warehouse_cannot_be_chosen_but_can_be_kept(env):
    warehouse = Warehouse.objects.create(name="Vieja", code="OLD", is_active=False)
    assert "variant_updates.0.receiving_warehouse" in _save(
        env, {"id": env["a"].pk, "receiving_warehouse": warehouse.pk}, status=400
    )
    Product.objects.filter(pk=env["a"].pk).update(receiving_warehouse=warehouse)
    _save(env, {"id": env["a"].pk, "receiving_warehouse": warehouse.pk, "name": "Sigue"})
    assert env["a"].receiving_warehouse_id == warehouse.pk
