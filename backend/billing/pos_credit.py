"""Crédito del checkout POS: quién lo autoriza y con qué límites (#994)."""

import hashlib
import json as _json
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.utils import timezone

from accounting.models import AccountingSettings
from sales.models import SaleOrder
from workflow.models import Task

TASK_TYPE = "CREDIT_POS_REQUEST"


def _compute_cart_snapshot_hash(customer_id, lines) -> str:
    """
    Hash sha256 determinista del carrito para detectar modificaciones post-aprobación.
    Normaliza las líneas ordenándolas por (product_id, qty, price) para que el orden
    de inserción no afecte el resultado.
    """
    canonical = sorted(
        [
            {
                "product_id": str(line.get("product") or line.get("product_id") or ""),
                "qty": str(Decimal(str(line.get("quantity", line.get("qty", 0))))),
                "price": str(Decimal(str(line.get("unit_price_gross", line.get("unit_price", 0))))),
            }
            for line in lines
        ],
        key=lambda x: (x["product_id"], x["qty"], x["price"]),
    )
    payload = _json.dumps({"customer_id": str(customer_id), "lines": canonical}, sort_keys=True)
    return hashlib.sha256(payload.encode()).hexdigest()


def authorize_credit(
    order,
    required_credit: Decimal,
    *,
    approval_task_id=None,
    direct_approval: bool = False,
    user=None,
    cart_lines: list | None = None,
) -> Task | None:
    """Autoriza lo que la venta deja a crédito y anota en el pedido de dónde sale.

    Basta la aprobación de una tarea o la de quien cobra, si la regla se lo permite; si no,
    deciden el cupo del cliente y el porcentaje preaprobado. Devuelve la tarea usada, que se
    marca con ``consume_approval`` al terminar la venta.
    """
    from workflow.services import WorkflowService

    task = None
    if approval_task_id:
        task = _approved_task(approval_task_id, order, required_credit, cart_lines)
        order.credit_approval_task = task
        order.credit_assignment_origin = SaleOrder.CreditOrigin.MANUAL
    elif direct_approval and user and WorkflowService.can_approve(TASK_TYPE, user):
        WorkflowService.enforce_direct_approval_policy(
            document_type="sales.saleorder",
            amount=order.total,
            creator=getattr(order, "created_by", None),
            user=user,
        )
        order.credit_assignment_origin = SaleOrder.CreditOrigin.MANUAL
    elif required_credit > 0:
        order.credit_assignment_origin = _origin_within_limits(order, required_credit)

    if required_credit > 0:
        order.save(update_fields=["credit_assignment_origin", "credit_approval_task"])
    return task


def consume_approval(task: Task, invoice) -> None:
    """Marca la aprobación como usada, para que no sirva en otra venta."""
    task.data = {
        **(task.data or {}),
        "consumed_by_invoice_id": invoice.id,
        "consumed_at": str(timezone.now()),
    }
    task.save(update_fields=["data"])


def _approved_task(task_id, order, required_credit: Decimal, cart_lines: list | None) -> Task:
    """La tarea, si está aprobada y corresponde a esta misma venta."""
    try:
        # Bloqueada: dos checkouts a la vez no pueden usar la misma aprobación.
        task = Task.objects.select_for_update().get(id=task_id, task_type=TASK_TYPE)
    except Task.DoesNotExist as err:
        raise ValidationError("Tarea de aprobación de crédito no encontrada.") from err
    if task.status != Task.Status.COMPLETED:
        raise ValidationError(
            f"La tarea de aprobación de crédito {task.id} aún no está completada."
        )

    data = task.data or {}
    approved_credit = Decimal(data.get("required_credit", "0"))
    if data.get("consumed_by_invoice_id"):
        raise ValidationError(
            f"Seguridad: Esta aprobación de crédito ya fue utilizada en la factura "
            f"#{data['consumed_by_invoice_id']}. Solicite una nueva aprobación."
        )
    customer_id = data.get("customer_id")
    if customer_id and int(customer_id) != order.customer_id:
        raise ValidationError(
            f"Seguridad: La aprobación de crédito fue emitida para otro cliente (ID {customer_id})."
        )
    if required_credit > approved_credit:
        raise ValidationError(
            f"Intento de aumento de crédito no autorizado. "
            f"El crédito requerido (${required_credit:,.0f}) excede el monto "
            f"que fue aprobado previamente (${approved_credit:,.0f})."
        )
    approved_hash = data.get("cart_snapshot_hash")
    if (
        approved_hash
        and cart_lines is not None
        and _compute_cart_snapshot_hash(order.customer_id, cart_lines) != approved_hash
    ):
        raise ValidationError(
            "El carrito ha cambiado desde que se solicitó la aprobación de crédito. "
            "Solicite una nueva aprobación."
        )
    return task


def _origin_within_limits(order, required_credit: Decimal) -> str:
    """Cupo del cliente o, si no alcanza, el porcentaje preaprobado de la venta."""
    customer = order.customer
    if customer.credit_blocked:
        raise ValidationError("El crédito está bloqueado contractualmente para este cliente.")
    if customer.credit_auto_blocked and not customer.is_default_customer:
        raise ValidationError(
            "El cliente se encuentra Auto-Bloqueado por tener deudas con una mora superior "
            "al límite permitido."
        )

    available = customer.credit_available
    if required_credit <= available:
        return SaleOrder.CreditOrigin.CREDIT_PORTFOLIO

    percentage = AccountingSettings.get_solo().pos_default_credit_percentage
    preapproved = order.total * percentage / Decimal("100")
    # Con deuda no hay preaprobado, salvo el cliente genérico, que reúne a muchas personas.
    if required_credit <= preapproved and (
        customer.is_default_customer or customer.credit_balance_used <= 0
    ):
        return SaleOrder.CreditOrigin.FALLBACK

    if customer.credit_limit and customer.credit_limit > 0:
        raise ValidationError(
            f"Límite de crédito excedido. Crédito requerido: ${required_credit:,.0f}, "
            f"Crédito disponible: ${available:,.0f}."
        )
    raise ValidationError(
        f"El cliente no tiene crédito asignado y el monto "
        f"(${required_credit:,.0f}) excede el límite de fallback permitido."
    )
