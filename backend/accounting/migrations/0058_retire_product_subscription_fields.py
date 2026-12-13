"""ADR-0215 fase 2: sin tipo suscripción no hay cuentas por defecto de suscripción.

Depende de inventory 0051 para que retroceder inventario (tests de migración) también
deshaga este borrado: los estados antiguos de inventario esperan estas columnas.
"""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('accounting', '0057_consumable_account_label'),
        ('inventory', '0051_retire_product_subscription_fields'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='accountingsettings',
            name='default_subscription_expense_account',
        ),
        migrations.RemoveField(
            model_name='accountingsettings',
            name='default_subscription_revenue_account',
        ),
    ]
