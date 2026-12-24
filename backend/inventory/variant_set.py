"""Qué variantes tiene una plantilla (ADR-0239).

Todas las variantes activas usan los mismos atributos, con un valor por atributo, y ninguna
combinación se repite. Las reglas se comprueban sobre el conjunto final, así que una misma
operación puede agregar un atributo a todas o intercambiar valores entre dos variantes.
"""

from dataclasses import dataclass, field

from django.core.exceptions import ValidationError
from django.db.models import Prefetch

from .models import Product, ProductAttributeValue

# Las listas de variantes cargan hasta 200 (`StandardResultsSetPagination.max_page_size`).
MAX_VARIANTS = 200
NAME_MAX_LENGTH = Product._meta.get_field("name").max_length


@dataclass
class VariantRow:
    """Una fila de la lista revisada. ``variant`` es ``None`` si se crea."""

    index: int
    variant: Product | None
    values: list | None  # None: no cambian
    data: dict = field(repr=False)

    @property
    def has_name(self) -> bool:
        return "name" in self.data


def variants_with_values(template: Product) -> list[Product]:
    """Variantes de ``template``, archivadas incluidas, con sus atributos (2 queries)."""
    values = ProductAttributeValue.objects.select_related("attribute")
    return list(
        Product.objects.filter(parent_template=template)
        .prefetch_related(Prefetch("attribute_values", queryset=values))
        .order_by("pk")
    )


def _signature(values) -> frozenset:
    return frozenset(value.pk for value in values)


def _attributes(values) -> frozenset:
    return frozenset(value.attribute_id for value in values)


def assert_has_room(current: int, new: int) -> None:
    if current + new > MAX_VARIANTS:
        raise ValidationError(
            f"Un producto admite hasta {MAX_VARIANTS} variantes, archivadas incluidas: tiene "
            f"{current} y se crearían {new}."
        )


def assert_same_attributes(variants: list[Product], attribute_ids: frozenset) -> None:
    """Las variantes activas deben usar justo ``attribute_ids``."""
    for variant in variants:
        if variant.is_active and _attributes(variant.attribute_values.all()) != attribute_ids:
            raise ValidationError(
                "Todas las variantes deben usar los mismos atributos. Indique el valor que toma "
                f"cada variante existente, como «{variant.name}»."
            )


def assert_variant_fits(variant: Product) -> None:
    """Comprueba una variante activa contra las demás activas (editarla o restaurarla)."""
    template = variant.parent_template
    if not (template.is_active and template.has_variants):
        raise ValidationError({"is_active": "La plantilla está archivada o no usa variantes."})
    own = list(variant.attribute_values.all())
    if len(_attributes(own)) != len(own):
        raise ValidationError({"attribute_values": "Elija un solo valor por atributo."})
    for other in variants_with_values(template):
        if other.pk == variant.pk or not other.is_active:
            continue
        values = other.attribute_values.all()
        if _signature(values) == _signature(own):
            raise ValidationError({"attribute_values": f"«{other.name}» ya usa estos atributos."})
        if _attributes(values) != _attributes(own):
            raise ValidationError(
                {"attribute_values": f"Debe usar los mismos atributos que «{other.name}»."}
            )


def _as_ids(raw, error: ValidationError) -> list[int]:
    if not isinstance(raw, list) or any(
        isinstance(i, bool) or not isinstance(i, int | str) for i in raw
    ):
        raise error
    try:
        return [int(i) for i in raw]
    except ValueError:
        raise error from None


def review_rows(template: Product, rows) -> list[VariantRow]:
    """Valida la lista revisada contra ``template`` y la deja lista para aplicar.

    Fila: ``{id?, values?, name?}``. Con ``id`` cambia esa variante (y la restaura si estaba
    archivada); sin ``id`` crea una, o restaura la archivada que ya tenga esa combinación. Los
    errores llevan la clave ``variants.{i}.{campo}``.
    """
    if not isinstance(rows, list) or not rows:
        raise ValidationError({"variants": "Indique al menos una variante."})
    if len(rows) > MAX_VARIANTS:
        raise ValidationError({"variants": f"Envíe hasta {MAX_VARIANTS} variantes."})

    existing = variants_with_values(template)
    by_id = {v.pk: v for v in existing}
    errors: dict[str, str] = {}
    value_ids: dict[int, list[int]] = {}
    for i, row in enumerate(rows):
        if not isinstance(row, dict):
            raise ValidationError({f"variants.{i}": "La fila no es válida."})
        if row.get("values") is not None:
            invalid = ValidationError({f"variants.{i}.values": "Los valores no son válidos."})
            value_ids[i] = _as_ids(row["values"], invalid)
        name = row.get("name")
        if name is not None and not isinstance(name, str):
            errors[f"variants.{i}.name"] = "El nombre no es válido."
        elif name and len(name.strip()) > NAME_MAX_LENGTH:
            errors[f"variants.{i}.name"] = f"Máximo {NAME_MAX_LENGTH} caracteres."

    known = ProductAttributeValue.objects.select_related("attribute").in_bulk(
        {pk for ids in value_ids.values() for pk in ids}
    )
    archived = {_signature(v.attribute_values.all()): v for v in existing if not v.is_active}
    reviewed: list[VariantRow] = []
    seen_ids: set[int] = set()
    for i, row in enumerate(rows):
        values = None
        if i in value_ids:
            values = [known[pk] for pk in dict.fromkeys(value_ids[i]) if pk in known]
            if not values or len(values) != len(set(value_ids[i])):
                errors[f"variants.{i}.values"] = "Elija valores que existan."
                continue
            if len(_attributes(values)) != len(values):
                errors[f"variants.{i}.values"] = "Elija un solo valor por atributo."
                continue
        variant = None
        if row.get("id") is not None:
            variant = by_id.get(row["id"]) if isinstance(row["id"], int) else None
            if variant is None or variant.pk in seen_ids:
                errors[f"variants.{i}.id"] = "La variante no es de este producto o está repetida."
                continue
        elif values is None:
            errors[f"variants.{i}.values"] = "Elija los atributos de la variante."
            continue
        else:
            variant = archived.get(_signature(values))
            if variant is not None and variant.pk in seen_ids:
                errors[f"variants.{i}.values"] = "Esta combinación está repetida."
                continue
        if variant is not None:
            seen_ids.add(variant.pk)
        reviewed.append(VariantRow(index=i, variant=variant, values=values, data=row))
    if errors:
        raise ValidationError(errors)

    _assert_final_set(existing, reviewed)
    return reviewed


def _assert_final_set(existing: list[Product], rows: list[VariantRow]) -> None:
    touched = {row.variant.pk for row in rows if row.variant is not None}
    # Combinación → nombre de quien la usa. Las archivadas también cuentan: se restauran.
    taken: dict[frozenset, str] = {}
    untouched_active = []
    for variant in existing:
        if variant.pk in touched:
            continue
        taken.setdefault(_signature(variant.attribute_values.all()), variant.name)
        if variant.is_active:
            untouched_active.append(variant)

    errors: dict[str, str] = {}
    attribute_ids: frozenset | None = None
    for row in rows:
        values = row.values if row.values is not None else list(row.variant.attribute_values.all())
        signature = _signature(values)
        if signature in taken:
            errors[f"variants.{row.index}.values"] = f"«{taken[signature]}» ya usa estos atributos."
            continue
        taken[signature] = f"La fila {row.index + 1}"
        if attribute_ids is None:
            attribute_ids = _attributes(values)
        elif _attributes(values) != attribute_ids:
            errors[f"variants.{row.index}.values"] = (
                "Todas las variantes deben usar los mismos atributos."
            )
    if errors:
        raise ValidationError(errors)
    try:
        assert_same_attributes(untouched_active, attribute_ids)
    except ValidationError as exc:
        raise ValidationError({"variants": exc.messages}) from None
    assert_has_room(len(existing), sum(row.variant is None for row in rows))


def assert_can_be_template(data: dict, product: Product | None = None) -> None:
    """``data`` es lo que se guarda. Una variante no es plantilla de otras, y una plantilla con
    variantes activas no deja de serlo."""
    has_variants = data.get("has_variants", product.has_variants if product else False)
    parent = data.get("parent_template", product.parent_template if product else None)
    if has_variants and parent:
        raise ValidationError({"has_variants": "Una variante no puede tener variantes."})
    if product and has_variants and not product.has_variants:
        # Marcarlo sin más dejaría su stock y sus ventas en un producto que ya no se elige.
        raise ValidationError(
            {"has_variants": "Para agregar variantes a un producto existente, conviértalo."}
        )
    if product and product.has_variants and not has_variants:
        if product.variants.filter(is_active=True).exists():
            raise ValidationError(
                {"has_variants": "Archive primero las variantes activas de este producto."}
            )
