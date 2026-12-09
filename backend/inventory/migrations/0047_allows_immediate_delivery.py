"""#402, phase 4 (ADR-0204): `mfg_auto_finalize` becomes `allows_immediate_delivery` (its
meaning since phase 2); its complement `requires_advanced_manufacturing` and the unused
T-44 `ProductManufacturingProfile` are retired."""

from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("inventory", "0046_express_without_default_stages"),
    ]

    operations = [
        migrations.RenameField("product", "mfg_auto_finalize", "allows_immediate_delivery"),
        migrations.RenameField("historicalproduct", "mfg_auto_finalize", "allows_immediate_delivery"),
    ]
