"""LdM vigentes de una plantilla y sus variantes: lo que lee la ficha de la plantilla (#851)."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials, BillOfMaterialsLine

pytestmark = pytest.mark.django_db


def test_lists_the_active_bom_of_each_variant_with_constant_queries():
    unit = UoM.objects.create(
        name="unidad", ratio=1, category=UoMCategory.objects.create(name="Unidades")
    )
    category = ProductCategory.objects.create(name="Test", prefix="TST")
    common = {"uom": unit, "category": category}
    made = {**common, "product_type": Product.Type.MANUFACTURABLE}
    template = Product.objects.create(name="Tarjeta", has_variants=True, **made)
    other = Product.objects.create(name="Otro", **made)
    paper = Product.objects.create(name="Papel", **common)

    def bom(product, active=True):
        result = BillOfMaterials.objects.create(product=product, name="LdM", active=active)
        BillOfMaterialsLine.objects.create(
            bom=result, component=paper, quantity=Decimal("2"), uom=unit
        )
        return result

    def variant(name):
        return Product.objects.create(name=name, parent_template=template, **made)

    client = APIClient()
    client.force_authenticate(get_user_model().objects.create_superuser("admin", password="x"))

    def listed():
        params = {"parent_id": template.id, "active": "true", "page_size": 200}
        with CaptureQueriesContext(connection) as queries:
            response = client.get("/api/production/boms/", params)
        assert response.status_code == 200, response.data
        return {row["id"] for row in response.data["results"]}, len(queries)

    expected = {bom(template).id, bom(variant("A")).id}
    bom(variant("B"), active=False)
    bom(other)
    listed()  # calienta las cachés
    ids, before = listed()
    assert ids == expected

    expected |= {bom(variant(f"V{i}")).id for i in range(6)}
    ids, after = listed()
    assert ids == expected
    assert after == before
