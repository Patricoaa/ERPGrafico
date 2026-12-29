"""#1002: la devolución de venta deshace el asiento del despacho, con las cuentas de cada producto."""

from collections import defaultdict
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from accounting.models import Account, AccountingSettings, AccountType, JournalItem
from contacts.models import Contact
from inventory.models import Location, Product, ProductCategory, UoM, UoMCategory, Warehouse
from inventory.services import StockService
from sales.models import SaleLine, SaleOrder, SaleReturn
from sales.return_services import ReturnService, SalesReturnService
from sales.services import SalesService


def _account(code, name, kind):
    return Account.objects.create(code=code, name=name, account_type=kind)


@pytest.fixture
def env(db):
    settings = AccountingSettings.get_solo()
    settings.storable_inventory_account = _account("1.9.01", "Almacenables", AccountType.ASSET)
    settings.manufacturable_inventory_account = _account("1.9.02", "Fabricables", AccountType.ASSET)
    settings.merchandise_cogs_account = _account("5.9.01", "Costo mercadería", AccountType.EXPENSE)
    settings.manufactured_cogs_account = _account("5.9.02", "Costo fabricados", AccountType.EXPENSE)
    # Configurada en el plan de cuentas por defecto: es de compras y aquí no debe moverse.
    settings.stock_input_account = _account("2.9.01", "Puente compras", AccountType.LIABILITY)
    settings.save()

    uom = UoM.objects.create(
        name="Unidad 1002", ratio=1, category=UoMCategory.objects.create(name="Unidades 1002")
    )
    general = ProductCategory.objects.create(name="General 1002")
    own = ProductCategory.objects.create(
        name="Con cuentas propias",
        asset_account=_account("1.9.03", "Inventario propio", AccountType.ASSET),
        expense_account=_account("5.9.03", "Costo propio", AccountType.EXPENSE),
    )
    warehouse = Warehouse.objects.create(name="Bodega 1002", code="B1002")
    vendor, _ = Location.objects.get_or_create(
        location_type="VENDOR", defaults={"name": "Proveedores"}
    )
    internal, _ = Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interno"}
    )
    Location.objects.get_or_create(location_type="CUSTOMER", defaults={"name": "Clientes"})

    order = SaleOrder.objects.create(
        customer=Contact.objects.create(name="Cliente 1002", tax_id="76111222-3"),
        status=SaleOrder.Status.CONFIRMED,
    )
    specs = [
        ("P-ALM", Product.Type.STORABLE, general, "500"),
        ("P-FAB", Product.Type.MANUFACTURABLE, general, "800"),
        ("P-PROPIO", Product.Type.STORABLE, own, "300"),
    ]
    products = []
    for code, kind, category, cost in specs:
        product = Product.objects.create(
            name=code,
            internal_code=code,
            product_type=kind,
            uom=uom,
            category=category,
            track_inventory=True,
            cost_price=Decimal(cost),
        )
        StockService.create_move(
            product=product,
            quantity=Decimal("10"),
            source_location=vendor,
            destination_location=internal,
            unit_cost=Decimal(cost),
            description="Stock inicial",
        )
        SaleLine.objects.create(
            order=order, product=product, quantity=4, unit_price=1000, tax_rate=19, uom=uom
        )
        products.append(product)
    return {"order": order, "products": products, "warehouse": warehouse, "settings": settings}


def _balance(*entries):
    totals = defaultdict(Decimal)
    for item in JournalItem.objects.filter(entry__in=entries).select_related("account"):
        totals[item.account.name] += item.debit - item.credit
    return {name: amount for name, amount in totals.items() if amount}


def _return(env, quantity):
    return SalesReturnService.register_merchandise_return(
        env["order"],
        [
            {"product_id": p.id, "quantity": quantity, "unit_price_gross": 1190}
            for p in env["products"]
        ],
        env["warehouse"],
    )


def test_full_return_cancels_the_delivery_entry(env):
    delivery = SalesService.dispatch_order(env["order"], env["warehouse"])
    assert _balance(delivery.journal_entry)  # el despacho sí movió cuentas

    returned = _return(env, 4)

    assert _balance(delivery.journal_entry, returned.journal_entry) == {}


def test_partial_return_uses_the_accounts_of_each_product(env):
    SalesService.dispatch_order(env["order"], env["warehouse"])

    returned = _return(env, 1)

    assert _balance(returned.journal_entry) == {
        "Almacenables": Decimal("500"),
        "Costo mercadería": Decimal("-500"),
        "Fabricables": Decimal("800"),
        "Costo fabricados": Decimal("-800"),
        "Inventario propio": Decimal("300"),
        "Costo propio": Decimal("-300"),
    }


def test_annulled_return_leaves_no_balance(env):
    SalesService.dispatch_order(env["order"], env["warehouse"])
    returned = _return(env, 2)
    entry = returned.journal_entry

    ReturnService.annul_return(returned.id)

    assert _balance(entry, *entry.__class__.objects.filter(reversal_of=entry)) == {}


def test_return_without_inventory_account_is_rejected(env):
    SalesService.dispatch_order(env["order"], env["warehouse"])
    AccountingSettings.objects.update(manufacturable_inventory_account=None)
    env["settings"].refresh_from_db()
    env["settings"].save()

    with pytest.raises(ValidationError, match="cuenta de inventario"):
        _return(env, 1)

    assert not SaleReturn.objects.exists()
