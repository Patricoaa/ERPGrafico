"""Prefijo y código del SII por tipo de documento."""

import pytest

from billing.dte_types import DTE_TYPES
from billing.models import Invoice

EXPECTED = {
    "FACTURA": ("FACV-7", 33),
    "BOLETA": ("BOL-7", 39),
    "FACTURA_EXENTA": ("FAC-EX-7", 34),
    "BOLETA_EXENTA": ("BE-7", 41),
    "COMPROBANTE_PAGO": ("CPE-7", 48),
    "PURCHASE_INV": ("FACC-7", 33),
    "NOTA_CREDITO": ("NC-7", 61),
    "NOTA_DEBITO": ("ND-7", 56),
}


def test_every_document_type_is_registered():
    assert set(DTE_TYPES) == set(Invoice.DTEType.values) == set(EXPECTED)


@pytest.mark.parametrize("dte_type", EXPECTED)
def test_visible_id_and_sii_code(dte_type):
    invoice = Invoice(dte_type=dte_type, number="7")

    assert (invoice.display_id, invoice.sii_code) == EXPECTED[dte_type]


def test_an_invoice_of_a_purchase_order_has_the_purchase_prefix():
    invoice = Invoice(dte_type="FACTURA", number="7", purchase_order_id=1)

    assert invoice.display_id == "FACC-7"
