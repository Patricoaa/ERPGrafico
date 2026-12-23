"""Nombre de las variantes (ADR-0238).

``Product.name`` de una variante guarda su nombre completo: es lo que leen ventas, facturas, OT y
stock. ``variant_display_name`` guarda solo el nombre que alguien escribió a mano; ``None``
significa automático: «Plantilla (Valor, Valor)», con los valores en orden de atributo.
"""

from simple_history.utils import bulk_update_with_history

from .models import Product

NAME_MAX_LENGTH = Product._meta.get_field("name").max_length
BATCH_SIZE = 500


def auto_name(template_name: str, values) -> str:
    labels = [str(v.value) for v in sorted(values, key=lambda v: (v.attribute_id, v.pk))]
    name = f"{template_name} ({', '.join(labels)})" if labels else template_name
    return name[:NAME_MAX_LENGTH]


def set_variant_name(variant: Product, requested: str | None, values) -> None:
    """Fija el nombre de ``variant`` sin guardarla.

    Vacío, igual al automático o igual al de la plantilla (no distingue a la variante) es
    automático; cualquier otro es personalizado.
    """
    template_name = variant.parent_template.name
    automatic = auto_name(template_name, values)
    requested = (requested or "").strip()
    custom = requested if requested not in ("", automatic, template_name) else None
    variant.name = custom or automatic
    variant.variant_display_name = custom


def refresh_auto_names(variants) -> int:
    """Recalcula los nombres automáticos de ``variants`` (queryset); respeta los personalizados."""
    changed = []
    for variant in (
        variants.filter(parent_template__isnull=False, variant_display_name__isnull=True)
        .select_related("parent_template")
        .prefetch_related("attribute_values")
    ):
        name = auto_name(variant.parent_template.name, variant.attribute_values.all())
        if name != variant.name:
            variant.name = name
            changed.append(variant)
    if changed:
        bulk_update_with_history(changed, Product, ["name"], batch_size=BATCH_SIZE)
    return len(changed)
