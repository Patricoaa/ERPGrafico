"""Caracterización: qué cuenta usa cada clase de producto en cada asiento (ADR-0214, #611).

Fija la contabilidad antes de decidir por atributo en vez de por tipo y antes de migrar
CONSUMABLE/SUBSCRIPTION. Cada caso dice qué cuenta se espera. Los marcados `xfail(strict)`
son errores conocidos: su expectativa es la correcta y el test se voltea cuando se corrigen.

Clases de producto:
  - stocked: STORABLE con control de stock.
  - consumable: CONSUMABLE.
  - goods_untracked: STORABLE sin control de stock (el consumible tras la migración).
  - mfg_stocked / mfg_on_demand: MANUFACTURABLE con y sin stock.
  - service: SERVICE.
  - subscription: SUBSCRIPTION.
"""

from datetime import date
from decimal import Decimal

import pytest
from django.core.cache import cache

from accounting.models import Account, AccountingSettings, AccountType
from accounting.services import AccountingMapper
from billing.models import Invoice, InvoiceLine
from billing.note_accounts import note_line_account
from contacts.models import Contact
from inventory.models import Product, ProductCategory, Warehouse
from purchasing.models import PurchaseLine, PurchaseOrder, PurchaseReceipt, PurchaseReceiptLine

SETTING_ACCOUNTS = {
    "default_revenue_account": AccountType.INCOME,
    "default_service_revenue_account": AccountType.INCOME,
    "default_subscription_revenue_account": AccountType.INCOME,
    "default_expense_account": AccountType.EXPENSE,
    "default_consumable_account": AccountType.EXPENSE,
    "merchandise_cogs_account": AccountType.EXPENSE,
    "manufactured_cogs_account": AccountType.EXPENSE,
    "default_service_expense_account": AccountType.EXPENSE,
    "default_subscription_expense_account": AccountType.EXPENSE,
    "storable_inventory_account": AccountType.ASSET,
    "manufacturable_inventory_account": AccountType.ASSET,
    "stock_input_account": AccountType.LIABILITY,
    "default_payable_account": AccountType.LIABILITY,
    "default_tax_receivable_account": AccountType.ASSET,
}

KINDS = {
    "stocked": (Product.Type.STORABLE, True),
    "consumable": (Product.Type.CONSUMABLE, False),
    "goods_untracked": (Product.Type.STORABLE, False),
    "mfg_stocked": (Product.Type.MANUFACTURABLE, True),
    "mfg_on_demand": (Product.Type.MANUFACTURABLE, False),
    "service": (Product.Type.SERVICE, False),
    "subscription": (Product.Type.SUBSCRIPTION, False),
}


@pytest.fixture
def accounts(db):
    """Una cuenta distinta por cada cuenta por defecto, para saber cuál se eligió."""
    settings = AccountingSettings.get_solo()
    by_field = {}
    for i, (field, account_type) in enumerate(SETTING_ACCOUNTS.items()):
        account = Account.objects.create(
            code=f"9.9.{i:02d}", name=f"Prueba {field}", account_type=account_type
        )
        setattr(settings, field, account)
        by_field[field] = account
    settings.save()
    cache.clear()
    return by_field


@pytest.fixture
def products(accounts):
    """Un producto por clase, en una categoría sin cuentas propias (manda la configuración)."""
    category = ProductCategory.objects.create(name="Caracterización", prefix="CAR")
    made = {}
    for kind, (product_type, tracked) in KINDS.items():
        product = Product.objects.create(
            name=f"Producto {kind}",
            category=category,
            product_type=product_type,
            recurrence_period=Product.RecurrencePeriod.MONTHLY
            if product_type == Product.Type.SUBSCRIPTION
            else None,
        )
        # save() fuerza track_inventory según el tipo; aquí se fija la clase pedida.
        Product.objects.filter(pk=product.pk).update(track_inventory=tracked)
        product.refresh_from_db()
        made[kind] = product
    return made


def _pick(kind, expected, xfail_reason=None):
    marks = [pytest.mark.xfail(strict=True, reason=xfail_reason)] if xfail_reason else []
    return pytest.param(kind, expected, marks=marks, id=kind)


# ─── Notas de crédito / débito ──────────────────────────────────────────────

NOTE_SALE = [
    _pick("stocked", "default_revenue_account"),
    _pick("consumable", "default_revenue_account", "NC de venta de consumible carga gasto"),
    _pick("goods_untracked", "default_revenue_account", "NC de venta sin stock carga gasto"),
    _pick("mfg_stocked", "default_revenue_account"),
    _pick(
        "mfg_on_demand", "default_revenue_account", "NC de venta de fabricable a pedido carga gasto"
    ),
    _pick("service", "default_service_revenue_account"),
    _pick(
        "subscription",
        "default_subscription_revenue_account",
        "NC de suscripción carga gasto genérico",
    ),
]

NOTE_PURCHASE = [
    _pick("stocked", "stock_input_account"),
    _pick("consumable", "default_consumable_account"),
    _pick(
        "goods_untracked",
        "default_consumable_account",
        "NC de compra sin stock no usa la cuenta del bien",
    ),
    _pick("service", "default_service_expense_account", "NC de compra de servicio carga ingreso"),
    _pick(
        "subscription",
        "default_subscription_expense_account",
        "NC de compra de suscripción ignora su cuenta",
    ),
]


@pytest.mark.parametrize("kind,expected", NOTE_SALE)
def test_sale_note_line_account(products, accounts, kind, expected):
    settings = AccountingSettings.get_solo()
    assert note_line_account(products[kind], is_sale=True, settings=settings) == accounts[expected]


@pytest.mark.parametrize("kind,expected", NOTE_PURCHASE)
def test_purchase_note_line_account(products, accounts, kind, expected):
    settings = AccountingSettings.get_solo()
    assert note_line_account(products[kind], is_sale=False, settings=settings) == accounts[expected]


# ─── Recepción de compra y boleta de compra ─────────────────────────────────


@pytest.fixture
def purchase(products):
    """Una OC con una línea por clase comprable, recibida completa."""
    supplier = Contact.objects.create(name="Proveedor caracterización", tax_id="44444444-4")
    warehouse = Warehouse.objects.create(name="Bodega caracterización", code="WH-CAR")
    order = PurchaseOrder.objects.create(
        number="PO-CAR", supplier=supplier, warehouse=warehouse, total=0, total_net=0, total_tax=0
    )
    receipt = PurchaseReceipt.objects.create(
        purchase_order=order,
        warehouse=warehouse,
        receipt_date=date(2026, 12, 1),
        total=0,
        total_net=0,
        total_tax=0,
    )
    for kind in ("stocked", "consumable", "goods_untracked", "service", "subscription"):
        line = PurchaseLine.objects.create(
            order=order,
            product=products[kind],
            quantity=Decimal("1"),
            unit_cost=Decimal("1000"),
            tax_rate=Decimal("19"),
        )
        PurchaseReceiptLine.objects.create(
            receipt=receipt,
            purchase_line=line,
            product=products[kind],
            quantity_received=Decimal("1"),
            unit_cost=Decimal("1000"),
        )
    return order, receipt


def _account_of_label(items, code):
    """La cuenta del apunte cuya glosa nombra el código del producto."""
    found = [i["account"] for i in items if code and code in str(i["label"])]
    assert len(found) == 1, items
    return found[0]


RECEIPT = [
    _pick("stocked", "storable_inventory_account"),
    _pick("consumable", "default_consumable_account"),
    _pick("goods_untracked", "default_consumable_account", "recepción sin stock carga inventario"),
    _pick("service", "default_service_expense_account"),
    _pick("subscription", "default_subscription_expense_account"),
]


@pytest.mark.parametrize("kind,expected", RECEIPT)
def test_receipt_debit_account(products, accounts, purchase, kind, expected):
    _, receipt = purchase
    product = products[kind]
    Product.objects.filter(pk=product.pk).update(code=f"CAR-{kind}")
    _, _, items = AccountingMapper.get_entries_for_receipt(receipt, AccountingSettings.get_solo())
    assert _account_of_label(items, f"CAR-{kind}") == accounts[expected]


BOLETA_TAX = [
    _pick("stocked", "storable_inventory_account"),
    _pick("consumable", "default_consumable_account"),
    _pick(
        "goods_untracked",
        "default_consumable_account",
        "IVA de boleta sin stock se capitaliza a inventario",
    ),
    _pick("service", "default_service_expense_account"),
    _pick("subscription", "default_subscription_expense_account"),
]


@pytest.mark.parametrize("kind,expected", BOLETA_TAX)
def test_purchase_boleta_tax_account(products, accounts, purchase, kind, expected):
    """El IVA de una boleta de compra sigue al costo: una sola línea, la de la clase pedida."""
    order, _ = purchase
    line = order.lines.get(product=products[kind])
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.BOLETA,
        purchase_order=order,
        total_net=line.subtotal,
        total_tax=Decimal("190"),
        total=line.subtotal + Decimal("190"),
    )
    InvoiceLine.objects.create(
        invoice=invoice,
        purchase_line=line,
        product=line.product,
        quantity=line.quantity,
        unit_price=line.unit_cost,
        tax_rate=line.tax_rate,
        subtotal=line.subtotal,
    )
    _, _, items = AccountingMapper.get_entries_for_purchase_bill(
        invoice, AccountingSettings.get_solo()
    )
    skip = (accounts["default_payable_account"], accounts["stock_input_account"])
    tax_items = [i for i in items if i["account"] not in skip]
    assert [i["account"] for i in tax_items] == [accounts[expected]]
    assert tax_items[0]["debit"] == Decimal("190")
