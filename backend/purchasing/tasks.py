import logging

from celery import shared_task
from django.utils import timezone

logger = logging.getLogger(__name__)


@shared_task(
    bind=True, autoretry_for=(Exception,), retry_kwargs={"max_retries": 3}, retry_backoff=True
)
def generate_subscription_orders(self):
    """Diaria: una OC por período de cada contrato recurrente (ADR-0215).

    La lógica vive en `purchasing.subscription_orders`; un contrato que falla queda
    registrado y no detiene a los demás. Solo un error de base de datos reintenta la tarea.
    """
    from purchasing.subscription_orders import SubscriptionOrderService

    result = SubscriptionOrderService.run(timezone.localdate())
    if result.failed:
        logger.warning("Suscripciones con error: %s", "; ".join(result.failed))
    return (
        f"Se generaron {len(result.generated)} órdenes de compra de suscripciones, "
        f"se recibieron {len(result.received)}, vencieron {result.expired} suscripciones "
        f"y se enviaron {result.notified} avisos de término."
    )
