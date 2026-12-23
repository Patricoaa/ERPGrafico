"""Datos que una variante comparte con su plantilla (ADR-0238).

Se editan en la plantilla y llegan a todas sus variantes al guardarla; en una variante son de
solo lectura. Una diferencia puntual (p. ej. una etapa) se ajusta en la línea de venta.
"""

from django.core.exceptions import ValidationError

from .models import Product, StockMove

VARIANT_SHARED_FIELDS = (
    "category",
    "product_type",
    "uom",
    "sale_uom",
    "purchase_uom",
    "can_be_purchased",
    "track_inventory",
    "allows_immediate_delivery",
    "mfg_enable_prepress",
    "mfg_enable_press",
    "mfg_enable_postpress",
    "mfg_prepress_design",
    "mfg_prepress_specs",
    "mfg_prepress_folio",
    "mfg_press_offset",
    "mfg_press_digital",
    "mfg_press_special",
    "mfg_postpress_finishing",
    "mfg_postpress_binding",
)
# Lo que una variante toma de la plantilla al nacer y después es suyo. `has_bom` no va aquí:
# indica una LdM propia y lo activa `BillOfMaterials.save()`.
VARIANT_INITIAL_FIELDS = (
    "can_be_sold",
    "receiving_warehouse",
    "preferred_supplier",
    "cost_price",
)

# `product_type` no cambia en una plantilla con variantes (`assert_type_is_kept`).
_PROPAGATED_FIELDS = tuple(f for f in VARIANT_SHARED_FIELDS if f != "product_type")
# Congelado en una variante con movimientos → lo que depende de ello y tampoco puede llegarle.
_FROZEN_FIELDS = {
    "uom": ("uom", "sale_uom", "purchase_uom"),
    "track_inventory": ("track_inventory", "allows_immediate_delivery"),
}


def assert_shared_fields_are_kept(variant: Product, data: dict, allowed_sale_uoms) -> None:
    """Rechaza cambiar en una variante lo que se define en su plantilla; reenviarlo igual vale."""
    changed = [f for f in VARIANT_SHARED_FIELDS if f in data and data[f] != getattr(variant, f)]
    if allowed_sale_uoms is not None:
        sent = {uom.pk for uom in allowed_sale_uoms}
        if sent != set(variant.allowed_sale_uoms.values_list("pk", flat=True)):
            changed.append("allowed_sale_uoms")
    if changed:
        message = f"Este dato se define en la plantilla «{variant.parent_template.name}»."
        raise ValidationError({field: message for field in changed})


def assert_type_is_kept(template: Product, data: dict) -> None:
    new_type = data.get("product_type", template.product_type)
    if new_type != template.product_type and template.variants.exists():
        raise ValidationError(
            {"product_type": "No se puede cambiar el tipo de una plantilla con variantes."}
        )


def frozen_values(template: Product) -> dict:
    return {field: getattr(template, field) for field in _FROZEN_FIELDS}


def propagate_to_variants(template: Product, *, before: dict, can_be_sold_changed: bool) -> None:
    """Iguala las variantes a ``template``, ya guardada: ``save()`` deriva algunos campos.

    ``before`` es ``frozen_values`` antes del guardado. Si esta edición cambia la unidad o el
    control de inventario y una variante con movimientos no puede seguirla, se rechaza todo. Si la
    diferencia es anterior, esa variante conserva lo suyo.
    """
    children = list(
        Product.objects.filter(parent_template=template)
        .select_related("category", "uom", "sale_uom", "purchase_uom")
        .prefetch_related("allowed_sale_uoms")
    )
    if not children:
        return
    used = set(
        StockMove.objects.filter(product__parent_template=template)
        .values_list("product_id", flat=True)
        .distinct()
    )
    changed_now = {field for field, value in before.items() if getattr(template, field) != value}
    sale_uoms = list(template.allowed_sale_uoms.all())
    sale_uom_ids = {uom.pk for uom in sale_uoms}

    blocked = []
    for child in children:
        kept = set()
        if child.pk in used:
            for field, dependents in _FROZEN_FIELDS.items():
                if getattr(child, field) != getattr(template, field):
                    kept.update(dependents)
                    if field in changed_now:
                        blocked.append(child.name)
        updates = {
            field: getattr(template, field)
            for field in _PROPAGATED_FIELDS
            if field not in kept and getattr(child, field) != getattr(template, field)
        }
        if can_be_sold_changed and child.can_be_sold != template.can_be_sold:
            updates["can_be_sold"] = template.can_be_sold
        if blocked:
            continue
        if updates:
            for field, value in updates.items():
                setattr(child, field, value)
            child.save()
        if "uom" not in kept and {u.pk for u in child.allowed_sale_uoms.all()} != sale_uom_ids:
            child.allowed_sale_uoms.set(sale_uoms)

    if blocked:
        names = ", ".join(dict.fromkeys(blocked[:3]))
        more = len(set(blocked)) - 3
        raise ValidationError(
            "No se puede cambiar la unidad base ni el control de inventario: ya tienen movimientos "
            f"de stock {names}{f' y {more} más' if more > 0 else ''}."
        )
