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
    """``line_data`` de ``partial_dispatch``.

    Cada elemento es un id, que despacha todo lo pendiente, o un dict con id, cantidad y unidad.
    El id puede ser de la línea o de su producto. Lo que no se reconoce se omite.
    """
    lines = list(order.lines.all())
    by_product = {line.product_id: line for line in lines if line.product_id}
    # A igual número, manda el id de línea.
    by_id = by_product | {line.id: line for line in lines}

    line_data = []
    for item in items:
        detail = item if isinstance(item, dict) else None
        key = item
        if detail is not None:
            key = detail.get("line_id") or detail.get("lineId") or detail.get("id")
        try:
            line = by_id.get(key)
        except TypeError:  # un id que no puede ser clave, como una lista
            continue
        if line is None:
            continue
        if detail is None:
            quantity, uom_id = line.quantity_pending, line.uom_id
        else:
            quantity = Decimal(str(detail.get("quantity", 0)))
            uom_id = detail.get("uom") or detail.get("uom_id")
        if quantity > 0:
            line_data.append({"line_id": line.id, "quantity": quantity, "uom_id": uom_id})
    return line_data
