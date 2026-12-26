"""Carga en bloque lo que necesita `pricing_engine.resolve_price` (ADR-0163).

Un número de queries constante para cualquier cantidad de productos (ADR-0118): plantillas
faltantes y reglas (BASE y ajustes en la misma query).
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

from .models import PricingRule, Product, UoM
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
        {
            p.parent_template_id: p.parent_template
            for p in products
            if p.parent_template_id and Product.parent_template.is_cached(p)
        }
    )
    missing = ids - known.keys()
    if missing:
        known.update(Product.objects.in_bulk(missing))
    return known


def _template_base(
    template: Product, bases: dict[int, PricingRule]
) -> tuple[str | None, Decimal | None]:
    """(modo, bruto) de la base de una plantilla; (None, None) si no tiene."""
    rule = bases.get(template.id)
    # Sin BASE, o una BASE SURCHARGE en una plantilla (I5 lo impide): no hay base que heredar.
    if rule is None or rule.base_mode == PricingRule.BaseMode.SURCHARGE:
        return None, None
    return (
        rule.base_mode,
        rule.fixed_price_gross if rule.base_mode == PricingRule.BaseMode.FIXED else None,
    )


def _context(p: Product, template: Product | None, bases: dict[int, PricingRule]) -> PricingContext:
    """Base del producto: BASE propia; SURCHARGE = base de la plantilla + recargo; o la de la plantilla.

    Sin BASE propia ni de la plantilla, el contexto no tiene base y el motor lanza `NoBasePrice`.
    """
    own = bases.get(p.id)
    common = dict(
        product_id=p.id,
        category_id=p.category_id,
        template_id=template.id if template is not None else None,
        base_uom=uom_ref(p.uom),
    )
    if own is not None and own.base_mode != PricingRule.BaseMode.SURCHARGE:
        gross = own.fixed_price_gross if own.base_mode == PricingRule.BaseMode.FIXED else None
        return PricingContext(**common, base_mode=own.base_mode, base_gross=gross, base_rule=own)
    if template is None:  # sin BASE, o SURCHARGE sin plantilla (I5 lo impide): sin base.
        return PricingContext(**common, base_mode=None, base_gross=None, base_rule=own)
    mode, gross = _template_base(template, bases)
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
    products: Sequence[Product], on_date: date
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

    selected = [r.pk for rows in by_product.values() for r in rows if r.selected_variants_only]
    # Solo consulta si hay reglas «Solo estas»: (regla, variante) de las variantes pedidas.
    targets = (
        set(
            PricingRule.variants.through.objects.filter(
                pricingrule_id__in=selected, product_id__in=[p.id for p in products]
            ).values_list("pricingrule_id", "product_id")
        )
        if selected
        else set()
    )

    result = {}
    for p in products:
        template = templates.get(p.parent_template_id) if p.parent_template_id else None
        ctx = _context(p, template, bases)
        candidates = list(by_product.get(p.id, []))
        candidates += by_category.get(p.category_id, []) if p.category_id else []
        if template is not None:
            candidates += [
                rule
                for rule in by_product.get(template.id, [])
                if (
                    (rule.pk, p.id) in targets
                    if rule.selected_variants_only
                    else ctx.inherits_template_rules
                )
            ]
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
    NULL si no hay BASE.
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
    template_gross = Case(
        When(tpl_mode=_FIXED, then=F("tpl_gross")), default=None, output_field=_PRICE
    )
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
    - Sin BASE propia ni de la plantilla → `None` (producto no vendible o mal configurado).
    El neto no se anota: el serializer lo deriva con `net_from_gross`. El alias `list_price_gross`
    (para `?ordering=`) copia la subquery del bruto en el ORDER BY: un SELECT más, solo al ordenar.
    """
    mode, _ = _base_subqueries()
    return qs.annotate(
        annotated_price_mode=mode,
        annotated_list_price_gross=list_price_gross_expression(),
    ).alias(list_price_gross=F("annotated_list_price_gross"))  # solo se compila si se ordena


def list_price_gross_expression(prefix: str = ""):
    """Bruto de lista de la BASE (NULL si OPEN o sin base) del producto en ``prefix``, como expresión.

    Lo usa `annotate_list_price` y cualquier query que necesite el precio de lista de un producto
    relacionado (``prefix="bom__product__"``) sin una query aparte.
    """
    _, gross = _base_subqueries(prefix)
    # 0 = BASE sin precio de lista (OPEN); sin BASE la subquery ya es NULL.
    return NullIf(gross, Value(0, output_field=_PRICE))


def _adjustments() -> QuerySet[PricingRule]:
    return PricingRule.objects.filter(layer=PricingRule.Layer.ADJUSTMENT).order_by(
        "-priority", "id"
    )


def pricing_read_prefetches() -> list[Prefetch]:
    """Reglas del bloque `pricing` del detalle, en un número fijo de queries (nunca en el serializer).

    - `pricing_rules_read`: BASE y ajustes propios (activos e inactivos), con lo que lee
      `PricingRuleSerializer`.
    - `category.pricing_adjustments_read` y `parent_template.pricing_adjustments_read`: ajustes
      activos heredables.
    """
    own = (
        PricingRule.objects.select_related("product", "category", "uom")
        .order_by("layer", "-priority", "id")
        .prefetch_related("variants")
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
            queryset=_adjustments().filter(active=True).prefetch_related("variants"),
            to_attr="pricing_adjustments_read",
        ),
    ]


def prefetch_pricing_read(product: Product) -> None:
    """Precarga el bloque `pricing` de un producto recién escrito (descarta una precarga vieja)."""
    from django.db.models import prefetch_related_objects

    product.__dict__.pop("pricing_rules_read", None)
    prefetch_related_objects([product], *pricing_read_prefetches())
