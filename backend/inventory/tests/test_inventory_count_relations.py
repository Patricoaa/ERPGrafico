"""Relaciones documentales del conteo de inventario (ADR-0080): su documento de ajuste."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from inventory.models import InventoryCount, InventoryDocument, Warehouse

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    admin = get_user_model().objects.create_superuser(username="count_admin", password="x")
    api = APIClient()
    api.force_authenticate(user=admin)
    return api


def _relations(client, pk):
    response = client.get(f"/api/core/documents/inventory.inventorycount/{pk}/relations/")
    assert response.status_code == 200, response.content
    return response.json()["relations"]


def test_count_without_adjustment_has_no_relations(client):
    count = InventoryCount.objects.create(warehouse=Warehouse.objects.create(name="Principal", code="WH-01"))
    assert _relations(client, count.pk) == []


def test_applied_count_links_its_adjustment_document(client):
    document = InventoryDocument.objects.create(document_type=InventoryDocument.Type.ADJUSTMENT)
    count = InventoryCount.objects.create(
        warehouse=Warehouse.objects.create(name="Principal", code="WH-01"),
        status=InventoryCount.Status.APPLIED, document=document,
    )
    links = _relations(client, count.pk)
    assert [(r["role"], r["target"]["label"], r["target"]["id"]) for r in links] == [
        ("adjustment_document", "inventory.inventorydocument", document.pk)
    ]
