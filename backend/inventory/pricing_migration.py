"""Corte de datos de #276 (fase 3): precio de venta de ``Product`` → reglas BASE.

Lo llama ``inventory/migrations/0041_prices_to_rules`` con los modelos históricos
(``apps``). No usa ``save()`` de los modelos reales: la BASE y su historial se crean con
``bulk_create``, así que no aparece un registro histórico con la fecha de la migración.
La aritmética de IVA va por ``accounting.vat`` (ADR-0151) con el multiplicador leído de
``AccountingSettings`` del estado histórico.
"""

from collections import Counter
from decimal import Decimal

from django.db.models import Q

from accounting.vat import gross_from_net, net_from_gross

BASE_NAME = "Precio base"
CHANGE_REASON = "migrado desde Product.sale_price_gross"
BATCH_SIZE = 500
COUNT_KEYS = (
    "bases_fixed",
    "bases_open",
    "bases_surcharge",
    "zero_to_open",
    "uom_adjustments",
    "history_rows",
    "history_closing",
    "no_uom",
)
_PRODUCT_FIELDS = (
    "pk",
    "name",
    "uom_id",
    "parent_template_id",
    "price_inheritance_mode",
    "is_dynamic_pricing",
    "sale_price_gross",
    "price_surcharge",
    "price_surcharge_gross",
)


def _vat_multiplier(apps) -> Decimal:
    settings = apps.get_model("accounting", "AccountingSettings").objects.first()
    rate = settings.default_vat_rate if settings else Decimal("19.00")
    return Decimal("1") + rate / Decimal("100")


def _base_mode(product, mult) -> tuple[str, Decimal | None, bool]:
    """(modo, bruto, ¿bruto 0 pasado a OPEN?) de la BASE del producto."""
    if product.parent_template_id and product.price_inheritance_mode == "SURCHARGE":
        gross = product.price_surcharge_gross
        if not gross:
            net = product.price_surcharge
            gross = gross_from_net(net, mult) if net is not None else Decimal("0")
        return "SURCHARGE", gross, False
    if product.is_dynamic_pricing:
        return "OPEN", None, False
    if product.sale_price_gross and product.sale_price_gross > 0:
        return "FIXED", product.sale_price_gross, False
    return "OPEN", None, True


def _eligible_products(apps):
    Product = apps.get_model("inventory", "Product")
    PricingRule = apps.get_model("inventory", "PricingRule")
    with_base = PricingRule.objects.filter(layer="BASE", active=True).values("product_id")
    return (
        Product.objects.filter(can_be_sold=True)
        .exclude(product_type="SUBSCRIPTION")
        .filter(
            Q(parent_template__isnull=True)
            | Q(price_inheritance_mode__in=("OVERRIDE", "SURCHARGE"))
        )
        .exclude(pk__in=with_base)
        .only(*_PRODUCT_FIELDS)
        .order_by("pk")
    )


def _create_bases(apps, mult, counts: Counter, stdout) -> list:
    PricingRule = apps.get_model("inventory", "PricingRule")
    rules = []
    for product in _eligible_products(apps).iterator(chunk_size=BATCH_SIZE):
        mode, gross, zero = _base_mode(product, mult)
        counts[f"bases_{mode.lower()}"] += 1
        if zero:
            counts["zero_to_open"] += 1
            if stdout is not None:
                stdout.write(f"  bruto 0 → precio abierto: {product.name} (id {product.pk})\n")
        if product.uom_id is None:
            counts["no_uom"] += 1
            if stdout is not None:
                stdout.write(f"  sin unidad base: {product.name} (id {product.pk})\n")
        rules.append(
            PricingRule(
                name=BASE_NAME,
                layer="BASE",
                base_mode=mode,
                product_id=product.pk,
                uom_id=product.uom_id,
                operator="GE",
                min_quantity=Decimal("0"),
                max_quantity=None,
                rule_type="FIXED",
                fixed_price_gross=gross,
                fixed_price=net_from_gross(gross, mult) if gross is not None else None,
                active=True,
            )
        )
    return PricingRule.objects.bulk_create(rules, batch_size=BATCH_SIZE)


def _history_row(HistoricalPricingRule, base, rule_fields, mult, gross, when, user_id, kind):
    snapshot = {name: getattr(base, name) for name in rule_fields}
    snapshot.update(fixed_price_gross=gross, fixed_price=net_from_gross(gross, mult))
    return HistoricalPricingRule(
        **snapshot,
        history_date=when,
        history_user_id=user_id,
        history_type=kind,
        history_change_reason=CHANGE_REASON,
    )


def _history_rows(apps, fixed_bases: dict, mult, counts: Counter):
    """Un registro de la BASE por cada cambio de ``sale_price_gross`` > 0 del producto.

    Si el último traspasado no es el bruto vigente (p. ej. 0039 lo cambió sin historial), se
    cierra con un registro del bruto vigente fechado en el último cambio del producto.
    """
    PricingRule = apps.get_model("inventory", "PricingRule")
    HistoricalProduct = apps.get_model("inventory", "HistoricalProduct")
    HistoricalPricingRule = apps.get_model("inventory", "HistoricalPricingRule")
    rule_fields = [f.attname for f in PricingRule._meta.concrete_fields]
    events = (
        HistoricalProduct.objects.filter(id__in=list(fixed_bases))
        .order_by("id", "history_date", "history_id")
        .values_list("id", "sale_price_gross", "history_date", "history_user_id")
        .iterator(chunk_size=BATCH_SIZE)
    )
    last: dict[int, Decimal] = {}
    latest: dict[int, tuple] = {}  # producto -> (fecha, usuario) de su último registro

    def closing(product_id):
        base = fixed_bases[product_id]
        if product_id in last and last[product_id] != base.fixed_price_gross:
            when, user_id = latest[product_id]
            counts["history_closing"] += 1
            return _history_row(
                HistoricalPricingRule, base, rule_fields, mult, base.fixed_price_gross, when, user_id, "~"
            )
        return None

    current = None
    for product_id, gross, when, user_id in events:
        if current is not None and product_id != current and (row := closing(current)) is not None:
            yield row
        current = product_id
        latest[product_id] = (when, user_id)
        if not gross or gross <= 0 or last.get(product_id) == gross:
            continue
        yield _history_row(
            HistoricalPricingRule, fixed_bases[product_id], rule_fields, mult, gross, when, user_id,
            "~" if product_id in last else "+",
        )
        last[product_id] = gross
    if current is not None and (row := closing(current)) is not None:
        yield row


def _carry_history(apps, bases, mult, counts: Counter) -> int:
    HistoricalPricingRule = apps.get_model("inventory", "HistoricalPricingRule")
    fixed = {b.product_id: b for b in bases if b.base_mode == "FIXED"}
    total, batch = 0, []
    for row in _history_rows(apps, fixed, mult, counts):
        batch.append(row)
        if len(batch) >= BATCH_SIZE:
            total += len(HistoricalPricingRule.objects.bulk_create(batch))
            batch.clear()
    if batch:
        total += len(HistoricalPricingRule.objects.bulk_create(batch))
    return total


def _uom_adjustments(apps, mult) -> int:
    PricingRule = apps.get_model("inventory", "PricingRule")
    ProductUoMPrice = apps.get_model("inventory", "ProductUoMPrice")
    rules = [
        PricingRule(
            name=f"Precio por {up.uom.name}",
            layer="ADJUSTMENT",
            base_mode=None,
            product_id=up.product_id,
            uom_id=up.uom_id,
            operator="GE",
            min_quantity=Decimal("0"),
            rule_type="FIXED",
            fixed_price_gross=up.price_gross,
            fixed_price=net_from_gross(up.price_gross, mult),
            active=True,
        )
        for up in ProductUoMPrice.objects.select_related("uom").order_by("pk")
    ]
    return len(PricingRule.objects.bulk_create(rules, batch_size=BATCH_SIZE))


def migrate_prices_to_rules(apps, *, stdout=None) -> dict[str, int]:
    """Crea la BASE de cada producto vendible, su historial y los ajustes por unidad.

    Idempotente respecto de las BASE: un producto que ya tiene una BASE activa se salta.
    Las reglas ``ADJUSTMENT`` existentes no se tocan.
    """
    mult = _vat_multiplier(apps)
    counts: Counter = Counter()
    bases = _create_bases(apps, mult, counts, stdout)
    counts["history_rows"] = _carry_history(apps, bases, mult, counts)
    counts["uom_adjustments"] = _uom_adjustments(apps, mult)
    return {key: counts[key] for key in COUNT_KEYS}
