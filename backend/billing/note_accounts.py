"""Cuenta de la línea de producto de una nota de crédito o débito (ADR-0214).

Única fuente para `billing.strategies.dte._note_journal_entry` y
`billing.note_checkout_service`: antes cada uno tenía su copia.
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from accounting.models import Account, AccountingSettings
    from inventory.models import Product


def note_line_account(
    product: Product, *, is_sale: bool, settings: AccountingSettings
) -> Account | None:
    """La cuenta que revierte (NC) o amplía (ND) la línea del producto.

    `None` si no hay ninguna configurada: el llamador decide el error.
    """
    from inventory.models import Product

    if product.product_type == Product.Type.SERVICE:
        return product.get_income_account or settings.default_revenue_account
    if product.product_type == Product.Type.CONSUMABLE:
        return product.get_expense_account or settings.default_expense_account
    if product.track_inventory:
        if is_sale:
            return product.get_income_account or settings.default_revenue_account
        return settings.stock_input_account or settings.default_expense_account
    return settings.default_expense_account
