"""ADR-0215 fase 2: sin tipo suscripción no hay cuentas por defecto de suscripción.

Corre después de inventory 0050, que las lee para conservar la cuenta efectiva.
"""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('accounting', '0057_consumable_account_label'),
        ('inventory', '0050_merge_product_types'),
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
