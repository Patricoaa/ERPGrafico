"""Archivar una LdM: deja de ser la vigente, conserva sus materiales y se puede volver a elegir."""

from decimal import Decimal

import pytest
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, UoM, UoMCategory
from production.models import BillOfMaterials, BillOfMaterialsLine


@pytest.mark.django_db
def test_archive_keeps_lines_and_can_be_restored(django_user_model):
    client = APIClient()
    client.force_authenticate(django_user_model.objects.create_superuser("bom", password="x"))
    uom = UoM.objects.create(
        name="Unidad", category=UoMCategory.objects.create(name="U"), uom_type="REFERENCE"
    )
    category = ProductCategory.objects.create(name="Impresos")
    card = Product.objects.create(
        name="Tarjeta", category=category, uom=uom, product_type="MANUFACTURABLE"
    )
    paper = Product.objects.create(name="Papel", category=category, uom=uom)
    bom = BillOfMaterials.objects.create(product=card, name="LdM", active=True)
    BillOfMaterialsLine.objects.create(bom=bom, component=paper, quantity=Decimal("2"), uom=uom)

    url = f"/api/production/boms/{bom.id}/"
    for active in (False, True):
        response = client.patch(url, {"active": active}, format="json")
        assert response.status_code == 200, response.content
        bom.refresh_from_db()
        assert bom.active is active
        assert bom.lines.count() == 1
