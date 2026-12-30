"""Validación de stock del carrito completo del POS (ADR-0237, fase 2).

El servidor es la autoridad: suma el consumo de todo el carrito y lo compara con el stock
disponible (en mano menos reservas, la misma cifra que la cantidad fabricable). El POS replica
esta regla en el cliente (`features/pos/utils/stock-calculator.ts`) para responder al instante;
`inventory/tests/fixtures/cart_validation_parity.json` fija los casos que ambos deben
resolver igual.

Regla de reparto por línea de LdM: se consume del primario y luego de cada equivalente, por
prioridad, mientras alcance el stock; lo que ningún material cubre queda en el primario para que
el faltante se informe contra él. Los ítems se procesan en el orden del carrito.
"""

from collections import defaultdict
from decimal import Decimal

from django.core.exceptions import ValidationError
from django.db.models import Prefetch, Sum
from django.utils import timezone

from .sellable import unsellable_reason

EPSILON = 0.0001
_PENDING_EPSILON = 1e-9


def _factor(from_uom, to_uom):
    """Ratio entre unidades de la misma categoría; None si no convierten."""
    if from_uom is None or to_uom is None or from_uom.id == to_uom.id:
        return 1.0
    if from_uom.category_id != to_uom.category_id:
        return None
    return float(from_uom.ratio) / float(to_uom.ratio)


def _parse_items(items):
    parsed = []
    for raw in items:
        try:
            product_id = int(raw.get("product_id"))
            quantity = float(Decimal(str(raw.get("quantity", 0))))
        except (TypeError, ValueError, ArithmeticError):
            continue
        uom_id = raw.get("uom_id")
        try:
            uom_id = int(uom_id) if uom_id is not None else None
        except (TypeError, ValueError):
            uom_id = None
        if quantity > 0:
            parsed.append((product_id, quantity, uom_id))
    return parsed


def _load(parsed, draft_id=None):
    """Productos del carrito con LdM vigente, componentes y equivalentes; stock neto anotado."""
    from inventory.models import Product, Stock, UoM
    from inventory.services import ProductService
    from production.models import BillOfMaterials, BillOfMaterialsLineSubstitute

    product_ids = {p for p, _, _ in parsed}
    uom_ids = {u for _, _, u in parsed if u}
    products = {
        p.id: p
        for p in Product.objects.filter(id__in=product_ids)
        .select_related("uom")
        .prefetch_related(
            Prefetch(
                "boms",
                queryset=BillOfMaterials.objects.filter(active=True)
                .select_related("yield_uom")
                .prefetch_related(
                    "lines__component__uom",
                    "lines__uom",
                    Prefetch(
                        "lines__substitutes",
                        queryset=BillOfMaterialsLineSubstitute.objects.select_related(
                            "component__uom"
                        ).order_by("priority"),
                    ),
                ),
            )
        )
    }
    uoms = {u.id: u for u in UoM.objects.filter(id__in=uom_ids)} if uom_ids else {}

    stocked = {}
    for product in products.values():
        stocked[product.id] = product
        for bom in product.boms.all():
            for line in bom.lines.all():
                stocked[line.component_id] = line.component
                for sub in line.substitutes.all():
                    stocked[sub.component_id] = sub.component
    if stocked:
        ProductService.bulk_annotate_reserved_qty(list(stocked.values()), exclude_draft_id=draft_id)
        totals = {
            row["product_id"]: row["total"]
            for row in Stock.objects.filter(product_id__in=stocked)
            .values("product_id")
            .annotate(total=Sum("quantity"))
        }
        for pid, product in stocked.items():
            product.annotated_current_stock = totals.get(pid, Decimal("0"))
    return products, uoms, stocked


def _available(product):
    on_hand = float(getattr(product, "annotated_current_stock", None) or 0)
    reserved = float(getattr(product, "annotated_qty_reserved", None) or 0)
    return max(0.0, on_hand - reserved)


def _candidates(line, stock_of):
    """Materiales de una línea (primario y equivalentes por prioridad) con su consumo por lote."""
    sources = [(line.component, 1.0)]
    sources += [(s.component, float(s.quantity_factor) or 1.0) for s in line.substitutes.all()]
    out = []
    for component, factor in sources:
        conv = _factor(line.uom, component.uom) if line.uom_id else 1.0
        if conv is None:
            continue  # un equivalente que no convierte se descarta, no la línea
        out.append((component, float(line.quantity) * factor * conv, stock_of(component)))
    return out


def _prices(items, products, uoms):
    """Precio de las líneas que lo piden (`with_price`), con el motor de `effective-sale-price`.

    ``line`` es la posición en ``items``: un fabricable puede repetirse en varias líneas.
    """
    from accounting.utils import get_vat_multiplier
    from inventory.pricing_engine import NoBasePrice
    from inventory.pricing_inputs import load_pricing_inputs
    from inventory.services import PricingService

    wanted = [(i, raw) for i, raw in enumerate(items) if raw.get("with_price")]
    priced = [products[raw["product_id"]] for _, raw in wanted if raw["product_id"] in products]
    if not priced:
        return []
    inputs = load_pricing_inputs(priced, timezone.localdate())
    vat_multiplier = get_vat_multiplier()

    rows = []
    for index, raw in wanted:
        product = products.get(raw["product_id"])
        if product is None:
            continue
        try:
            resolution = PricingService.resolve_product_price(
                product, raw["quantity"], uom=uoms.get(raw.get("uom_id")), inputs=inputs
            )
        except NoBasePrice:
            rows.append({"line": index, "error": PricingService.NO_BASE_PRICE_MESSAGE})
        except ValidationError as error:
            rows.append({"line": index, "error": " ".join(error.messages)})
        else:
            rows.append({"line": index, **PricingService.price_payload(resolution, vat_multiplier)})
    return rows


def validate_cart(items, draft_id=None):
    """Consumo total del carrito y faltantes.

    ``items``: ``[{"product_id", "quantity", "uom_id"}]`` en el orden del carrito. Devuelve
    ``{"valid", "consumption": {product_id: qty}, "shortages": [...], "unsellable": [...],
    "prices": [...]}``.
    ``unsellable`` son los productos que la venta rechazaría (`inventory.sellable`); ``prices``,
    el precio de las líneas con ``with_price``. ``draft_id`` es el borrador de este mismo carrito:
    no cuenta como reserva, o el carrito competiría consigo mismo.
    """
    parsed = _parse_items(items)
    if not parsed:
        return {"valid": True, "consumption": {}, "shortages": [], "unsellable": [], "prices": []}

    products, uoms, stocked = _load(parsed, draft_id)
    consumption = defaultdict(float)  # solo se escribe con consumo real; leer con .get

    def stock_of(component):
        return _available(stocked.get(component.id, component))

    for product_id, quantity, uom_id in parsed:
        product = products.get(product_id)
        if product is None:
            continue
        item_uom = uoms.get(uom_id)
        factor = _factor(item_uom, product.uom) if item_uom else 1.0
        qty_ref = quantity * (factor if factor is not None else 1.0)

        bom = next((b for b in product.boms.all() if b.active), None)
        if product.strategy.can_have_bom and bom is not None:
            batches = qty_ref / product._bom_yield_in_base_uom(bom)
            for line in bom.lines.all():
                if line.is_outsourced or line.component.product_type == "SERVICE":
                    continue
                candidates = _candidates(line, stock_of)
                pending = batches
                for component, per_batch, stock in candidates:
                    if pending <= 0 or per_batch <= 0:
                        continue
                    left = max(0.0, stock - consumption.get(component.id, 0.0))
                    takes = pending if len(candidates) == 1 else min(pending, left / per_batch)
                    if takes > 0:
                        consumption[component.id] += takes * per_batch
                    pending -= takes
                if pending > _PENDING_EPSILON and candidates:
                    component, per_batch, _ = candidates[0]
                    consumption[component.id] += pending * per_batch
        elif product.product_type == "STORABLE":
            consumption[product.id] += qty_ref

    shortages = []
    for component_id, required in consumption.items():
        available = stock_of(stocked[component_id]) if component_id in stocked else 0.0
        if required > available + EPSILON:
            shortages.append(
                {
                    "component_id": component_id,
                    "component_name": stocked[component_id].name
                    if component_id in stocked
                    else str(component_id),
                    "required_qty": round(required, 4),
                    "available_qty": round(available, 4),
                }
            )
    unsellable = [
        {"product_id": product.id, "reason": reason}
        for product in products.values()
        if (reason := unsellable_reason(product))
    ]
    return {
        "valid": not shortages and not unsellable,
        "consumption": {pid: round(q, 6) for pid, q in consumption.items()},
        "shortages": shortages,
        "unsellable": unsellable,
        "prices": _prices(items, products, uoms),
    }
