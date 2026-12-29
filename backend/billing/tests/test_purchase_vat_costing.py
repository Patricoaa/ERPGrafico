"""El IVA de una compra entra al costo del producto con boleta, y nunca con factura."""

from datetime import date
from decimal import Decimal

import pytest

from accounting.models import Account, AccountingSettings, AccountType
from billing.services import BillingService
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
from purchasing.models import PurchaseLine, PurchaseOrder
from purchasing.services import PurchasingService

TODAY = date(2026, 12, 1)


@pytest.fixture
def order(db):
    """Compra de 10 unidades a $100 netos + 19 % de IVA."""

    def account(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_payable_account = account("2.1.01.970", "Proveedores", AccountType.LIABILITY)
    settings.default_tax_receivable_account = account("1.1.06.970", "IVA", AccountType.ASSET)
    settings.storable_inventory_account = account("1.2.01.970", "Inventario", AccountType.ASSET)
    settings.stock_input_account = account("2.1.09.970", "Puente", AccountType.LIABILITY)
    settings.save()

    unit = UoM.objects.create(
        name="Unidad 970", ratio=1, category=UoMCategory.objects.create(name="Unidades 970")
    )
    warehouse = Warehouse.objects.create(name="Bodega 970", code="B-970")
    Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interno"}
    )
    Location.objects.get_or_create(location_type="VENDOR", defaults={"name": "Proveedores"})
    product = Product.objects.create(
        name="Resma",
        internal_code="RES-970",
        product_type=Product.Type.STORABLE,
        uom=unit,
        category=ProductCategory.objects.create(name="Insumos 970"),
        track_inventory=True,
    )
    order = PurchaseOrder.objects.create(
        supplier=Contact.objects.create(name="Papelera", tax_id="22222222-2"),
        warehouse=warehouse,
        date=TODAY,
        status=PurchaseOrder.Status.CONFIRMED,
    )
    PurchaseLine.objects.create(
        order=order, product=product, quantity=10, unit_cost=100, tax_rate=Decimal("19"), uom=unit
    )
    order.recalculate_totals()
    order.refresh_from_db()
    assert (order.total_net, order.total_tax) == (1000, 190)
    return order


def _receive(order):
    PurchasingService.receive_order(
        order=order, warehouse=order.warehouse, receipt_date=TODAY, delivery_reference="G-1"
    )


def _bill(order, dte_type, number="1", status="POSTED"):
    return BillingService.create_purchase_bill(
        order=order, supplier_invoice_number=number, dte_type=dte_type, date=TODAY, status=status
    )


def _costs(order):
    """(costo del producto, costo de su movimiento de stock)."""
    product = Product.objects.get(pk=order.lines.get().product_id)
    return product.cost_price, StockMove.objects.get(product=product).unit_cost


def test_boleta_after_receiving_adds_the_vat_to_the_cost(order):
    _receive(order)
    assert _costs(order) == (100, 100)
    _bill(order, "BOLETA")
    assert _costs(order) == (119, 119)


def test_receiving_after_the_boleta_includes_the_vat(order):
    _bill(order, "BOLETA")
    _receive(PurchaseOrder.objects.get(pk=order.pk))
    assert _costs(order) == (119, 119)


def test_factura_never_adds_the_vat_to_the_cost(order):
    """Ni en borrador ni al confirmarla: el IVA es crédito fiscal."""
    _receive(order)
    invoice = _bill(order, "FACTURA", number="", status="DRAFT")
    assert _costs(order) == (100, 100)
    BillingService.confirm_invoice(invoice, "2")
    assert _costs(order) == (100, 100)
