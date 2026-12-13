import logging

from django.db.models import Exists, OuterRef
from django.db.models.signals import post_delete, post_save, pre_save
from django.dispatch import receiver
from django.utils import timezone

from .models import PricingRule, Product, StockMove, Subscription

logger = logging.getLogger(__name__)


@receiver(pre_save, sender=Product)
def product_pre_save(sender, instance, **kwargs):
    """
    Store the old cost_price to detect changes after save.
    """
    if instance.pk:
        try:
            old_instance = Product.objects.get(pk=instance.pk)
            instance._old_cost_price = old_instance.cost_price
            instance._old_subscription_amount = old_instance.subscription_amount
        except Product.DoesNotExist:
            instance._old_cost_price = None
            instance._old_subscription_amount = None
    else:
        instance._old_cost_price = None
        instance._old_subscription_amount = None


@receiver(post_save, sender=Product)
def product_post_save(sender, instance, created, **kwargs):
    """
    Handles side effects of product updates:
    1. Synchronize subscriptions.
    2. Check for low margin if cost price changed (el precio de venta lo vigila `pricing_rule_post_save`).
    """
    old_cost = getattr(instance, "_old_cost_price", None)
    cost_changed = (created and instance.cost_price > 0) or (
        not created and old_cost != instance.cost_price
    )
    if cost_changed:
        _queue_margin_check([instance.id])


def _queue_margin_check(product_ids) -> None:
    """Encola `check_product_margin_task` por producto, después del commit."""
    from django.db import transaction

    from .tasks import check_product_margin_task

    for product_id in product_ids:
        try:
            transaction.on_commit(lambda pid=product_id: check_product_margin_task.delay(pid))
        except Exception as e:
            logger.error(f"Failed to queue margin check for product {product_id}: {e}")


@receiver(post_save, sender=PricingRule)
def pricing_rule_post_save(sender, instance, **kwargs):
    """Un cambio de la BASE re-chequea el margen del producto y de las variantes que la heredan.

    Una variante depende de la BASE de su plantilla si no tiene BASE activa propia (INHERIT) o si
    la suya es un recargo (SURCHARGE, precio = plantilla + recargo).
    """
    if instance.layer != PricingRule.Layer.BASE or not instance.product_id:
        return
    own_price = PricingRule.objects.filter(
        layer=PricingRule.Layer.BASE, active=True, product_id=OuterRef("pk")
    ).exclude(base_mode=PricingRule.BaseMode.SURCHARGE)
    dependents = Product.objects.filter(parent_template_id=instance.product_id).exclude(
        Exists(own_price)
    )
    _queue_margin_check([instance.product_id, *dependents.values_list("id", flat=True)])


@receiver(post_save, sender=StockMove)
def handle_stock_move_updates(sender, instance, created, **kwargs):
    """
    Handles side effects of stock movements:
    1. Resets unit cost to 0 if stock is zero (requested by business rule).
    2. Invalidates report cache (T-24).
    3. Actualiza el stock en la nueva tabla Stock usando las ubicaciones.
    """

    from core.cache import invalidate_report_cache

    from .services import InventoryService

    invalidate_report_cache("inventory")

    product = instance.product

    if created and product.track_inventory and product.strategy.allows_stock_moves:
        # Phase 3: Update based on Location
        # Add to destination if internal
        if (
            instance.destination_location
            and instance.destination_location.location_type == "INTERNAL"
        ):
            InventoryService.actualizar_stock(
                product.id, instance.destination_location.warehouse_id, instance.quantity
            )

        # Subtract from source if internal
        if instance.source_location and instance.source_location.location_type == "INTERNAL":
            InventoryService.actualizar_stock(
                product.id, instance.source_location.warehouse_id, -instance.quantity
            )

    if not product.track_inventory:
        return

    # 1. Reset Cost if stock reached zero or less
    # Note: We check physical stock (qty_on_hand)
    if product.qty_on_hand <= 0 and product.cost_price != 0:
        product.cost_price = 0
        product.save(update_fields=["cost_price"])


@receiver(post_delete, sender=StockMove)
def handle_stock_move_delete(sender, instance, **kwargs):
    from core.cache import invalidate_report_cache

    from .services import InventoryService

    invalidate_report_cache("inventory")

    # Reverse the quantity changes
    if instance.destination_location and instance.destination_location.location_type == "INTERNAL":
        InventoryService.actualizar_stock(
            instance.product.id, instance.destination_location.warehouse_id, -instance.quantity
        )

    if instance.source_location and instance.source_location.location_type == "INTERNAL":
        InventoryService.actualizar_stock(
            instance.product.id, instance.source_location.warehouse_id, instance.quantity
        )


@receiver(post_save, sender=Product)
def product_subscription_sync(sender, instance, created, **kwargs):
    """
    Handles both creation and updates for SUBSCRIPTION products:
    1. Creation: Auto-activates subscription if enabled.
    2. Update: Synchronizes changes to all associated ACTIVE subscriptions.
    """
    if instance.product_type != Product.Type.SUBSCRIPTION:
        return

    from .subscription_service import SubscriptionService

    if created:
        # --- CREATION LOGIC ---
        if not instance.auto_activate_subscription:
            return

        if not instance.subscription_supplier or (
            not instance.is_variable_amount and not instance.subscription_amount
        ):
            logger.warning(f"Product {instance.id} missing supplier or amount for auto-activation")
            return

        start_date = instance.subscription_start_date or timezone.localdate()

        subscription = Subscription.objects.create(
            product=instance,
            supplier=instance.subscription_supplier,
            start_date=start_date,
            next_payment_date=start_date,  # Temp
            amount=instance.subscription_amount or 0,
            currency="CLP",
            status=Subscription.Status.ACTIVE,
            recurrence_period=instance.recurrence_period or Product.RecurrencePeriod.MONTHLY,
            notes="Activada automáticamente desde configuración de producto",
        )

        subscription.next_payment_date = SubscriptionService.calculate_next_payment_date(
            subscription, from_date=start_date
        )
        if not instance.is_indefinite and instance.contract_end_date:
            subscription.end_date = instance.contract_end_date
        subscription.save()

        logger.info(f"Auto-created subscription {subscription.id}")

    else:
        # --- UPDATE/SYNC LOGIC ---
        active_subs = Subscription.objects.filter(
            product=instance, status=Subscription.Status.ACTIVE
        )

        if active_subs.exists():
            old_amount = getattr(instance, "_old_subscription_amount", None)
            for sub in active_subs:
                # El monto propio de un contrato (p. ej. el de su OC) no se pisa: solo se
                # actualiza el que seguía al producto (ADR-0215).
                if old_amount is not None and sub.amount == old_amount:
                    sub.amount = instance.subscription_amount or 0
                sub.recurrence_period = (
                    instance.recurrence_period or Product.RecurrencePeriod.MONTHLY
                )
                sub.end_date = instance.contract_end_date if not instance.is_indefinite else None

                # Align next payment date with new configuration
                SubscriptionService.align_next_payment_date(sub)
                sub.save()

            logger.info(
                f"Synchronized {active_subs.count()} active subscriptions for product {instance.id}"
            )
