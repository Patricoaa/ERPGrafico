"""#402, phase 0: a manufacturable is exactly one of Express or Advanced.

Same rule as ``Product._normalize_manufacturing_mode``: ``mfg_auto_finalize`` decides and
``requires_advanced_manufacturing`` is its complement. Both flags off (the unselectable
"Simple" mode the form displayed as Advanced) becomes Advanced; other types carry neither.
"""

from django.db import migrations


def forwards(apps, schema_editor):
    Product = apps.get_model("inventory", "Product")
    manufacturable = Product.objects.filter(product_type="MANUFACTURABLE")
    manufacturable.filter(mfg_auto_finalize=True).update(requires_advanced_manufacturing=False)
    manufacturable.filter(mfg_auto_finalize=False).update(requires_advanced_manufacturing=True)
    Product.objects.exclude(product_type="MANUFACTURABLE").update(
        mfg_auto_finalize=False, requires_advanced_manufacturing=False
    )


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0044_warehouse_internal_locations"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
