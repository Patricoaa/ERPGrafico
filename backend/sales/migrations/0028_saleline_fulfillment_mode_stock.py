from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [
        ("sales", "0027_saleline_fulfillment_mode"),
    ]

    operations = [
        migrations.AlterField(
            model_name="saleline",
            name="fulfillment_mode",
            field=models.CharField(
                blank=True,
                choices=[("QUICK", "Entrega inmediata"), ("WORKSHOP", "Taller"), ("STOCK", "Desde stock")],
                editable=False,
                max_length=10,
                null=True,
                verbose_name="Modo de cumplimiento",
            ),
        ),
    ]
