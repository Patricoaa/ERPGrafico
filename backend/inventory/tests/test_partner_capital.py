"""Aporte de capital en especie de un socio: el asiento que deja."""

from decimal import Decimal

import pytest

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from contacts.models import Contact
from contacts.partner_models import PartnerTransaction
from core.tests.posting_spy import posted_by_service  # noqa: F401
from inventory.models import Location, Product, ProductCategory, Stock, Warehouse
from inventory.services import StockService

pytestmark = pytest.mark.django_db


def test_a_contribution_in_kind_posts_a_balanced_entry(posted_by_service):  # noqa: F811
    inventory = Account.objects.create(name="Existencias", code="1.1.03.903", account_type=AccountType.ASSET)
    capital = Account.objects.create(name="Aportes", code="3.1.903", account_type=AccountType.EQUITY)
    settings = AccountingSettings.get_solo()
    settings.partner_capital_contribution_account = capital
    settings.save()
    category = ProductCategory.objects.create(name="Insumos", asset_account=inventory)
    product = Product.objects.create(name="Papel", category=category, cost_price=Decimal("250"))
    warehouse = Warehouse.objects.create(name="Bodega", code="B903")
    Location.objects.create(location_type="INTERNAL", warehouse=warehouse, name="Interna")
    partner = Contact.objects.create(name="Socia", tax_id="22222222-2", is_partner=True)

    StockService.process_partner_capital(
        product=product,
        warehouse=warehouse,
        partner_contact=partner,
        quantity=Decimal("4"),
        is_contribution=True,
        description="Aporte en especie",
    )

    movement = PartnerTransaction.objects.get(partner=partner)
    entry = movement.journal_entry
    assert posted_by_service == [entry.pk]
    assert entry.status == JournalEntry.Status.POSTED
    items = list(entry.items.all())
    assert sorted((i.debit, i.credit) for i in items) == [(0, Decimal("1000")), (Decimal("1000"), 0)]
    assert next(i for i in items if i.debit).account_id == inventory.id
    # La contrapartida es la subcuenta del socio bajo la cuenta de aportes.
    credited = next(i for i in items if i.credit).account
    assert capital.id in (credited.id, credited.parent_id)
    assert Stock.objects.get(product=product, warehouse=warehouse).quantity == Decimal("4")
