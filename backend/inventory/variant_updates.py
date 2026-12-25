"""Datos propios de las variantes que se guardan junto con su plantilla (`variant_updates`, #851).

Cada fila es ``{id, name?, code?, barcodes?, pricing?, can_be_sold?, receiving_warehouse?,
preferred_supplier?}``; una clave ausente no cambia nada. Es todo
o nada con el guardado de la plantilla, y los errores llevan la clave
``variant_updates.{i}.{campo}``.
"""

from contextlib import contextmanager

from django.core.exceptions import ValidationError

from contacts.models import Contact

from .barcodes import check_sku_is_not_a_barcode, release_barcodes, sync_barcodes
from .models import Product, Warehouse
from .pricing_write import apply_product_pricing, ensure_sellable_has_base
from .variant_naming import NAME_MAX_LENGTH, set_variant_name

CODE_MAX_LENGTH = Product._meta.get_field("code").max_length


@contextmanager
def _errors_at(prefix: str):
    """Antepone ``prefix`` a los campos de un error de una sola variante."""
    try:
        yield
    except ValidationError as exc:
        fields = exc.message_dict if hasattr(exc, "error_dict") else {"id": exc.messages}
        raise ValidationError({f"{prefix}.{field}": m for field, m in fields.items()}) from exc


def _text(row: dict, field: str, max_length: int) -> str:
    value = row[field]
    if value is not None and not isinstance(value, str):
        raise ValidationError({field: "El texto no es válido."})
    value = (value or "").strip()
    if len(value) > max_length:
        raise ValidationError({field: f"Máximo {max_length} caracteres."})
    return value


def _bool(row: dict, field: str) -> bool:
    if not isinstance(row[field], bool):
        raise ValidationError({field: "Debe ser verdadero o falso."})
    return row[field]


def _reference(row: dict, field: str, model, current_pk, **filters):
    """Instancia de `model` con el id de `row[field]`, o ``None`` para quitarla.

    Solo se exige que esté activa al cambiarla: la que ya tiene puede haberse archivado después.
    """
    value = row[field]
    if value is None:
        return None
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValidationError({field: "El valor no es válido."})
    queryset = model.objects.filter(pk=value)
    if value != current_pk:
        queryset = queryset.filter(**filters)
    found = queryset.first()
    if found is None:
        raise ValidationError({field: "No existe o no está disponible."})
    return found


def _check_code_is_free(variant: Product) -> None:
    owner = Product.objects.filter(code=variant.code).exclude(pk=variant.pk).first()
    if owner is not None:
        raise ValidationError({"code": f"«{variant.code}» ya es el SKU de {owner.name}."})
    check_sku_is_not_a_barcode(variant)


def apply_variant_updates(template: Product, updates) -> None:
    if not updates:
        return
    if not isinstance(updates, list) or not all(isinstance(row, dict) for row in updates):
        raise ValidationError({"variant_updates": "El formato no es válido."})

    ids = [row["id"] for row in updates if isinstance(row.get("id"), int)]
    variants = (
        Product.objects.filter(parent_template=template, pk__in=ids)
        .select_related("category", "uom", "sale_uom", "purchase_uom")
        .prefetch_related("attribute_values", "barcodes")
        .in_bulk()
    )
    rows = []
    for index, row in enumerate(updates):
        variant = variants.pop(row.get("id"), None) if isinstance(row.get("id"), int) else None
        if variant is None:
            raise ValidationError(
                {f"variant_updates.{index}.id": "No es una variante de este producto o se repite."}
            )
        variant.parent_template = template
        rows.append((f"variant_updates.{index}", row, variant))

    # Primero se sueltan los SKU y códigos que cambian: así dos variantes pueden intercambiarlos.
    new_codes: dict[int, str | None] = {}
    for prefix, row, variant in rows:
        with _errors_at(prefix):
            if "code" in row:
                code = _text(row, "code", CODE_MAX_LENGTH) or None
                if code != variant.code:
                    new_codes[variant.pk] = code
            if row.get("barcodes") is not None:
                release_barcodes(variant, row["barcodes"])
    if new_codes:
        Product.objects.filter(pk__in=new_codes).update(code=None)

    for prefix, row, variant in rows:
        with _errors_at(prefix):
            changed = variant.pk in new_codes
            starts_selling = False
            if changed:
                variant.code = new_codes[variant.pk]
                if variant.code:
                    _check_code_is_free(variant)
            if "name" in row:
                previous = (variant.name, variant.variant_display_name)
                requested = _text(row, "name", NAME_MAX_LENGTH)
                set_variant_name(variant, requested, variant.attribute_values.all())
                changed |= previous != (variant.name, variant.variant_display_name)
            if "can_be_sold" in row:
                sells = _bool(row, "can_be_sold")
                starts_selling = sells and not variant.can_be_sold
                changed |= sells != variant.can_be_sold
                variant.can_be_sold = sells
            if "receiving_warehouse" in row:
                warehouse = _reference(
                    row,
                    "receiving_warehouse",
                    Warehouse,
                    variant.receiving_warehouse_id,
                    is_active=True,
                )
                changed |= (warehouse and warehouse.pk) != variant.receiving_warehouse_id
                variant.receiving_warehouse = warehouse
            if "preferred_supplier" in row:
                supplier = _reference(
                    row, "preferred_supplier", Contact, variant.preferred_supplier_id
                )
                changed |= (supplier and supplier.pk) != variant.preferred_supplier_id
                variant.preferred_supplier = supplier
            if changed:
                variant.save()
            sync_barcodes(variant, row.get("barcodes"))
        if "pricing" in row:
            apply_product_pricing(variant, row["pricing"], error_prefix=f"{prefix}.pricing")
        if "pricing" in row or starts_selling:
            ensure_sellable_has_base(variant, error_prefix=f"{prefix}.pricing")  # I3
