"""La cuenta de las ubicaciones virtuales se toma de AccountingSettings al confirmar el documento."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model

from accounting.models import Account, AccountingSettings, AccountType
from inventory.models import (
    InventoryCount,
    InventoryCountLine,
    Location,
    Product,
    ProductCategory,
    Warehouse,
)
from inventory.services import InventoryCountService

pytestmark = pytest.mark.django_db


@pytest.mark.parametrize(
    ("counted", "location_name", "settings_field", "account_type"),
    [
        ("8", "Ajuste por Merma/Pérdida", "adjustment_expense_account", AccountType.EXPENSE),
        ("12", "Ajuste por Sobrante/Ganancia", "adjustment_income_account", AccountType.INCOME),
    ],
)
def test_apply_count_with_location_without_account(counted, location_name, settings_field, account_type):
    asset = Account.objects.create(name="Mercaderías", code="1.9.01", account_type=AccountType.ASSET)
    adjustment = Account.objects.create(name="Ajuste", code="9.9.01", account_type=account_type)
    settings = AccountingSettings.get_solo() or AccountingSettings.objects.create()
    settings.storable_inventory_account = asset
    setattr(settings, settings_field, adjustment)
    settings.save()
    # Base recién purgada: la ubicación virtual no existe y se crea sin cuenta.
    Location.objects.filter(location_type="VIRTUAL", name=location_name).delete()

    warehouse = Warehouse.objects.create(name="Principal", code="WH-ADJ")
    Location.objects.get_or_create(location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interna"})
    category = ProductCategory.objects.create(name="Insumos")
    product = Product.objects.create(name="Papel", category=category, product_type=Product.Type.STORABLE)
    count = InventoryCount.objects.create(warehouse=warehouse, status=InventoryCount.Status.IN_PROGRESS)
    InventoryCountLine.objects.create(
        count=count,
        product=product,
        theoretical_qty=Decimal("10"),
        counted_qty=Decimal(counted),
        unit_cost=Decimal("100"),
    )
    user = get_user_model().objects.create_user(username="counter", password="x")

    document = InventoryCountService.apply_count(count_id=count.id, user=user)

    move = document.details.get().stock_move
    assert move.journal_entry.items.filter(account=adjustment).count() == 1
    assert Location.objects.get(location_type="VIRTUAL", name=location_name).account == adjustment
