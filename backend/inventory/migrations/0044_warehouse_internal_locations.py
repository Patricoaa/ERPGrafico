"""Completa la ubicación interna de las bodegas creadas sin ella (#489)."""

from django.db import migrations


def create_missing_locations(apps, schema_editor):
    Warehouse = apps.get_model("inventory", "Warehouse")
    Location = apps.get_model("inventory", "Location")
    ready = Location.objects.filter(location_type="INTERNAL", warehouse__isnull=False)
    for warehouse in Warehouse.objects.exclude(pk__in=ready.values("warehouse_id")):
        Location.objects.create(warehouse=warehouse, location_type="INTERNAL", name=warehouse.name)


class Migration(migrations.Migration):
    dependencies = [("inventory", "0043_pricingrule_layer_label")]

    operations = [migrations.RunPython(create_missing_locations, migrations.RunPython.noop)]
