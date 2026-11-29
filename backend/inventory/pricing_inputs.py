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

from django.db.models import (
    Case,
    CharField,
    DecimalField,
    F,
    Max,
    OuterRef,
    Prefetch,
    Q,
    QuerySet,
    Subquery,
    Value,
    When,
)
from django.db.models.functions import Coalesce, NullIf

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


# ---------------------------------------------------------------------------------------------
# Lectura: precio de lista desde la BASE, en SQL (listados) y bloque `pricing` (detalle)
# ---------------------------------------------------------------------------------------------

_PRICE = DecimalField(max_digits=12, decimal_places=0)
_MODE = CharField(max_length=10)
_FIXED = PricingRule.BaseMode.FIXED
_OPEN = PricingRule.BaseMode.OPEN
_SURCHARGE = PricingRule.BaseMode.SURCHARGE


def _base_subqueries(prefix: str = "") -> tuple[Subquery, Subquery]:
    """(modo, bruto) de lista desde las BASE activas propia y de la plantilla, en un SELECT cada uno.

    Cada subquery lee a lo más dos filas (I2: una BASE activa por dueño) por el índice de
    `product_id` y resuelve todo dentro: un `When` que referencia otra anotación de la query
    externa copia su subquery, por eso aquí cada valor se lee una sola vez por fila. El bruto
    devuelve 0 si hay BASE sin precio de lista (OPEN, o SURCHARGE sobre plantilla sin precio) y
    NULL si no hay BASE: así el fallback transitorio distingue «abierto» de «sin base».
    ``prefix`` es la ruta al producto desde el modelo de la query externa (p. ej. ``"bom__product__"``).
    """
    own = Q(product_id=OuterRef(f"{prefix}pk"))
    tpl = Q(product_id=OuterRef(f"{prefix}parent_template_id"))
    rows = (
        PricingRule.objects.filter(own | tpl, layer=PricingRule.Layer.BASE, active=True)
        .values("layer")  # todas son BASE: un solo grupo, o ninguno si no hay BASE
        .annotate(
            own_mode=Max(Case(When(own, then=F("base_mode")), output_field=_MODE)),
            own_gross=Max(Case(When(own, then=F("fixed_price_gross")), output_field=_PRICE)),
            tpl_mode=Max(Case(When(tpl, then=F("base_mode")), output_field=_MODE)),
            tpl_gross=Max(Case(When(tpl, then=F("fixed_price_gross")), output_field=_PRICE)),
        )
    )
    template_gross = Case(When(tpl_mode=_FIXED, then=F("tpl_gross")), default=None, output_field=_PRICE)
    mode = rows.annotate(
        mode=Case(
            When(own_mode=_OPEN, then=Value(_OPEN)),
            When(own_mode=_FIXED, then=Value(_FIXED)),
            When(own_mode=_SURCHARGE, tpl_mode=_OPEN, then=Value(_OPEN)),
            When(own_mode=_SURCHARGE, then=Value(_SURCHARGE)),
            When(tpl_mode=_OPEN, then=Value(_OPEN)),
            default=Value("INHERIT"),  # solo hay fila de la plantilla (variante sin BASE propia)
            output_field=_MODE,
        )
    ).values("mode")
    gross = rows.annotate(
        gross=Coalesce(
            Case(
                When(own_mode=_FIXED, then=F("own_gross")),
                When(own_mode=_SURCHARGE, then=template_gross + F("own_gross")),
                When(own_mode__isnull=True, then=template_gross),
                default=None,
                output_field=_PRICE,
            ),
            Value(0, output_field=_PRICE),
        )
    ).values("gross")
    return Subquery(mode, output_field=_MODE), Subquery(gross, output_field=_PRICE)


def annotate_list_price(qs: QuerySet[Product]) -> QuerySet[Product]:
    """Anota `annotated_list_price_gross` y `annotated_price_mode` desde las BASE activas (ADR-0163).

    Dos subqueries por fila y ningún JOIN (el listado tiene un presupuesto de JOINs por el costo de
    planificación en Postgres, ver `test_product_list_joins`), sin queries extra al serializar:
    - BASE propia FIXED → su bruto; SURCHARGE → bruto de la plantilla + recargo; sin BASE propia en
      una variante → el de la plantilla (`INHERIT`); OPEN (propia o de la plantilla) → `None`/`OPEN`.
    - Sin BASE propia ni de la plantilla, el precio viejo del propio `Product` (transitorio).
    El neto no se anota: el serializer lo deriva con `net_from_gross`. El alias `list_price_gross`
    (para `?ordering=`) copia la subquery del bruto en el ORDER BY: un SELECT más, solo al ordenar.
    """
    mode, _ = _base_subqueries()
    legacy_mode = Case(  # TRANSITIONAL(#276-T7)
        When(is_dynamic_pricing=True, then=Value(_OPEN)),
        When(sale_price_gross__gt=0, then=Value(_FIXED)),
        default=None,
        output_field=_MODE,
    )
    return qs.annotate(
        annotated_price_mode=Coalesce(mode, legacy_mode),  # TRANSITIONAL(#276-T7): Coalesce
        annotated_list_price_gross=list_price_gross_expression(),
    ).alias(list_price_gross=F("annotated_list_price_gross"))  # solo se compila si se ordena


def list_price_gross_expression(prefix: str = ""):
    """Bruto de lista de la BASE (NULL si OPEN o sin base) del producto en ``prefix``, como expresión.

    Lo usa `annotate_list_price` y cualquier query que necesite el precio de lista de un producto
    relacionado (``prefix="bom__product__"``) sin una query aparte.
    """
    _, gross = _base_subqueries(prefix)
    legacy_gross = Case(  # TRANSITIONAL(#276-T7)
        When(
            **{f"{prefix}is_dynamic_pricing": False, f"{prefix}sale_price_gross__gt": 0},
            then=F(f"{prefix}sale_price_gross"),
        ),
        default=Value(0),
        output_field=_PRICE,
    )
    # 0 = con BASE pero sin precio de lista (o sin base ni precio viejo) → NULL.
    return NullIf(Coalesce(gross, legacy_gross), Value(0, output_field=_PRICE))  # TRANSITIONAL(#276-T7)


def _adjustments() -> QuerySet[PricingRule]:
    return PricingRule.objects.filter(layer=PricingRule.Layer.ADJUSTMENT).order_by("-priority", "id")


def pricing_read_prefetches() -> list[Prefetch]:
    """Reglas del bloque `pricing` del detalle, en un número fijo de queries (nunca en el serializer).

    - `pricing_rules_read`: BASE y ajustes propios (activos e inactivos), con lo que lee
      `PricingRuleSerializer`.
    - `category.pricing_adjustments_read` y `parent_template.pricing_adjustments_read`: ajustes
      activos heredables.
    """
    own = PricingRule.objects.select_related("product", "category", "uom").order_by(
        "layer", "-priority", "id"
    )
    return [
        Prefetch("pricing_rules", queryset=own, to_attr="pricing_rules_read"),
        Prefetch(
            "category__pricing_rules",
            queryset=_adjustments().filter(active=True, product__isnull=True),
            to_attr="pricing_adjustments_read",
        ),
        Prefetch(
            "parent_template__pricing_rules",
            queryset=_adjustments().filter(active=True),
            to_attr="pricing_adjustments_read",
        ),
    ]
