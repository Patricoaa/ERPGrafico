"""Castigo del saldo de una orden de venta: el asiento que deja."""

from decimal import Decimal

import pytest

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from contacts.models import Contact
from core.tests.posting_spy import posted_by_service  # noqa: F401
from sales.models import SaleOrder
from sales.services import SalesService
from treasury.models import TreasuryMovement

pytestmark = pytest.mark.django_db


def test_write_off_posts_a_balanced_entry(posted_by_service):  # noqa: F811
    settings = AccountingSettings.get_solo()
    receivable = Account.objects.create(name="Clientes", code="1.1.02.902", account_type=AccountType.ASSET)
    expense = Account.objects.create(name="Incobrables", code="5.2.902", account_type=AccountType.EXPENSE)
    settings.default_receivable_account = receivable
    settings.default_uncollectible_expense_account = expense
    settings.save()
    contact = Contact.objects.create(name="Deudora", tax_id="11111111-1")
    order = SaleOrder.objects.create(customer=contact, status=SaleOrder.Status.CONFIRMED, total=Decimal("700"))

    entry, balance = SalesService.write_off(order)

    assert balance == Decimal("700")
    assert posted_by_service == [entry.pk]
    assert entry.status == JournalEntry.Status.POSTED
    assert {(i.account_id, i.debit, i.credit) for i in entry.items.all()} == {
        (expense.id, Decimal("700"), 0),
        (receivable.id, 0, Decimal("700")),
    }
    assert TreasuryMovement.objects.get(journal_entry=entry).sale_order_id == order.id
