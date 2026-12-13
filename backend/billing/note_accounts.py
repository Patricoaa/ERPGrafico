"""Cuenta de la línea de producto de una nota de crédito o débito (ADR-0215).

Única fuente para `billing.strategies.dte._note_journal_entry` y
`billing.note_checkout_service`: antes cada uno tenía su copia.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

from inventory.product_traits import tracks_stock

if TYPE_CHECKING:
    from accounting.models import Account, AccountingSettings
    from inventory.models import Product


def note_line_account(
    product: Product, *, is_sale: bool, settings: AccountingSettings
) -> Account | None:
    """La cuenta que revierte (NC) o amplía (ND) la línea del producto.

    - Venta: el ingreso del producto, sea cual sea su tipo.
    - Compra con stock: el puente de recepción (el stock lo mueve la devolución).
    - Compra sin stock (servicio, suscripción, bien sin control): su gasto.

    `None` si no hay ninguna configurada: el llamador decide el error.
    """
    if is_sale:
        return product.get_income_account or settings.default_revenue_account
    if tracks_stock(product):
        return settings.stock_input_account or settings.default_expense_account
    return product.get_expense_account or settings.default_expense_account
