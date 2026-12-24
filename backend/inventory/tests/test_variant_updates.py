"""Nombre, SKU y códigos de las variantes guardados junto con su plantilla (#851)."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from inventory.models import Product, ProductBarcode, ProductCategory, UoM, UoMCategory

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
