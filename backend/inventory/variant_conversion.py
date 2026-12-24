"""Convertir un producto que ya existe en uno con variantes (ADR-0241).

El producto pasa a ser la primera variante de una plantilla nueva. Conserva su registro: stock,
SKU, códigos, LdM, costo e historial no se mueven, y los documentos que lo usan siguen apuntando a
él. A la plantilla sube lo que se define una sola vez: datos compartidos, precio y favoritos.
"""

from django.core.exceptions import ValidationError
from django.db import transaction

from .models import PricingRule, Product, ProductFavorite
from .services import ProductService
from .variant_set import NAME_MAX_LENGTH
from .variant_sharing import VARIANT_INITIAL_FIELDS, VARIANT_SHARED_FIELDS

# El costo es de quien tiene el stock: la plantilla no lo copia, y las variantes nuevas tampoco.
_TEMPLATE_FIELDS = VARIANT_SHARED_FIELDS + tuple(
    f for f in VARIANT_INITIAL_FIELDS if f != "cost_price"
)
_RULE_FIELDS = tuple(
    f.attname
    for f in PricingRule._meta.concrete_fields
    if f.name not in {"id", "product", "category"}
)


@transaction.atomic
def convert_to_variants(product: Product, rows, *, template_name: str | None = None) -> dict:
    """Crea la plantilla de ``product`` y sus demás variantes. Es todo o nada.

    ``rows`` es la lista revisada de ``save_variants`` sin ids: la primera fila es ``product`` y las
    demás se crean. Devuelve los ids en ``template``, ``variant`` y ``created``.
    """
    # El bloqueo hace que una segunda conversión simultánea encuentre el producto ya convertido.
    product = Product.objects.select_for_update(of=("self",)).get(pk=product.pk)
    if product.parent_template_id:
        raise ValidationError("Este producto ya es una variante de otro.")
    if product.has_variants:
        raise ValidationError("Este producto ya usa variantes.")
    if not product.is_active:
        raise ValidationError("Restaure el producto antes de convertirlo.")
    if not isinstance(rows, list) or not rows or not all(isinstance(r, dict) for r in rows):
        raise ValidationError({"variants": "Indique los atributos de este producto."})
    if rows[0].get("values") is None:
        raise ValidationError({"variants.0.values": "Elija los atributos de este producto."})
    if any("id" in row for row in rows):
        raise ValidationError({"variants": "Las filas de una conversión no llevan id."})

    template = _create_template(product, _clean_name(template_name) or product.name)
    _move_pricing(product, template)
    ProductFavorite.objects.filter(product=product).update(product=template)

    product.parent_template = template
    product.save()
    result = ProductService.save_variants(template, [{**rows[0], "id": product.pk}, *rows[1:]])
    return {"template": template.pk, "variant": product.pk, "created": result["created"]}


def _clean_name(name) -> str:
    if name is not None and not isinstance(name, str):
        raise ValidationError({"template_name": "El nombre no es válido."})
    name = (name or "").strip()
    if len(name) > NAME_MAX_LENGTH:
        raise ValidationError({"template_name": f"Máximo {NAME_MAX_LENGTH} caracteres."})
    return name


def _create_template(product: Product, name: str) -> Product:
    template = Product(
        name=name, has_variants=True, **{f: getattr(product, f) for f in _TEMPLATE_FIELDS}
    )
    template.save()
    template.allowed_sale_uoms.set(product.allowed_sale_uoms.all())
    if product.image:
        # Ambos usan el mismo archivo. Sin `save()`: volvería a comprimirlo.
        Product.objects.filter(pk=template.pk).update(image=product.image.name)
    return template


def _move_pricing(product: Product, template: Product) -> None:
    """La base y las reglas de precio vigentes pasan a la plantilla; el producto las hereda.

    Se copian y se desactivan las originales, que nunca se borran: las ventas ya hechas citan la
    regla con que se cobraron.
    """
    for rule in PricingRule.objects.filter(product=product, active=True).order_by("pk"):
        PricingRule.objects.create(
            product=template, **{field: getattr(rule, field) for field in _RULE_FIELDS}
        )
        rule.active = False
        rule.save(update_fields=["active"])
