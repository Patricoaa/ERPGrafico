"""Motor puro de precios de venta (ADR-0163).

`resolve_price` no consulta la BD: recibe el contexto del producto y las reglas candidatas ya
cargadas (`inventory.pricing_inputs`). Lo usan la línea de venta, el listado de productos y el
endpoint `effective-sale-price`, así que lo que se muestra y lo que se cobra salen del mismo cálculo.
"""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date
from decimal import ROUND_HALF_UP, Decimal
from typing import TYPE_CHECKING

from accounting.vat import gross_from_net

if TYPE_CHECKING:
    from .models import PricingRule

_PESO = Decimal("1")
_LOWER_BOUND_OPERATORS = {"GE", "GT", "EQ", "BT"}

# Alcance de una regla: menor es más específico.
_SCOPE_PRODUCT, _SCOPE_SELECTED, _SCOPE_TEMPLATE, _SCOPE_CATEGORY = 0, 1, 2, 3


class IncompatibleUoM(ValueError):
    """La unidad de la línea no pertenece a la categoría de la unidad base del producto."""


class NoBasePrice(Exception):
    """El producto no tiene precio base (ni propio ni heredado): vendible mal configurado (I3)."""


@dataclass(frozen=True)
class UoMRef:
    id: int
    category_id: int
    ratio: Decimal


@dataclass(frozen=True)
class PricingContext:
    """Base resuelta del producto. Un `SURCHARGE` ya llega como `FIXED` (plantilla + recargo)."""

    product_id: int
    category_id: int | None
    template_id: int | None
    base_uom: UoMRef | None
    base_mode: str | None  # "FIXED" | "OPEN" | None (sin base)
    base_gross: Decimal | None  # en base_uom; None si OPEN o sin base
    base_rule: PricingRule | None  # la BASE que da el precio (propia, o la de la plantilla)
    surcharge_gross: Decimal = Decimal("0")
    inherits_template_rules: bool = False


@dataclass(frozen=True)
class PriceResolution:
    """Outcome of resolving a sale price: final price, price before rules, and the rule applied."""

    price_gross: Decimal | None
    list_price_gross: Decimal | None
    rule: PricingRule | None
    source: str  # "BASE" | "RULE" | "OPEN"


def _peso(value: Decimal) -> Decimal:
    return value.quantize(_PESO, rounding=ROUND_HALF_UP)


def _line_base(ctx: PricingContext, uom: UoMRef) -> Decimal:
    base_uom = ctx.base_uom
    if uom.id == base_uom.id:
        return ctx.base_gross
    if uom.category_id != base_uom.category_id:
        raise IncompatibleUoM(
            f"La unidad {uom.id} no es de la misma categoría que la unidad base {base_uom.id}."
        )
    return _peso(ctx.base_gross * uom.ratio / base_uom.ratio)


def _scope(ctx: PricingContext, rule: PricingRule) -> int | None:
    if rule.product_id is not None:
        if rule.selected_variants_only:
            # ADR-0248: el cargador solo entrega las que incluyen a esta variante. Vale también con
            # precio propio, y no para la plantilla misma.
            is_own_template = ctx.template_id is not None and rule.product_id == ctx.template_id
            return _SCOPE_SELECTED if is_own_template else None
        if rule.product_id == ctx.product_id:
            return _SCOPE_PRODUCT
        if ctx.inherits_template_rules and rule.product_id == ctx.template_id:
            return _SCOPE_TEMPLATE
        return None
    if rule.category_id is not None and rule.category_id == ctx.category_id:
        return _SCOPE_CATEGORY
    return None


def _quantity_matches(rule: PricingRule, quantity: Decimal) -> bool:
    op, low, high = rule.operator, rule.min_quantity, rule.max_quantity
    if op == "GE":
        return quantity >= low
    if op == "GT":
        return quantity > low
    if op == "LE":
        return quantity <= low
    if op == "LT":
        return quantity < low
    if op == "EQ":
        return quantity == low
    if op == "BT":
        return low <= quantity <= high if high is not None else quantity >= low
    return False


def _is_candidate(
    rule: PricingRule, ctx: PricingContext, quantity: Decimal, uom: UoMRef, on_date: date
) -> bool:
    if not rule.active or rule.layer == "BASE":
        return False
    if rule.start_date is not None and rule.start_date > on_date:
        return False
    if rule.end_date is not None and rule.end_date < on_date:
        return False
    if rule.uom_id is None:
        if uom.id != ctx.base_uom.id:
            return False
    elif rule.uom_id != uom.id:
        return False
    return _quantity_matches(rule, quantity)


def _sort_key(scope: int, rule: PricingRule) -> tuple[int, int, Decimal, int, int]:
    lower_bound = rule.min_quantity if rule.operator in _LOWER_BOUND_OPERATORS else Decimal("0")
    start = rule.start_date.toordinal() if rule.start_date else 0
    return (scope, -rule.priority, -lower_bound, -start, -(rule.id or 0))


def _fixed_total(rule: PricingRule, vat_multiplier: Decimal | None) -> Decimal | None:
    if rule.fixed_price_gross is not None:
        return rule.fixed_price_gross
    if rule.fixed_price is not None:
        return gross_from_net(rule.fixed_price, vat_multiplier)
    return None


def _apply(
    rule: PricingRule,
    scope: int,
    ctx: PricingContext,
    quantity: Decimal,
    base: Decimal,
    vat_multiplier: Decimal | None,
) -> Decimal | None:
    if rule.rule_type == "DISCOUNT_PERCENTAGE":
        if rule.discount_percentage is None:
            return None
        return _peso(base * (1 - rule.discount_percentage / Decimal("100")))
    total = _fixed_total(rule, vat_multiplier)
    if total is None or total <= 0:  # un precio fijo en 0 no se cobra: la regla no aplica
        return None
    price = _peso(total / quantity) if rule.rule_type == "PACKAGE_FIXED" and quantity > 0 else total
    if scope == _SCOPE_TEMPLATE:
        price += ctx.surcharge_gross
    return price


def resolve_price(
    ctx: PricingContext,
    rules: Iterable[PricingRule],
    quantity: Decimal,
    uom: UoMRef | None,
    on_date: date,
    vat_multiplier: Decimal | None = None,
) -> PriceResolution:
    """Precio bruto unitario para `quantity` unidades de `uom` en `on_date`.

    Base `OPEN` → sin precio (`source="OPEN"`); sin base → `NoBasePrice`. Si no, base en la
    unidad de la línea → primer ajuste candidato según (alcance, prioridad, condición más
    estrecha, inicio más reciente, id). Gana uno; no se acumulan. Sin ajuste, gana la BASE.
    """
    if ctx.base_mode == "OPEN":
        return PriceResolution(None, None, None, "OPEN")
    if ctx.base_gross is None:
        raise NoBasePrice(f"El producto {ctx.product_id} no tiene precio base.")
    uom = uom or ctx.base_uom
    if ctx.base_uom is None or uom is None:
        return PriceResolution(ctx.base_gross, ctx.base_gross, ctx.base_rule, "BASE")

    base = _line_base(ctx, uom)
    ranked = sorted(
        (
            (_sort_key(scope, rule), scope, rule)
            for rule in rules
            if (scope := _scope(ctx, rule)) is not None
            and _is_candidate(rule, ctx, quantity, uom, on_date)
        ),
        key=lambda item: item[0],
    )
    for _, scope, rule in ranked:
        price = _apply(rule, scope, ctx, quantity, base, vat_multiplier)
        if price is not None:
            return PriceResolution(price, base, rule, "RULE")
    return PriceResolution(base, base, ctx.base_rule, "BASE")
