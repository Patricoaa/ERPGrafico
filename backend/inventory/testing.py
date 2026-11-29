"""Ayudas para tests: el precio de venta de un producto es su regla BASE (ADR-0163)."""
from __future__ import annotations

from decimal import Decimal

from .models import PricingRule, Product


def set_base_price(product: Product, gross: Decimal | int | None = None, *, mode: str = "FIXED") -> PricingRule:
    """Deja `product` con una BASE activa (reemplaza la anterior). Con `mode="OPEN"` ignora `gross`.

    Con `mode="SURCHARGE"`, `gross` es el recargo con IVA sobre la base de la plantilla.
    """
    PricingRule.objects.filter(product=product, layer=PricingRule.Layer.BASE, active=True).update(active=False)
    price = None if mode == PricingRule.BaseMode.OPEN else Decimal(str(gross))
    return PricingRule.objects.create(
        name=f"Precio base {product.name}",
        product=product,
        layer=PricingRule.Layer.BASE,
        base_mode=mode,
        uom=product.uom,
        operator="GE",
        min_quantity=Decimal("0"),
        rule_type="FIXED",
        fixed_price_gross=price,
        priority=0,
        active=True,
    )
