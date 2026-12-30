"""Validación del carrito completo del POS (ADR-0237, fase 2).

Los casos de ``fixtures/cart_validation_parity.json`` los resuelve también el POS
(``frontend/features/pos/utils/__tests__/cart-validation-parity.test.ts``): si el servidor y el
cliente se separan, uno de los dos tests falla.
"""

import json
from decimal import Decimal
from pathlib import Path

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, Stock, UoM, UoMCategory, Warehouse
from inventory.services import PricingService, ProductService
from inventory.testing import set_base_price
from production.models import BillOfMaterials, BillOfMaterialsLine, BillOfMaterialsLineSubstitute
from sales.models import DraftCart
from treasury.tests.helpers import make_pos_session

FIXTURE = json.loads(
    (Path(__file__).parent / "fixtures" / "cart_validation_parity.json").read_text()
)


def _build(case):
    category = UoMCategory.objects.create(name="Cat")
    uoms = {
        u["id"]: UoM.objects.create(name=f"u{u['id']}", ratio=u["ratio"], category=category)
        for u in FIXTURE["uoms"]
    }
    pcat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-CV")
    ids = {}

    def product(key, kind, uom):
        p = Product.objects.create(
            name=f"P{key}", internal_code=f"P{key}", uom=uoms[uom], category=pcat, product_type=kind
        )
        ids[key] = p
        return p

    for s in case["storables"]:
        p = product(s["id"], Product.Type.STORABLE, s["uom"])
        Stock.objects.create(product=p, warehouse=warehouse, quantity=Decimal(str(s["stock"])))
    for m in case["manufacturables"]:
        p = product(m["id"], Product.Type.MANUFACTURABLE, m["uom"])
        bom = BillOfMaterials.objects.create(
            product=p,
            name="b",
            active=True,
            yield_quantity=Decimal(str(m["yield"])),
            yield_uom=uoms[m["uom"]],
        )
        for ln in m["lines"]:
            line = BillOfMaterialsLine.objects.create(
                bom=bom,
                component=ids[ln["component"]],
                quantity=Decimal(str(ln["quantity"])),
                uom=uoms[ln["uom"]],
            )
            for sub in ln["substitutes"]:
                BillOfMaterialsLineSubstitute.objects.create(
                    line=line,
                    component=ids[sub["component"]],
                    priority=sub["priority"],
                    quantity_factor=Decimal(str(sub["factor"])),
                )
    return ids, uoms


@pytest.mark.django_db
@pytest.mark.parametrize("case", FIXTURE["cases"], ids=lambda c: c["name"])
def test_parity_cases(case):
    ids, uoms = _build(case)
    items = [
        {"product_id": ids[i["product"]].id, "quantity": i["quantity"], "uom_id": uoms[i["uom"]].id}
        for i in case["cart"]
    ]
    result = ProductService.validate_cart(items)
    by_key = {str(k): v for k, v in case["expected"]["consumption"].items()}
    got = {
        str(next(k for k, p in ids.items() if p.id == pid)): qty
        for pid, qty in result["consumption"].items()
    }
    assert got.keys() == by_key.keys()
    for key, qty in by_key.items():
        assert got[key] == pytest.approx(qty, abs=1e-5)
    assert result["valid"] is case["expected"]["valid"]
    short = sorted(
        next(k for k, p in ids.items() if p.id == s["component_id"]) for s in result["shortages"]
    )
    assert short == sorted(case["expected"].get("short", []))


@pytest.mark.django_db
def test_endpoint_needs_only_view_permission_and_validates_body():
    user = get_user_model().objects.create_user(username="cv", password="x")
    from django.contrib.auth.models import Permission

    user.user_permissions.add(Permission.objects.get(codename="view_product"))
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.get(pk=user.pk))
    ok = client.post("/api/inventory/products/validate-cart/", {"items": []}, format="json")
    assert ok.status_code == 200 and ok.json()["valid"] is True
    bad = client.post(
        "/api/inventory/products/validate-cart/", {"items": [{"quantity": 1}]}, format="json"
    )
    assert bad.status_code == 400


@pytest.mark.django_db
def test_query_count_does_not_grow_with_cart_rows(django_assert_max_num_queries):
    case = FIXTURE["cases"][2]
    ids, uoms = _build(case)
    one = [{"product_id": ids[100].id, "quantity": 1, "uom_id": uoms[1].id}]
    with CaptureQueriesContext(connection) as small:
        ProductService.validate_cart(one)
    with CaptureQueriesContext(connection) as large:
        ProductService.validate_cart(one * 20)
    assert len(large) == len(small)


def _priced_storable(name="Afiche", stock=10, gross=1190):
    cat, _ = UoMCategory.objects.get_or_create(name="Cat")
    uom, _ = UoM.objects.get_or_create(name="u", defaults={"ratio": 1, "category": cat})
    pcat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    warehouse, _ = Warehouse.objects.get_or_create(code="WH-P", defaults={"name": "Bodega"})
    product = Product.objects.create(
        name=name, uom=uom, category=pcat, product_type=Product.Type.STORABLE
    )
    Stock.objects.create(product=product, warehouse=warehouse, quantity=Decimal(stock))
    if gross:
        set_base_price(product, gross)
    return product


def _item(product, quantity, **extra):
    return {"product_id": product.id, "quantity": quantity, "uom_id": product.uom_id, **extra}


@pytest.mark.django_db
def test_prices_only_the_requested_lines_like_the_pricing_endpoint():
    first, second = _priced_storable("A"), _priced_storable("B", gross=2380)
    result = ProductService.validate_cart(
        [_item(first, Decimal(1)), _item(second, Decimal(2), with_price=True)]
    )
    expected = PricingService.get_effective_sale_price(second.id, 2, second.uom_id)
    assert result["prices"] == [{"line": 1, **expected}]


@pytest.mark.django_db
def test_a_line_without_base_price_reports_its_error():
    product = _priced_storable(gross=None)
    result = ProductService.validate_cart([_item(product, Decimal(1), with_price=True)])
    assert result["prices"] == [{"line": 0, "error": PricingService.NO_BASE_PRICE_MESSAGE}]


@pytest.mark.ci_gate
@pytest.mark.django_db
def test_prices_do_not_add_queries_per_line():
    products = [_priced_storable(f"P{i}") for i in range(12)]
    items = [_item(p, Decimal(1), with_price=True) for p in products]
    ProductService.validate_cart(items)  # contenidos y ajustes en caché
    with CaptureQueriesContext(connection) as small:
        ProductService.validate_cart(items[:1])
    with CaptureQueriesContext(connection) as large:
        ProductService.validate_cart(items)
    assert len(large) == len(small)


@pytest.mark.django_db
def test_the_carts_own_draft_does_not_reserve_against_itself():
    product = _priced_storable(stock=10)
    user = get_user_model().objects.create_user(username="caja", password="x")
    session = make_pos_session(user)
    line = {"id": product.id, "quantity": 6, "uom_id": product.uom_id}
    own = DraftCart.objects.create(pos_session=session, items=[line])

    # 6 guardados y la séptima unidad: caben en 10.
    assert ProductService.validate_cart([_item(product, Decimal(7))], own.id)["valid"]
    # Sin decir cuál es el borrador, o para otra caja, siguen reservados.
    assert not ProductService.validate_cart([_item(product, Decimal(7))])["valid"]
    DraftCart.objects.create(pos_session=session, session_local_id=99, items=[line])
    assert not ProductService.validate_cart([_item(product, Decimal(7))], own.id)["valid"]
