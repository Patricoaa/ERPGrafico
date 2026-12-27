from django.db import migrations, models


class Migration(migrations.Migration):
    """Solo cambia la etiqueta de FINISHED: «Terminada» → «Finalizada»."""

    dependencies = [
        ("production", "0024_workordermaterial_equivalence_factor"),
    ]

    operations = [
        migrations.AlterField(
            model_name="historicalworkorder",
            name="status",
            field=models.CharField(
                choices=[
                    ("DRAFT", "Borrador"),
                    ("IN_PROGRESS", "En Proceso"),
                    ("FINISHED", "Finalizada"),
                    ("CANCELLED", "Anulada"),
                ],
                default="DRAFT",
                max_length=20,
                verbose_name="Estado",
            ),
        ),
        migrations.AlterField(
            model_name="workorder",
            name="status",
            field=models.CharField(
                choices=[
                    ("DRAFT", "Borrador"),
                    ("IN_PROGRESS", "En Proceso"),
                    ("FINISHED", "Finalizada"),
                    ("CANCELLED", "Anulada"),
                ],
                default="DRAFT",
                max_length=20,
                verbose_name="Estado",
            ),
        ),
    ]
