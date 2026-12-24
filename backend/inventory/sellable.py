"""Qué se puede vender, comprar o usar como material (#851): única regla para todos los documentos."""


def template_reason(product) -> str | None:
    """Una plantilla no se vende, compra ni consume: lo hacen sus variantes (ADR-0240)."""
    if product.has_variants:
        return f"«{product.name}» es una plantilla: elija una de sus variantes."
    return None


def unsellable_reason(product) -> str | None:
    """Por qué ``product`` no se puede vender ahora, o ``None``. No consulta la base."""
    if reason := template_reason(product):
        return reason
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
