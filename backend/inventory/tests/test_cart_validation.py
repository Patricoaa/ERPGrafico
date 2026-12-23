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
from inventory.services import ProductService
from production.models import BillOfMaterials, BillOfMaterialsLine, BillOfMaterialsLineSubstitute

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
