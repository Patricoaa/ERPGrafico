"""#402, phase 2 (ADR-0204): a sale line without its own stages takes the product's default
ones. Express products never used theirs (the form hid them), yet some carry stale ones
(e.g. press/postpress left on before switching to Express): clear them so their sales keep
being fulfilled on the spot.
"""

from django.db import migrations


def forwards(apps, schema_editor):
    Product = apps.get_model("inventory", "Product")
    Product.objects.filter(product_type="MANUFACTURABLE", mfg_auto_finalize=True).update(
        mfg_enable_prepress=False, mfg_enable_press=False, mfg_enable_postpress=False
    )


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0045_normalize_manufacturing_mode"),
    ]

    operations = [migrations.RunPython(forwards, migrations.RunPython.noop)]
