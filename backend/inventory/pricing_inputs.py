"""Carga en bloque lo que necesita `pricing_engine.resolve_price` (ADR-0163).

Un número de queries constante para cualquier cantidad de productos (ADR-0118): plantillas
faltantes, reglas (BASE y ajustes en la misma query) y, transitoriamente, precios por unidad.
El cálculo vive en `pricing_engine`.
"""
from __future__ import annotations

from collections import defaultdict
from collections.abc import Sequence
from datetime import date
from decimal import Decimal

from django.db.models import Q

from accounting.vat import gross_from_net

from .models import PricingRule, Product, ProductUoMPrice, UoM
from .pricing_engine import PricingContext, UoMRef

_TEMPLATE_RULE_MODES = {"INHERIT", "SURCHARGE"}


def uom_ref(uom: UoM | None) -> UoMRef | None:
    if uom is None:
        return None
    return UoMRef(uom.id, uom.category_id, Decimal(str(uom.ratio)))


def _templates(products: Sequence[Product]) -> dict[int, Product]:
    ids = {p.parent_template_id for p in products if p.parent_template_id}
    known = {p.id: p for p in products if p.id in ids}
    # Plantillas ya en caché (select_related/prefetch): no se vuelven a pedir.
    known.update(
        {p.parent_template_id: p.parent_template for p in products
         if p.parent_template_id and Product.parent_template.is_cached(p)}
    )
    missing = ids - known.keys()
    if missing:
        known.update(Product.objects.in_bulk(missing))
    return known


# TRANSITIONAL(#276-T7): todo lo `_legacy_*` lee las columnas viejas de Product mientras existan;
# solo se usa para productos sin BASE activa (ni propia ni de la plantilla). Una BASE siempre gana.
def _legacy_base(
    product: Product, template: Product | None, multiplier: Decimal | None
) -> tuple[str | None, Decimal | None]:  # TRANSITIONAL(#276-T7)
    """(modo, bruto) desde los campos viejos: dinámico → OPEN; bruto > 0 → FIXED; si no, sin base."""
    from .services import variant_sale_price  # TRANSITIONAL(#276-T7)

    mode = product.price_inheritance_mode if template is not None else None
    dynamic = product.is_dynamic_pricing or (mode in _TEMPLATE_RULE_MODES and template.is_dynamic_pricing)
    if dynamic:
        return "OPEN", None
    if template is not None:
        gross = variant_sale_price(product, template, multiplier).gross
    else:
        gross = product.sale_price_gross or gross_from_net(product.sale_price or 0, multiplier)
    return ("FIXED", gross) if gross and gross > 0 else (None, None)


def _legacy_context(
    p: Product, template: Product | None, multiplier: Decimal | None
) -> PricingContext:  # TRANSITIONAL(#276-T7)
    mode = p.price_inheritance_mode if template is not None else None
    base_mode, gross = _legacy_base(p, template, multiplier)
    return PricingContext(
        product_id=p.id,
        category_id=p.category_id,
        template_id=template.id if template is not None else None,
        base_uom=uom_ref(p.uom),
        base_mode=base_mode,
        base_gross=gross,
        base_rule=None,
        surcharge_gross=(p.price_surcharge_gross or Decimal("0")) if mode == "SURCHARGE" else Decimal("0"),
        inherits_template_rules=mode in _TEMPLATE_RULE_MODES,
    )


# TRANSITIONAL(#276-T7)
def _legacy_uom_adjustments(owner_ids: set[int], bases: dict[int, PricingRule]) -> list[PricingRule]:
    """`ProductUoMPrice` de productos sin BASE, como ajustes sin guardar (igual que la migración)."""
    return [
        PricingRule(
            name=f"Precio por unidad {up.uom_id}", layer=PricingRule.Layer.ADJUSTMENT, product_id=up.product_id,
            uom_id=up.uom_id, operator="GE", min_quantity=Decimal("0"), rule_type="FIXED",
            fixed_price_gross=up.price_gross, priority=0, active=True,
        )
        for up in ProductUoMPrice.objects.filter(product_id__in=owner_ids)
        if up.product_id not in bases
    ]


def _template_base(
    template: Product, bases: dict[int, PricingRule], multiplier: Decimal | None
) -> tuple[str | None, Decimal | None]:
    """(modo, bruto) de la base de una plantilla."""
    rule = bases.get(template.id)
    if rule is None:
        return _legacy_base(template, None, multiplier)  # TRANSITIONAL(#276-T7)
    return rule.base_mode, rule.fixed_price_gross if rule.base_mode == PricingRule.BaseMode.FIXED else None


def _context(
    p: Product, template: Product | None, bases: dict[int, PricingRule], multiplier: Decimal | None
) -> PricingContext:
    """Base del producto: BASE propia; SURCHARGE = base de la plantilla + recargo; o la de la plantilla."""
    own = bases.get(p.id)
    if own is None and (template is None or template.id not in bases):
        return _legacy_context(p, template, multiplier)  # TRANSITIONAL(#276-T7)
    common = dict(
        product_id=p.id,
        category_id=p.category_id,
        template_id=template.id if template is not None else None,
        base_uom=uom_ref(p.uom),
    )
    if own is not None and own.base_mode != PricingRule.BaseMode.SURCHARGE:
        gross = own.fixed_price_gross if own.base_mode == PricingRule.BaseMode.FIXED else None
        return PricingContext(**common, base_mode=own.base_mode, base_gross=gross, base_rule=own)
    if template is None:  # SURCHARGE sin plantilla (I5 lo impide): sin base.
        return PricingContext(**common, base_mode=None, base_gross=None, base_rule=own)
    mode, gross = _template_base(template, bases, multiplier)
    surcharge = Decimal("0")
    if own is not None:
        surcharge = own.fixed_price_gross or Decimal("0")
        gross = gross + surcharge if gross is not None else None
    return PricingContext(
        **common,
        base_mode=mode,
        base_gross=gross,
        base_rule=own if own is not None else bases.get(template.id),
        surcharge_gross=surcharge,
        inherits_template_rules=True,
    )


def load_pricing_inputs(
    products: Sequence[Product], on_date: date, multiplier: Decimal | None = None
) -> dict[int, tuple[PricingContext, list[PricingRule]]]:
    """Contexto y ajustes candidatos de cada producto, sin N+1. `products` debe traer `uom` cargado.

    Las BASE activas salen de la misma query que los ajustes y se separan por `layer`.
    """
    templates = _templates(products)
    owner_ids = {p.id for p in products} | templates.keys()
    category_ids = {p.category_id for p in products if p.category_id}

    rules = PricingRule.objects.filter(
        Q(active=True)
        & (Q(start_date__isnull=True) | Q(start_date__lte=on_date))
        & (Q(end_date__isnull=True) | Q(end_date__gte=on_date))
        & (Q(product_id__in=owner_ids) | Q(category_id__in=category_ids))
    )
    bases: dict[int, PricingRule] = {}
    by_product: dict[int, list[PricingRule]] = defaultdict(list)
    by_category: dict[int, list[PricingRule]] = defaultdict(list)
    for rule in rules:
        if rule.layer == PricingRule.Layer.BASE:
            bases[rule.product_id] = rule
        elif rule.product_id:
            by_product[rule.product_id].append(rule)
        elif rule.category_id:
            by_category[rule.category_id].append(rule)
    for rule in _legacy_uom_adjustments(owner_ids, bases):  # TRANSITIONAL(#276-T7)
        by_product[rule.product_id].append(rule)

    result = {}
    for p in products:
        template = templates.get(p.parent_template_id) if p.parent_template_id else None
        ctx = _context(p, template, bases, multiplier)
        candidates = list(by_product.get(p.id, []))
        candidates += by_category.get(p.category_id, []) if p.category_id else []
        if ctx.inherits_template_rules:
            candidates += by_product.get(template.id, [])
        result[p.id] = (ctx, candidates)
    return result
