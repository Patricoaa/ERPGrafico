"""Una bodega necesita su ubicación interna para recibir stock (#489)."""

import importlib

import pytest
from django.apps import apps
from rest_framework.test import APIClient

from core.models import User
from inventory.models import Location, Warehouse

pytestmark = pytest.mark.django_db


def internal_locations(warehouse):
    locations = Location.objects.filter(warehouse=warehouse, location_type="INTERNAL")
    return list(locations.values_list("name", flat=True))


def test_creating_a_warehouse_creates_its_internal_location():
    client = APIClient()
    client.force_authenticate(User.objects.create_superuser("bodeguero", "b@example.com", "x"))

    response = client.post("/api/inventory/warehouses/", {"name": "Nueva", "code": "NVA"}, format="json")

    assert response.status_code == 201
    assert internal_locations(Warehouse.objects.get(code="NVA")) == ["Nueva"]


def test_migration_completes_only_the_warehouses_without_internal_location():
    missing = Warehouse.objects.create(name="Sin", code="SIN")
    ready = Warehouse.objects.create(name="Con", code="CON")
    Location.objects.create(warehouse=ready, location_type="INTERNAL", name="Estante")
    migration = importlib.import_module("inventory.migrations.0044_warehouse_internal_locations")

    migration.create_missing_locations(apps, None)

    assert internal_locations(missing) == ["Sin"]
    assert internal_locations(ready) == ["Estante"]
