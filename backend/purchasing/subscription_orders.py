"""Una OC por período de cada contrato recurrente (ADR-0215).

Cada ejecución diaria:
1. Vence los contratos cuyo fin ya pasó.
2. Genera la OC de cada período sin OC hasta hoy + `ORDER_LEAD_DAYS`, incluidos los
   atrasados, se haya pagado o no el anterior. La OC y el avance del contrato van en la
   misma transacción; la restricción única (contrato, período) impide duplicados.
   Monto fijo: OC confirmada. Monto variable: OC en borrador para completar con el DTE.
3. Recibe el servicio de las OC confirmadas cuyo período ya llegó (el gasto queda en la
   fecha del período, nunca en el futuro).
4. Avisa los contratos que entran en su ventana de aviso de término.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from datetime import date, timedelta

from django.db import IntegrityError, OperationalError, transaction

from core.prefix_registry import EntityPrefix
from inventory.models import Subscription, Warehouse
from inventory.subscription_service import SubscriptionService

from .models import PurchaseOrder
from .services import PurchasingService

logger = logging.getLogger(__name__)

# Días de anticipación con que se genera la OC de un período.
ORDER_LEAD_DAYS = 7
# Cota por ejecución: lo que quede lo toma la siguiente.
MAX_SUBSCRIPTIONS_PER_RUN = 500


@dataclass
class RunResult:
    generated: list[int] = field(default_factory=list)
    received: list[int] = field(default_factory=list)
    expired: int = 0
    notified: int = 0
    failed: list[str] = field(default_factory=list)


def _label(sub: Subscription) -> str:
    return f"{EntityPrefix.SUBSCRIPTION}-{sub.id}"


class SubscriptionOrderService:
    @staticmethod
    def run(today: date) -> RunResult:
        result = RunResult()
        result.expired = SubscriptionService.expire_due(today)
        SubscriptionOrderService._generate_due(today, result)
        SubscriptionOrderService._receive_due(today, result)
        SubscriptionOrderService._notify_ending(today, result)
        return result

    # ─── 2. Generar ─────────────────────────────────────────────────────────

    @staticmethod
    def _generate_due(today: date, result: RunResult) -> None:
        until = today + timedelta(days=ORDER_LEAD_DAYS)
        due = list(
            Subscription.objects.filter(
                status=Subscription.Status.ACTIVE, next_period_date__lte=until
            )
            .select_related("product", "product__receiving_warehouse", "supplier")
            .order_by("next_period_date", "id")[:MAX_SUBSCRIPTIONS_PER_RUN]
        )
        if len(due) == MAX_SUBSCRIPTIONS_PER_RUN:
            logger.warning(
                "Suscripciones: ejecución acotada a %s contratos.", MAX_SUBSCRIPTIONS_PER_RUN
            )
        for sub in due:
            for period in SubscriptionService.periods_due(sub, until):
                try:
                    order = SubscriptionOrderService.generate_period(sub, period, today=today)
                except IntegrityError:
                    # Otra ejecución ya generó este período: solo se avanza el contrato.
                    logger.info("%s: el período %s ya tenía OC.", _label(sub), period)
                    SubscriptionOrderService._advance(sub, period)
                    continue
                except OperationalError:
                    raise
                except Exception as exc:  # noqa: BLE001 — un contrato no detiene a los demás
                    logger.error("%s, período %s: %s", _label(sub), period, exc, exc_info=True)
                    result.failed.append(f"{_label(sub)} {period}: {exc}")
                    break
                result.generated.append(order.id)

    @staticmethod
    def _advance(sub: Subscription, period: date) -> None:
        if sub.next_period_date == period:
            sub.next_period_date = SubscriptionService.next_due_date(sub, period)
            sub.save(update_fields=["next_period_date", "updated_at"])

    @staticmethod
    @transaction.atomic
    def generate_period(sub: Subscription, period: date, *, today: date) -> PurchaseOrder:
        """La OC del período y el avance del contrato, juntos o nada."""
        amount = 0 if sub.is_variable_amount else round(sub.amount or 0)
        warehouse = sub.product.receiving_warehouse
        order = PurchasingService.create_purchase_order(
            {
                "supplier": sub.supplier,
                "warehouse": warehouse,
                "date": today,
                "subscription": sub,
                "subscription_period": period,
                "notes": f"Renovación automática de {_label(sub)}, período {period.isoformat()}.",
                # La línea toma la tasa de IVA por defecto: el monto del contrato es neto.
                "lines": [{"product": sub.product, "quantity": 1, "unit_cost": amount}],
            }
        )
        SubscriptionOrderService._advance(sub, period)

        from workflow.models import Notification
        from workflow.services import WorkflowService

        if sub.is_variable_amount:
            WorkflowService.create_draft_purchase_order_task(order)
            return order
        PurchasingService.confirm_purchase(order)
        WorkflowService.send_notification(
            notification_type="SUBSCRIPTION_OC_CREATED",
            title=f"Nueva Orden de Suscripción: {order.display_id}",
            message=f"Proveedor: {sub.supplier.name} · período {period.isoformat()}",
            level=Notification.Type.INFO,
            content_object=order,
        )
        return order

    # ─── 3. Recibir ─────────────────────────────────────────────────────────

    @staticmethod
    def _receive_due(today: date, result: RunResult) -> None:
        orders = PurchaseOrder.objects.filter(
            subscription__isnull=False,
            subscription_period__lte=today,
            status=PurchaseOrder.Status.CONFIRMED,
            receiving_status=PurchaseOrder.ReceivingStatus.PENDING,
        ).select_related("warehouse", "subscription")[:MAX_SUBSCRIPTIONS_PER_RUN]
        fallback = None
        for order in orders:
            warehouse = order.warehouse or fallback or Warehouse.objects.order_by("id").first()
            fallback = fallback or warehouse
            if warehouse is None:
                result.failed.append(
                    f"{order.display_id}: no hay bodega para registrar la recepción"
                )
                continue
            try:
                with transaction.atomic():
                    PurchasingService.receive_order(
                        order, warehouse, receipt_date=order.subscription_period
                    )
            except OperationalError:
                raise
            except Exception as exc:  # noqa: BLE001
                logger.error("Recepción de %s: %s", order.display_id, exc, exc_info=True)
                result.failed.append(f"{order.display_id}: {exc}")
                continue
            result.received.append(order.id)

    # ─── 4. Avisar ──────────────────────────────────────────────────────────

    @staticmethod
    def _notify_ending(today: date, result: RunResult) -> None:
        from workflow.models import Notification
        from workflow.services import WorkflowService

        for sub in SubscriptionService.ending_soon(today):
            WorkflowService.send_notification(
                notification_type="SUBSCRIPTION_ENDING",
                title=f"Suscripción por terminar: {sub.product.name}",
                message=(
                    f"{_label(sub)} con {sub.supplier.name} termina el {sub.end_date.isoformat()}."
                ),
                level=Notification.Type.WARNING,
                content_object=sub,
            )
            sub.renewal_notified_on = sub.end_date
            sub.save(update_fields=["renewal_notified_on", "updated_at"])
            result.notified += 1
