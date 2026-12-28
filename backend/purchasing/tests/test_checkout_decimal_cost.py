"""El costo unitario de una compra admite dos decimales; los importes siguen en pesos (ADR-0254)."""

import json
import uuid
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType
from contacts.models import Contact
from inventory.models import (
    Location,
    Product,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)
from purchasing.models import PurchaseLine, PurchaseOrder, PurchaseReceiptLine

pytestmark = [pytest.mark.django_db, pytest.mark.ci_gate]

URL = "/api/purchasing/orders/purchase_checkout/"


@pytest.fixture
def checkout():
    def account(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_payable_account = account("2.1.01.081", "Proveedores", AccountType.LIABILITY)
    settings.default_tax_receivable_account = account(
        "1.1.06.081", "IVA Crédito", AccountType.ASSET
    )
    settings.stock_input_account = account("2.1.09.081", "Por recibir", AccountType.LIABILITY)
    settings.save()

    uom_category, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(
        name="unidad", defaults={"ratio": 1, "category": uom_category}
    )
    category = ProductCategory.objects.create(
        name="Papeles",
        prefix="PAP",
        asset_account=account("1.1.09.081", "Inventario", AccountType.ASSET),
    )
    product = Product.objects.create(
        name="Papel",
        internal_code="PAP-1",
        product_type=Product.Type.STORABLE,
        uom=uom,
        category=category,
    )
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-DEC")
    Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interno"}
    )
    Location.objects.get_or_create(location_type="VENDOR", defaults={"name": "Proveedor"})
    supplier = Contact.objects.create(name="Papelera", tax_id="22222222-2")

    api = APIClient()
    api.force_authenticate(get_user_model().objects.create_superuser("compras", password="x"))

    def post(*lines, payment=None):
        order = {
            "supplier": supplier.id,
            "warehouse": warehouse.id,
            "lines": [
                {
                    "product": product.id,
                    "quantity": qty,
                    "unit_cost": cost,
                    "uom": uom.id,
                    "tax_rate": 19,
                }
                for qty, cost in lines
            ],
        }
        return api.post(
            URL,
            {
                "order_data": json.dumps(order),
                "dte_type": "FACTURA",
                "document_number": "123",
                **(payment or {"payment_method": "CREDIT", "amount": "0"}),
                "receipt_type": "IMMEDIATE",
                "receipt_data": json.dumps({}),
            },
            format="multipart",
            HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
        )

    return post


def test_checkout_accepts_a_decimal_unit_cost(checkout):
    # 3 × 100,5 = 301,5 → 302 y 1 × 100,5 → 101: cada línea se redondea al peso.
    response = checkout((3, 100.5), (1, 100.5))

    assert response.status_code == 201, response.content
    assert set(PurchaseLine.objects.values_list("unit_cost", "subtotal")) == {
        (Decimal("100.50"), Decimal("302")),
        (Decimal("100.50"), Decimal("101")),
    }
    order = PurchaseOrder.objects.get()
    assert (order.total_net, order.total_tax, order.total) == (403, 77, 480)
    invoice = order.invoices.get()
    assert (invoice.total_net, invoice.total) == (403, 480)
    assert set(PurchaseReceiptLine.objects.values_list("unit_cost", flat=True)) == {
        Decimal("100.50")
    }
    assert set(StockMove.objects.values_list("unit_cost", flat=True)) == {Decimal("100.50")}
    for entry in (invoice.journal_entry, order.receipts.get().journal_entry):
        items = entry.items.all()
        assert entry.status == "POSTED"
        assert sum(i.debit for i in items) == sum(i.credit for i in items) > 0


def test_checkout_rejects_an_invalid_line_with_a_readable_400(checkout):
    response = checkout((1, 100.123))

    assert response.status_code == 400
    assert "unit_cost" in response.json()["error"]
    assert not PurchaseOrder.objects.exists()
