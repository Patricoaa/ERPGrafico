"""Fulfillment mode of a manufacturable sale line (ADR-0204, #402).

A line is QUICK when its work order can be created and finished on the spot: the product
allows immediate fulfillment and the line asks for no production stage (its own, else the
product's default ones) nor workshop planning. A line is STOCK (phase 3) when the product keeps inventory and the line brings no
specifications of its own: it ships from the warehouse like a storable, and only the
shortfall is manufactured, by a replenishment work order created at confirmation.
Otherwise it is WORKSHOP: its work order is created at confirmation and the line ships
only once that order is finished.

The mode is frozen on the line when the order is confirmed (``freeze_fulfillment_modes``);
``fulfillment_mode_of`` reads that snapshot and resolves on the fly only for lines that
have none yet (draft orders, lines added after confirmation, data older than ADR-0204).
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from sales.models import SaleLine

PHASE_KEYS = ("prepress", "press", "postpress")
WORKSHOP_PLANNING_KEYS = ("materials_draft", "outsourced_draft")


def _is_manufacturable(sale_line: SaleLine) -> bool:
    product = sale_line.product
    return bool(product and product.strategy.requires_manufacturing_profile)


def has_own_specs(data: dict | None) -> bool:
    """Whether the line brings specifications of its own (design, stages, files, texts or
    workshop planning): such a line is a custom job and always goes to the workshop."""
    if not data:
        return False
    phases = data.get("phases") or {}
    specs = data.get("specifications") or {}
    return bool(
        any(phases.get(key) for key in PHASE_KEYS)
        or any(str(value).strip() for value in specs.values() if value)
        or data.get("design_needed")
        or data.get("design_filenames")
        or data.get("design_files")
        or data.get("folio_enabled")
        or data.get("print_type")
        or str(data.get("description") or "").strip()
        or str(data.get("product_description") or "").strip()
        or any(data.get(key) for key in WORKSHOP_PLANNING_KEYS)
    )


def _line_phases(sale_line: SaleLine, data: dict) -> dict[str, bool]:
    """The stages the line asks for: its own (the manufacturing drawer always writes all
    three), else the product's default stages (ADR-0204, phase 2)."""
    if "phases" in data:
        phases = data.get("phases") or {}
        return {key: bool(phases.get(key)) for key in PHASE_KEYS}
    product = sale_line.product
    return {key: bool(getattr(product, f"mfg_enable_{key}")) for key in PHASE_KEYS}


def resolve_fulfillment_mode(sale_line: SaleLine) -> str | None:
    """The mode the line would take now, from its product and its manufacturing data.

    Reads only the line and its product (no queries beyond the product FK).
    """
    from sales.models import SaleLine

    if not _is_manufacturable(sale_line):
        return None
    # ADR-0204: `allows_immediate_delivery` is a permission; the line decides.
    product = sale_line.product
    data = sale_line.manufacturing_data or {}
    if not product.allows_immediate:
        # Phase 3: a stocked product without the line's own specs ships from the warehouse.
        if product.track_inventory and not has_own_specs(data):
            return SaleLine.FulfillmentMode.STOCK
        return SaleLine.FulfillmentMode.WORKSHOP

    if any(_line_phases(sale_line, data).values()):
        return SaleLine.FulfillmentMode.WORKSHOP
    if any(data.get(key) for key in WORKSHOP_PLANNING_KEYS):
        return SaleLine.FulfillmentMode.WORKSHOP
    return SaleLine.FulfillmentMode.QUICK


def fulfillment_mode_of(sale_line: SaleLine) -> str | None:
    """The line's frozen mode, or the resolved one when it has none yet."""
    if not _is_manufacturable(sale_line):
        return None
    return sale_line.fulfillment_mode or resolve_fulfillment_mode(sale_line)


def is_quick(sale_line: SaleLine) -> bool:
    from sales.models import SaleLine

    return fulfillment_mode_of(sale_line) == SaleLine.FulfillmentMode.QUICK


def is_workshop(sale_line: SaleLine) -> bool:
    from sales.models import SaleLine

    return fulfillment_mode_of(sale_line) == SaleLine.FulfillmentMode.WORKSHOP


def is_stock(sale_line: SaleLine) -> bool:
    from sales.models import SaleLine

    return fulfillment_mode_of(sale_line) == SaleLine.FulfillmentMode.STOCK


def produced_pending_limit(sale_line: SaleLine):
    """What is left to dispatch (line UoM) of a workshop line that was produced short, or None
    when production covers the whole line. Its finished OT says what was actually made."""
    ot = sale_line.work_orders.exclude(status="CANCELLED").first()
    produced = ot.actual_quantity_produced if ot else None
    if produced is None or produced >= sale_line.quantity:
        return None
    return max(produced - sale_line.quantity_delivered, 0)


def freeze_fulfillment_modes(lines) -> None:
    """Resolve and store the mode of every manufacturable line that has none (at confirmation)."""
    for line in lines:
        if line.fulfillment_mode or not _is_manufacturable(line):
            continue
        line.fulfillment_mode = resolve_fulfillment_mode(line)
        # A plain UPDATE: SaleLine.save() re-validates prices and units, not needed here.
        type(line).objects.filter(pk=line.pk).update(fulfillment_mode=line.fulfillment_mode)


def stock_shortfalls(lines) -> list[tuple[SaleLine, object]]:
    """The quantity (product UoM) each STOCK line lacks in the warehouse (ADR-0204, phase 3).

    Call it while the order is still a draft, so its own lines are not yet reserved. Lines of
    the same product draw from the same available stock in line order. Returns only the lines
    with a shortfall.
    """
    from decimal import Decimal

    from inventory.services import UoMService

    available: dict[int, Decimal] = {}
    shortfalls = []
    for line in lines:
        if not is_stock(line):
            continue
        product = line.product
        if product.pk not in available:
            available[product.pk] = max(Decimal(product.qty_available), Decimal("0"))
        needed = UoMService.convert_quantity(line.quantity, from_uom=line.uom, to_uom=product.uom)
        taken = min(available[product.pk], needed)
        available[product.pk] -= taken
        if needed > taken:
            shortfalls.append((line, needed - taken))
    return shortfalls
