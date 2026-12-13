"""ADR-0215: la suscripción pasa a ser el contrato.

Recibe del producto la configuración de pago (cada contrato la de su producto) y
`next_payment_date` pasa a llamarse `next_period_date`: el período avanza al generar
su OC, no al pagarla.
"""

import django.core.validators
from django.db import migrations, models

COPIED = (
    "is_variable_amount",
    "payment_day_type",
    "payment_day",
    "payment_interval_days",
    "renewal_notice_days",
    "default_invoice_type",
)


def copy_payment_config_from_product(apps, schema_editor):
    Subscription = apps.get_model("inventory", "Subscription")
    batch = []
    for sub in Subscription.objects.select_related("product").iterator():
        for field in COPIED:
            setattr(sub, field, getattr(sub.product, field))
        batch.append(sub)
    Subscription.objects.bulk_update(batch, COPIED, batch_size=500)


def noop(apps, schema_editor):
    """Al revertir, los campos del contrato desaparecen; el producto conserva los suyos."""


class Migration(migrations.Migration):

    dependencies = [
        ('contacts', '0016_contact_tax_id_unique_message'),
        ('inventory', '0048_retire_manufacturing_flags'),
    ]

    operations = [
        migrations.AlterModelOptions(
            name='subscription',
            options={'ordering': ['-next_period_date'], 'verbose_name': 'Suscripción', 'verbose_name_plural': 'Suscripciones'},
        ),
        migrations.RenameField(
            model_name='subscription',
            old_name='next_payment_date',
            new_name='next_period_date',
        ),
        migrations.AddField(
            model_name='subscription',
            name='default_invoice_type',
            field=models.CharField(blank=True, choices=[('FACTURA', 'Factura'), ('BOLETA', 'Boleta')], max_length=20, null=True, verbose_name='Documento esperado'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='direction',
            field=models.CharField(choices=[('PURCHASE', 'Compra')], default='PURCHASE', max_length=10, verbose_name='Sentido'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='is_variable_amount',
            field=models.BooleanField(default=False, help_text='El monto cambia cada período (luz, agua): la OC queda en borrador.', verbose_name='Monto variable'),
        ),
        migrations.AlterField(
            model_name='subscription',
            name='next_period_date',
            field=models.DateField(blank=True, help_text='Inicio del próximo período sin OC generada.', null=True, verbose_name='Próximo período'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='payment_day',
            field=models.PositiveIntegerField(blank=True, null=True, validators=[django.core.validators.MinValueValidator(1), django.core.validators.MaxValueValidator(31)], verbose_name='Día de pago'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='payment_day_type',
            field=models.CharField(blank=True, choices=[('INTERVAL', 'Cada N días'), ('FIXED_DAY', 'Día fijo del mes')], max_length=20, null=True, verbose_name='Tipo de fecha de pago'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='payment_interval_days',
            field=models.PositiveIntegerField(blank=True, null=True, validators=[django.core.validators.MinValueValidator(1)], verbose_name='Intervalo de días'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='renewal_notice_days',
            field=models.PositiveIntegerField(default=30, verbose_name='Días de aviso de término'),
        ),
        migrations.AddField(
            model_name='subscription',
            name='renewal_notified_on',
            field=models.DateField(blank=True, editable=False, help_text='Fecha de fin para la que ya se avisó; evita repetir el aviso.', null=True, verbose_name='Aviso de término enviado'),
        ),
        migrations.AlterField(
            model_name='subscription',
            name='amount',
            field=models.DecimalField(decimal_places=2, help_text='Monto neto por período; la OC le suma el IVA de la línea.', max_digits=12, verbose_name='Monto neto recurrente'),
        ),
        migrations.AddIndex(
            model_name='subscription',
            index=models.Index(fields=['status', 'next_period_date'], name='sub_status_next_period'),
        ),
        migrations.RunPython(copy_payment_config_from_product, noop),
    ]
