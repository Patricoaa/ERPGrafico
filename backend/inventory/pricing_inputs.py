"""Carga en bloque lo que necesita `pricing_engine.resolve_price` (ADR-0163).

Un número de queries constante para cualquier cantidad de productos (ADR-0118): plantillas
faltantes, reglas candidatas y precios por unidad. El cálculo vive en `pricing_engine`.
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


def _base_gross(product: Product, template: Product | None, multiplier: Decimal | None) -> Decimal:
    from .services import variant_sale_price

    if template is not None:
        return variant_sale_price(product, template, multiplier).gross
    return product.sale_price_gross or gross_from_net(product.sale_price or 0, multiplier)


def load_pricing_inputs(
    products: Sequence[Product], on_date: date, multiplier: Decimal | None = None
) -> dict[int, tuple[PricingContext, list[PricingRule]]]:
    """Contexto y reglas candidatas de cada producto, sin N+1. `products` debe traer `uom` cargado."""
    templates = _templates(products)
    owner_ids = {p.id for p in products} | templates.keys()
    category_ids = {p.category_id for p in products if p.category_id}

    rules = PricingRule.objects.filter(
        Q(active=True)
        & (Q(start_date__isnull=True) | Q(start_date__lte=on_date))
        & (Q(end_date__isnull=True) | Q(end_date__gte=on_date))
        & (Q(product_id__in=owner_ids) | Q(category_id__in=category_ids))
    )
    by_product: dict[int, list[PricingRule]] = defaultdict(list)
    by_category: dict[int, list[PricingRule]] = defaultdict(list)
    for rule in rules:
        if rule.product_id:
            by_product[rule.product_id].append(rule)
        elif rule.category_id:
            by_category[rule.category_id].append(rule)

    uom_prices: dict[int, dict[int, Decimal]] = defaultdict(dict)
    for up in ProductUoMPrice.objects.filter(product_id__in=owner_ids):
        uom_prices[up.product_id][up.uom_id] = up.price_gross

    result = {}
    for p in products:
        template = templates.get(p.parent_template_id) if p.parent_template_id else None
        mode = p.price_inheritance_mode if template is not None else None
        overrides = dict(uom_prices.get(template.id, {})) if template is not None else {}
        overrides.update(uom_prices.get(p.id, {}))
        ctx = PricingContext(
            product_id=p.id,
            category_id=p.category_id,
            template_id=template.id if template is not None else None,
            base_uom=uom_ref(p.uom),
            base_gross=_base_gross(p, template, multiplier),
            surcharge_gross=(p.price_surcharge_gross or Decimal("0")) if mode == "SURCHARGE" else Decimal("0"),
            inherits_template_rules=mode in _TEMPLATE_RULE_MODES,
            uom_base_overrides=overrides,
        )
        candidates = list(by_product.get(p.id, []))
        candidates += by_category.get(p.category_id, []) if p.category_id else []
        if ctx.inherits_template_rules:
            candidates += by_product.get(template.id, [])
        result[p.id] = (ctx, candidates)
    return result
