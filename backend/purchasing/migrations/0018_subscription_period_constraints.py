"""ADR-0215: una sola OC viva por período de contrato; FK y período van juntos."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("purchasing", "0017_link_subscription_orders_from_notes"),
    ]

    operations = [
        migrations.AddConstraint(
            model_name='purchaseorder',
            constraint=models.UniqueConstraint(condition=models.Q(('status', 'CANCELLED'), _negated=True), fields=('subscription', 'subscription_period'), name='po_one_live_order_per_subscription_period'),
        ),
        migrations.AddConstraint(
            model_name='purchaseorder',
            constraint=models.CheckConstraint(condition=models.Q(models.Q(('subscription__isnull', True), ('subscription_period__isnull', True)), models.Q(('subscription__isnull', False), ('subscription_period__isnull', False)), _connector='OR'), name='po_subscription_and_period_together'),
        ),
    ]
