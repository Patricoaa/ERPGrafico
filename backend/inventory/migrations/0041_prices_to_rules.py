"""#276 fase 3: el precio de venta de ``Product`` pasa a reglas BASE (con historial).

La lógica vive en ``inventory.pricing_migration`` (probada en
``inventory/tests/test_pricing_migration.py``). Imprime los productos vendibles con
bruto 0 que se migran a precio abierto, para revisarlos.
"""

import sys

from django.db import migrations

from inventory.pricing_migration import migrate_prices_to_rules


def forward(apps, schema_editor):
    counts = migrate_prices_to_rules(apps, stdout=sys.stdout)
    sys.stdout.write(f"  precios → reglas: {counts}\n")


class Migration(migrations.Migration):

    dependencies = [
        ("inventory", "0040_pricingrule_layer_base_mode"),
        ("sales", "0025_price_source_base"),
    ]

    operations = [migrations.RunPython(forward, migrations.RunPython.noop)]
