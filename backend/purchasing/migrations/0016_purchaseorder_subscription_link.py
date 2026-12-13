"""ADR-0215: enlace por FK entre la OC de un período y su contrato (antes, texto en `notes`)."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('accounting', '0056_journalentrysequence'),
        ('contacts', '0016_contact_tax_id_unique_message'),
        ('inventory', '0049_subscription_contract'),
        ('production', '0020_alter_billofmaterials_yield_quantity'),
        ('purchasing', '0015_document_terms'),
        ('treasury', '0114_payroll_payment_type_loan'),
    ]

    operations = [
        migrations.AddField(
            model_name='historicalpurchaseorder',
            name='subscription',
            field=models.ForeignKey(blank=True, db_constraint=False, null=True, on_delete=django.db.models.deletion.DO_NOTHING, related_name='+', to='inventory.subscription', verbose_name='Suscripción'),
        ),
        migrations.AddField(
            model_name='historicalpurchaseorder',
            name='subscription_period',
            field=models.DateField(blank=True, help_text='Inicio del período del contrato que cubre esta OC.', null=True, verbose_name='Período de la suscripción'),
        ),
        migrations.AddField(
            model_name='purchaseorder',
            name='subscription',
            field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.PROTECT, related_name='purchase_orders', to='inventory.subscription', verbose_name='Suscripción'),
        ),
        migrations.AddField(
            model_name='purchaseorder',
            name='subscription_period',
            field=models.DateField(blank=True, help_text='Inicio del período del contrato que cubre esta OC.', null=True, verbose_name='Período de la suscripción'),
        ),
    ]
