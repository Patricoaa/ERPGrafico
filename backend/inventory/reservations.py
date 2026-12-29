"""Stock committed to sales, POS drafts and open work orders, in each product's base unit."""

import logging
from collections import defaultdict
from decimal import Decimal

logger = logging.getLogger(__name__)


def open_ot_reservations(component_ids) -> dict[int, Decimal]:
    """
    Per component: what open work orders (draft or in progress) still have to consume, in the
    component's base unit.

    A material is planned in its own unit (`WorkOrderMaterial.uom`: a ream, a sheet…) while the
    stock is kept in the component's base unit, so each remainder is converted before adding it up.
    One query, whatever the number of components.
    """
    from production.models import WorkOrder, WorkOrderMaterial

    reserved: dict[int, Decimal] = defaultdict(Decimal)
    materials = WorkOrderMaterial.objects.filter(
        component_id__in=list(component_ids),
        work_order__status__in=[WorkOrder.Status.DRAFT, WorkOrder.Status.IN_PROGRESS],
    ).select_related("uom", "component__uom")
    for material in materials:
        remaining = material.quantity_planned - material.quantity_consumed
        if remaining <= 0:
            continue
        reserved[material.component_id] += _in_base_unit(
            remaining, material.uom, material.component.uom
        )
    return reserved


def _in_base_unit(quantity: Decimal, source, target) -> Decimal:
    if source and target and source.pk != target.pk:
        if source.category_id != target.category_id:
            logger.warning("Unidades sin convertir: %s -> %s", source, target)
        else:
            return quantity * source.ratio / target.ratio
    return quantity


def pending_sale_reservations(product_ids) -> dict[int, Decimal]:
    """Per product: what confirmed orders still have to dispatch (#974). One query."""
    from sales.models import SaleLine, SaleOrder

    reserved: dict[int, Decimal] = defaultdict(Decimal)
    lines = (
        SaleLine.objects.filter(
            product_id__in=list(product_ids), order__status=SaleOrder.Status.CONFIRMED
        )
        .exclude(order__delivery_status=SaleOrder.DeliveryStatus.DELIVERED)
        .select_related("uom", "product__uom")
    )
    for line in lines:
        reserved[line.product_id] += _in_base_unit(
            line.quantity_pending, line.uom, line.product.uom
        )
    return reserved


def draft_cart_reservations(product_ids, exclude_draft_id=None) -> dict[int, Decimal]:
    """Per product: what the POS drafts of open sessions hold (#974)."""
    from inventory.models import Product, UoM
    from sales.models import DraftCart

    drafts = DraftCart.objects.filter(pos_session__status="OPEN")
    if exclude_draft_id is not None:
        drafts = drafts.exclude(pk=exclude_draft_id)
    wanted = set(product_ids)
    held = []  # (product id, quantity, unit id)
    for items in drafts.values_list("items", flat=True):
        for item in items if isinstance(items, list) else []:
            product_id = as_id(item.get("id") or item.get("product_id"))
            if product_id in wanted:
                quantity = Decimal(str(item.get("quantity") or 0))
                held.append((product_id, quantity, as_id(item.get("uom_id"))))

    reserved: dict[int, Decimal] = defaultdict(Decimal)
    if not held:
        return reserved
    units = UoM.objects.in_bulk({uom_id for _, _, uom_id in held if uom_id})
    products = Product.objects.select_related("uom").in_bulk({row[0] for row in held})
    for product_id, quantity, uom_id in held:
        product = products.get(product_id)
        base = product.uom if product else None
        reserved[product_id] += _in_base_unit(quantity, units.get(uom_id), base)
    return reserved


def as_id(value) -> int | None:
    try:
        return int(value)
    except (TypeError, ValueError):
        return None
