"""Qué se puede vender (#851): única regla para el carrito del POS y para crear la venta."""


def unsellable_reason(product) -> str | None:
    """Por qué ``product`` no se puede vender ahora, o ``None``. No consulta la base."""
    if product.has_variants:
        return f"«{product.name}» es una plantilla: elija una de sus variantes."
    if not product.is_active:
        return f"«{product.name}» está archivado y no se puede vender."
    if not product.can_be_sold:
        return f"«{product.name}» no está disponible para venta."
    return None


def counts_for_template(template, variant) -> bool:
    """Si ``variant`` cuenta en los agregados de su plantilla (precio «desde», stock).

    De una plantilla en venta solo cuentan las variantes que se pueden elegir. Mismo criterio que
    ``variants_count`` (``selectors._variants_count``).
    """
    return variant.is_active and (variant.can_be_sold or not template.can_be_sold)
