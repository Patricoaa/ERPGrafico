"""Prefijo visible y código del SII de cada tipo de documento.

Los asientos no se definen aquí: los genera `AccountingMapper` y, para las notas,
`NoteCheckoutService` (ADR-0271).
"""

from typing import NamedTuple

from core.prefix_registry import EntityPrefix


class DTEInfo(NamedTuple):
    display_prefix: str
    sii_code: int


#: Por ``Invoice.dte_type``.
DTE_TYPES: dict[str, DTEInfo] = {
    "FACTURA": DTEInfo(EntityPrefix.INVOICE_FACTURA, 33),
    "BOLETA": DTEInfo(EntityPrefix.INVOICE_BOLETA, 39),
    "FACTURA_EXENTA": DTEInfo(EntityPrefix.INVOICE_EXENTA, 34),
    "BOLETA_EXENTA": DTEInfo(EntityPrefix.INVOICE_BOLETA_EXENTA, 41),
    "COMPROBANTE_PAGO": DTEInfo(EntityPrefix.COMPROBANTE_PAGO, 48),
    "PURCHASE_INV": DTEInfo(EntityPrefix.INVOICE_COMPRA, 33),
    "NOTA_CREDITO": DTEInfo(EntityPrefix.NOTA_CREDITO, 61),
    "NOTA_DEBITO": DTEInfo(EntityPrefix.NOTA_DEBITO, 56),
}
