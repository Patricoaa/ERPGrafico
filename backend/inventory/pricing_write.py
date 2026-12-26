"""Escritura del precio de venta de un producto vía `Product.pricing` (#276 fase 3, ADR-0163).

Upsert por diferencia de la regla BASE y de los ajustes (ADJUSTMENT) del producto. Corre dentro de
la transacción de `ProductService`: cualquier error es un `serializers.ValidationError` con la ruta
del campo (`pricing.base.gross`, `pricing.adjustments.1.min_quantity`) y revierte todo. Las reglas
nunca se borran: las que dejan de venir se desactivan (deletion-policy).

Las invariantes de BD (I1, I2, I7) se validan aquí antes de escribir, para que un IntegrityError
nunca llegue al cliente.
"""

from __future__ import annotations

from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models import Q
from rest_framework import serializers

from .models import PricingRule, Product

_PRODUCT_MODES = {"FIXED", "OPEN"}
_VARIANT_MODES = {"INHERIT", "FIXED", "SURCHARGE"}
_BASE_NAME = "Precio base"


class _AdjustmentInputSerializer(serializers.ModelSerializer):
    """Campos de un ajuste editables desde `pricing.adjustments[i]`."""

    class Meta:
        model = PricingRule
        fields = [
            "name",
            "uom",
            "operator",
            "min_quantity",
            "max_quantity",
            "rule_type",
            "fixed_price",
            "fixed_price_gross",
            "discount_percentage",
            "start_date",
            "end_date",
            "priority",
            "active",
        ]
        extra_kwargs = {"name": {"required": False}}


def _error(path: str, message: str) -> serializers.ValidationError:
    return serializers.ValidationError({path: [message]})


def _flatten(detail, prefix: str) -> dict[str, list]:
    """Errores anidados de un serializer → claves con ruta (`prefix.campo`)."""
    if isinstance(detail, dict):
        out: dict[str, list] = {}
        for key, value in detail.items():
            path = prefix if key == "non_field_errors" else f"{prefix}.{key}"
            out.update(_flatten(value, path))
        return out
    return {prefix: list(detail) if isinstance(detail, list) else [detail]}


def _gross(value, path: str) -> Decimal:
    try:
        return Decimal(str(value))
    except (InvalidOperation, TypeError, ValueError):
        raise _error(path, "Ingrese un monto válido.") from None


# ---------------------------------------------------------------------------------------------
# Base
# ---------------------------------------------------------------------------------------------


def _apply_base(product: Product, base: dict, prefix: str) -> None:
    path = f"{prefix}.base"
    if not isinstance(base, dict):
        raise _error(path, "Formato de precio base inválido.")
    is_variant = product.parent_template_id is not None
    mode = base.get("mode")
    allowed = _VARIANT_MODES if is_variant else _PRODUCT_MODES
    if mode not in allowed:
        if mode == "SURCHARGE":  # I5
            raise _error(f"{path}.mode", "El recargo solo aplica a variantes con plantilla.")
        raise _error(f"{path}.mode", f"Modo inválido. Opciones: {', '.join(sorted(allowed))}.")

    rules = product.pricing_rules.filter(layer=PricingRule.Layer.BASE)
    rule_id = base.get("id")
    if rule_id is not None:
        row = rules.filter(pk=rule_id).first()
        if row is None:
            raise _error(f"{path}.id", "La regla base no pertenece a este producto.")
    else:
        row = rules.filter(active=True).first()

    if mode == "INHERIT":
        for active in rules.filter(active=True):
            active.active = False
            active.save(update_fields=["active"])
        return

    gross = None
    if mode in ("FIXED", "SURCHARGE"):
        if base.get("gross") is None:
            raise _error(f"{path}.gross", "El precio bruto es obligatorio.")
        gross = _gross(base["gross"], f"{path}.gross")
        if mode == "FIXED" and gross <= 0:  # I7
            raise _error(
                f"{path}.gross",
                "Un precio fijo debe ser mayor que 0. Un precio a definir en la venta es abierto.",
            )

    # I2: si se reactiva una BASE vieja, la activa actual deja de serlo.
    for other in rules.filter(active=True).exclude(pk=getattr(row, "pk", None)):
        other.active = False
        other.save(update_fields=["active"])

    row = row or PricingRule(product=product, layer=PricingRule.Layer.BASE)
    # I1: forma fija de la BASE; la unidad es siempre la base del producto.
    row.name = row.name or _BASE_NAME
    row.category = None
    row.uom_id = product.uom_id
    row.operator = PricingRule.Operator.GE
    row.min_quantity = Decimal("0")
    row.max_quantity = None
    row.start_date = row.end_date = None
    row.rule_type = PricingRule.RuleType.FIXED
    row.discount_percentage = None
    row.priority = 0
    row.base_mode = mode
    row.fixed_price_gross = gross
    row.fixed_price = None  # el neto se deriva del bruto en save() (ADR-0151)
    row.active = True
    row.save()


# ---------------------------------------------------------------------------------------------
# Ajustes
# ---------------------------------------------------------------------------------------------


def _selected_variants(product: Product, value, path: str) -> list[int] | None:
    """`variants` de una regla (ADR-0248): ids de variantes de la plantilla; ``None`` = todas."""
    if value is None:
        return None
    if not isinstance(value, list) or any(
        isinstance(pk, bool) or not isinstance(pk, int) for pk in value
    ):
        raise _error(path, "Formato de variantes inválido.")
    if not value:
        raise _error(path, "Elija al menos una variante.")
    ids = set(value)
    if product.variants.filter(pk__in=ids).count() != len(ids):
        raise _error(path, "Hay variantes que no son de este producto.")
    return sorted(ids)


def _apply_adjustments(product: Product, items, prefix: str) -> None:
    from .services import net_write_to_gross

    path = f"{prefix}.adjustments"
    if product.parent_template_id is not None:
        raise _error(path, "Las reglas de precio de una variante se gestionan en su plantilla.")
    if not isinstance(items, list):
        raise _error(path, "Formato de reglas de precio inválido.")

    existing = {r.pk: r for r in product.pricing_rules.filter(layer=PricingRule.Layer.ADJUSTMENT)}
    saved: list[tuple[int, PricingRule]] = []
    for i, item in enumerate(items):
        item_path = f"{path}.{i}"
        if not isinstance(item, dict):
            raise _error(item_path, "Formato de regla de precio inválido.")
        rule_id = item.get("id")
        instance = None
        if rule_id is not None:
            instance = existing.get(rule_id)
            if instance is None:
                raise _error(f"{item_path}.id", "La regla de precio no pertenece a este producto.")
        data = {k: v for k, v in item.items() if k not in ("id", "variants")}
        ser = _AdjustmentInputSerializer(instance=instance, data=data, partial=instance is not None)
        if not ser.is_valid():
            raise serializers.ValidationError(_flatten(ser.errors, item_path))
        values = net_write_to_gross(
            dict(ser.validated_data), "fixed_price", "fixed_price_gross", clear_on_none=True
        )
        rule = instance or PricingRule(product=product)
        for field, value in values.items():
            setattr(rule, field, value)
        rule.layer = PricingRule.Layer.ADJUSTMENT
        rule.base_mode = None
        rule.category = None
        rule.name = rule.name or "Regla de precio"
        if rule.uom_id is None:
            rule.uom_id = product.uom_id
        validate_adjustment_price(rule, error_path=f"{item_path}.fixed_price_gross")
        if "variants" in item:
            targets = _selected_variants(product, item["variants"], f"{item_path}.variants")
            rule.selected_variants_only = targets is not None
        rule.save()
        if "variants" in item:
            rule.variants.set(targets or [])
        saved.append((i, rule))

    kept = {rule.pk for _, rule in saved}
    for rule in existing.values():
        if rule.active and rule.pk not in kept:
            rule.active = False
            rule.save(update_fields=["active"])

    for i, rule in saved:
        if rule.active:
            validate_adjustment_overlap(rule, error_path=f"{path}.{i}.min_quantity")


_FIXED_RULE_TYPES = ("FIXED", "PACKAGE_FIXED")


def validate_adjustment_price(rule: PricingRule, *, error_path: str) -> None:
    """400 si un ajuste activo de precio fijo o de paquete no tiene un precio mayor a 0.

    El motor ignora un total <= 0, pero guardarlo dejaría una regla que parece cobrar 0.
    """
    if not rule.active or rule.rule_type not in _FIXED_RULE_TYPES:
        return
    prices = (rule.fixed_price_gross, rule.fixed_price)
    if not any(price is not None and price > 0 for price in prices):
        raise _error(error_path, "Una regla de precio fijo necesita un precio mayor a 0.")


def validate_adjustment_overlap(rule: PricingRule, *, error_path: str) -> None:
    """400 si otro ajuste activo del mismo alcance queda indistinguible en la resolución.

    Misma prioridad, misma unidad, misma condición de cantidad y fechas que se solapan. Los
    escalones con distinta cota no se consideran solape.
    """
    if not rule.active or rule.layer != PricingRule.Layer.ADJUSTMENT:
        return
    if rule.product_id is not None:
        scope = Q(product_id=rule.product_id, selected_variants_only=rule.selected_variants_only)
    elif rule.category_id is not None:
        scope = Q(category_id=rule.category_id, product__isnull=True)
    else:
        return
    qs = PricingRule.objects.filter(
        scope,
        layer=PricingRule.Layer.ADJUSTMENT,
        active=True,
        priority=rule.priority,
        operator=rule.operator,
        min_quantity=rule.min_quantity,
    )
    qs = qs.filter(uom_id=rule.uom_id) if rule.uom_id else qs.filter(uom__isnull=True)
    qs = (
        qs.filter(max_quantity=rule.max_quantity)
        if rule.max_quantity is not None
        else qs.filter(max_quantity__isnull=True)
    )
    if rule.end_date is not None:
        qs = qs.filter(Q(start_date__isnull=True) | Q(start_date__lte=rule.end_date))
    if rule.start_date is not None:
        qs = qs.filter(Q(end_date__isnull=True) | Q(end_date__gte=rule.start_date))
    if rule.pk is not None:
        qs = qs.exclude(pk=rule.pk)
    if rule.selected_variants_only:  # sin variantes en común no compiten
        qs = qs.filter(variants__in=rule.variants.all()).distinct()
    other = qs.order_by("pk").first()
    if other is not None:
        raise _error(
            error_path,
            f"Se solapa con la regla «{other.name}» (#{other.pk}): misma prioridad, unidad, "
            "condición de cantidad y fechas. Cambie la prioridad, la cota o las fechas.",
        )


@transaction.atomic
def save_adjustment_rule(instance: PricingRule | None, data: dict) -> PricingRule:
    """Alta/edición por `/pricing-rules/` (ajustes de producto o categoría) con control de solape."""
    rule = instance or PricingRule()
    for field, value in data.items():
        setattr(rule, field, value)
    validate_adjustment_price(rule, error_path="fixed_price_gross")
    rule.save()
    validate_adjustment_overlap(rule, error_path="min_quantity")
    return rule


# ---------------------------------------------------------------------------------------------
# Invariantes del producto
# ---------------------------------------------------------------------------------------------


def _ensure_open_has_no_adjustments(product: Product, prefix: str) -> None:
    """I4: un producto con BASE OPEN no tiene ajustes activos."""
    rules = product.pricing_rules.filter(active=True)
    if rules.filter(
        layer=PricingRule.Layer.BASE, base_mode=PricingRule.BaseMode.OPEN
    ).exists() and (rules.filter(layer=PricingRule.Layer.ADJUSTMENT).exists()):
        raise _error(
            f"{prefix}.base.mode",
            "Un precio abierto no admite reglas de precio activas. Desactive las reglas primero.",
        )


def ensure_sellable_has_base(product: Product, *, error_prefix: str = "pricing") -> None:
    """I3: un vendible (no suscripción) tiene BASE activa, propia o de su plantilla."""
    if not product.can_be_sold:
        return
    owners = [product.pk]
    if product.parent_template_id:
        owners.append(product.parent_template_id)
    if PricingRule.objects.filter(
        product_id__in=owners, layer=PricingRule.Layer.BASE, active=True
    ).exists():
        return
    raise _error(
        f"{error_prefix}.base",
        "Un producto vendible necesita un precio base (fijo o abierto)"
        + (" o una plantilla con precio base." if product.parent_template_id else "."),
    )


def apply_product_pricing(
    product: Product, payload: dict | None, *, error_prefix: str = "pricing"
) -> None:
    """Upsert por diferencia de la BASE y los ajustes del producto según `payload`.

    Sin payload no hace nada. Sin la clave `adjustments`, los ajustes no se tocan.
    """
    if payload is None:
        return
    if not isinstance(payload, dict):
        raise _error(error_prefix, "Formato de precios inválido.")
    if payload.get("base") is not None:
        _apply_base(product, payload["base"], error_prefix)
    if "adjustments" in payload:
        _apply_adjustments(product, payload["adjustments"], error_prefix)
    _ensure_open_has_no_adjustments(product, error_prefix)
