"""ADR-0215: la OC de un período se enlaza a su contrato por FK, no por texto en `notes`.

Rellena el enlace de las OC que la tarea de suscripciones generó con
`[METADATA] subscription_id=N, period_date=AAAA-MM-DD`; la migración siguiente crea las restricciones.
Si dos OC vivas dicen cubrir el mismo período, se enlaza la más antigua y la otra queda
sin enlace (se informa por consola).
"""

import re

from django.db import migrations

MARKER = re.compile(r"subscription_id=(\d+), period_date=(\d{4}-\d{2}-\d{2})")


def link_orders_from_notes(apps, schema_editor):
    PurchaseOrder = apps.get_model("purchasing", "PurchaseOrder")
    Subscription = apps.get_model("inventory", "Subscription")
    existing = set(Subscription.objects.values_list("id", flat=True))
    taken = set()
    batch, skipped = [], []
    orders = PurchaseOrder.objects.filter(notes__contains="subscription_id=").order_by("id")
    for order in orders.iterator():
        match = MARKER.search(order.notes or "")
        if not match or int(match.group(1)) not in existing:
            continue
        key = (int(match.group(1)), match.group(2))
        live = order.status != "CANCELLED"
        if live and key in taken:
            skipped.append(order.id)
            continue
        if live:
            taken.add(key)
        order.subscription_id, order.subscription_period = key
        batch.append(order)
    PurchaseOrder.objects.bulk_update(
        batch, ["subscription", "subscription_period"], batch_size=500
    )
    if skipped:
        print(f"\n  OC sin enlazar por período repetido: {skipped}")


def unlink_orders(apps, schema_editor):
    PurchaseOrder = apps.get_model("purchasing", "PurchaseOrder")
    PurchaseOrder.objects.exclude(subscription=None).update(
        subscription=None, subscription_period=None
    )


class Migration(migrations.Migration):

    dependencies = [
        ("inventory", "0049_subscription_contract"),
        ("purchasing", "0016_purchaseorder_subscription_link"),
    ]

    operations = [
        migrations.RunPython(link_orders_from_notes, unlink_orders),
    ]
