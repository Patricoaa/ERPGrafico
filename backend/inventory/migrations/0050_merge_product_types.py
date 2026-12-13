"""ADR-0215 fase 2: quedan tres tipos de producto (Bien, Fabricable, Servicio).

Sin migración de datos: los ambientes se vuelven a sembrar con `setup_demo_data --purge`.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('inventory', '0049_subscription_contract'),
    ]

    operations = [
        migrations.AlterField(
            model_name='historicalproduct',
            name='product_type',
            field=models.CharField(choices=[('STORABLE', 'Bien'), ('MANUFACTURABLE', 'Fabricable'), ('SERVICE', 'Servicio')], default='STORABLE', max_length=30, verbose_name='Tipo'),
        ),
        migrations.AlterField(
            model_name='product',
            name='product_type',
            field=models.CharField(choices=[('STORABLE', 'Bien'), ('MANUFACTURABLE', 'Fabricable'), ('SERVICE', 'Servicio')], default='STORABLE', max_length=30, verbose_name='Tipo'),
        ),
    ]
