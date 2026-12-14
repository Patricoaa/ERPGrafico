"""Códigos de barras de producto (ADR-0221): varios por producto y nunca ambiguos."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import Product, ProductBarcode, ProductCategory, UoM, UoMCategory

pytestmark = [pytest.mark.django_db, pytest.mark.ci_gate]

URL = "/api/inventory/products/"


@pytest.fixture
def client():
    api_client = APIClient()
    api_client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="barcodes", password="x")
    )
    return api_client


@pytest.fixture
def category():
    return ProductCategory.objects.create(name="Insumos", prefix="INS")


@pytest.fixture
def uom():
    return UoM.objects.create(
        name="Unidad", ratio=Decimal("1"), category=UoMCategory.objects.create(name="Unidades")
    )


@pytest.fixture
def make_product(category, uom):
    def make(name, **extra):
        return Product.objects.create(
            name=name,
            category=category,
            uom=uom,
            sale_uom=uom,
            purchase_uom=uom,
            product_type=Product.Type.STORABLE,
            can_be_sold=False,
            **extra,
        )

    return make


def _patch(client, product, barcodes, **extra):
    return client.patch(f"{URL}{product.pk}/", {"barcodes": barcodes, **extra}, format="json")


def _codes(product):
    return list(ProductBarcode.objects.filter(product=product).values_list("code", "description"))


def test_patch_replaces_the_list_and_returns_it(client, make_product):
    product = make_product("Papel")
    response = _patch(
        client, product, [{"code": " 7801234567890 ", "description": "Fábrica"}, {"code": "PAP-2"}]
    )
    assert response.status_code == 200, response.data
    assert response.data["barcodes"] == [
        {"code": "7801234567890", "description": "Fábrica"},
        {"code": "PAP-2", "description": ""},
    ]

    response = _patch(client, product, [{"code": "PAP-2", "description": "Propio"}])
    assert response.status_code == 200, response.data
    assert _codes(product) == [("PAP-2", "Propio")]


def test_patch_without_barcodes_keeps_them_and_empty_list_clears(client, make_product):
    product = make_product("Papel")
    _patch(client, product, [{"code": "111"}])

    client.patch(f"{URL}{product.pk}/", {"name": "Papel couché"}, format="json")
    assert _codes(product) == [("111", "")]

    _patch(client, product, [])
    assert _codes(product) == []


def test_multipart_form_sends_the_list_as_json(client, make_product):
    product = make_product("Papel")
    response = client.patch(
        f"{URL}{product.pk}/", {"barcodes": '[{"code": "222"}]'}, format="multipart"
    )
    assert response.status_code == 200, response.data
    assert _codes(product) == [("222", "")]


@pytest.mark.parametrize(
    "barcodes",
    [
        [{"code": "abc"}, {"code": "ABC"}],
        [{"code": "  "}],
        [{"code": "ERPOV42"}],
        ["111"],
    ],
)
def test_invalid_lists_are_rejected(client, make_product, barcodes):
    product = make_product("Papel")
    response = _patch(client, product, barcodes)
    assert response.status_code == 400
    assert _codes(product) == []


@pytest.mark.parametrize("field", ["barcode", "code", "internal_code"])
def test_a_code_of_another_product_is_rejected(client, make_product, field):
    other = make_product("Tinta", code="TIN-K")
    ProductBarcode.objects.create(product=other, code="333")
    taken = {"barcode": "333", "code": "tin-k", "internal_code": other.internal_code}[field]

    product = make_product("Papel")
    response = _patch(client, product, [{"code": taken}])

    assert response.status_code == 400
    assert _codes(product) == []


def test_sku_cannot_be_the_barcode_of_another_product(client, make_product):
    ProductBarcode.objects.create(product=make_product("Tinta"), code="444")
    product = make_product("Papel")

    response = client.patch(f"{URL}{product.pk}/", {"code": "444"}, format="json")

    assert response.status_code == 400
    product.refresh_from_db()
    assert product.code is None


def test_search_finds_a_product_by_barcode_without_duplicates(client, make_product):
    product = make_product("Papel")
    ProductBarcode.objects.create(product=product, code="555001")
    ProductBarcode.objects.create(product=product, code="555002")

    results = client.get(URL, {"search": "555"}).data["results"]

    assert [r["id"] for r in results] == [product.pk]
    assert [b["code"] for b in results[0]["barcodes"]] == ["555001", "555002"]


@pytest.mark.parametrize("term", ["ean-9", "SKU-9"])
def test_by_code_finds_a_variant(client, make_product, term):
    template = make_product("Polera", has_variants=True)
    variant = make_product("Polera M", parent_template=template, code="SKU-9")
    ProductBarcode.objects.create(product=variant, code="EAN-9")

    response = client.get(f"{URL}by-code/", {"code": term})

    assert response.status_code == 200, response.data
    assert response.data["id"] == variant.pk


@pytest.mark.parametrize("term", ["", "nada", "EAN"])
def test_by_code_needs_an_exact_code(client, make_product, term):
    ProductBarcode.objects.create(product=make_product("Papel"), code="EAN-9")
    assert client.get(f"{URL}by-code/", {"code": term}).status_code == 404


def test_by_code_ignores_archived_products(client, make_product):
    ProductBarcode.objects.create(product=make_product("Viejo", is_active=False), code="666")
    assert client.get(f"{URL}by-code/", {"code": "666"}).status_code == 404


def test_list_queries_do_not_grow_with_barcodes(client, make_product):
    def queries():
        with CaptureQueriesContext(connection) as ctx:
            assert client.get(URL).status_code == 200
        return len(ctx)

    ProductBarcode.objects.create(product=make_product("Uno"), code="900")
    queries()  # la primera petición crea los ajustes contables
    one = queries()
    for index in range(1, 5):
        ProductBarcode.objects.create(product=make_product(f"P{index}"), code=f"90{index}")
    assert queries() == one
