"""Entrega de la venta en el checkout POS (#994)."""

from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db.models import F

from inventory.models import Warehouse
from inventory.product_traits import q_service
from sales.models import SaleOrder


def deliver_sale(order, delivery_type: str, *, delivery_date=None, immediate_lines=None) -> None:
    """Despacha ahora lo que corresponda y deja programado el resto.

    ``IMMEDIATE`` despacha todo; ``PARTIAL``, solo ``immediate_lines``; ``SCHEDULED``, nada,
    salvo que solo queden servicios, que se dan por cumplidos en ``delivery_date``; ``PICKUP``
    espera el retiro.
    """
    from production.models import WorkOrder
    from sales.services import SalesService

    if delivery_date:
        WorkOrder.objects.filter(sale_order=order).update(estimated_completion_date=delivery_date)

    if delivery_type == "IMMEDIATE":
        SalesService.dispatch_order(order, _warehouse("realizar despachos"))
    elif delivery_type == "PARTIAL":
        warehouse = _warehouse("realizar despachos")
        line_data = _lines_to_dispatch(order, immediate_lines or [])
        if line_data:
            SalesService.partial_dispatch(order, warehouse, line_data)
        _schedule(order, delivery_date)
    elif delivery_type == "SCHEDULED" and _only_services_pending(order):
        warehouse = _warehouse("registrar cumplimiento")
        SalesService.dispatch_order(order, warehouse, delivery_date=delivery_date)
    elif delivery_type in ("SCHEDULED", "PICKUP"):
        order.delivery_status = SaleOrder.DeliveryStatus.PENDING
        _schedule(order, delivery_date if delivery_type == "SCHEDULED" else None)


def _warehouse(purpose: str) -> Warehouse:
    warehouse = Warehouse.objects.first()
    if not warehouse:
        raise ValidationError(f"Debe existir al menos una bodega para {purpose}.")
    return warehouse


def _schedule(order, delivery_date) -> None:
    if delivery_date:
        order.delivery_date = delivery_date
    order.save()


def _only_services_pending(order) -> bool:
    pending = order.lines.annotate(qty_pending=F("quantity") - F("quantity_delivered")).filter(
        qty_pending__gt=0
    )
    is_service = q_service("product__")
    return pending.filter(is_service).exists() and not pending.exclude(is_service).exists()


def _lines_to_dispatch(order, items: list) -> list[dict]:
    """``line_data`` de ``partial_dispatch`` con lo que se entrega ahora (cantidad > 0)."""
    lines = list(order.lines.order_by("pk"))
    return [
        {
            "line_id": _find_line(lines, item).pk,
            "quantity": quantity,
            "uom_id": item.get("uom") or item.get("uom_id"),
        }
        for item in items
        if (quantity := Decimal(str(item.get("quantity") or 0))) > 0
    ]


def _find_line(lines: list, item: dict):
    """La línea por ``line_id`` o, en una venta nueva, por ``line_index``: su lugar en el carrito.

    ``product_id`` confirma que es la que vio quien vende: despachar otra descuadra el stock.
    """
    if item.get("line_id"):
        found = [line for line in lines if line.pk == item["line_id"]]
    else:
        found = [line for i, line in enumerate(lines) if i == item.get("line_index")]
    if not found or found[0].product_id != item.get("product_id"):
        raise ValidationError(
            "Una línea del despacho parcial no corresponde al pedido. Recargue la página e "
            "indique de nuevo las cantidades a despachar."
        )
    return found[0]
