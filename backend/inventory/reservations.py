"""Stock committed to open work orders, in each component's base unit (#829)."""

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
        source, target = material.uom, material.component.uom
        if source and target and source.pk != target.pk:
            if source.category_id != target.category_id:
                logger.warning("Unidades sin convertir: %s -> %s", source, target)
            else:
                remaining = remaining * source.ratio / target.ratio
        reserved[material.component_id] += remaining
    return reserved
