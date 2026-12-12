"""#583: the journal entry list resolved each entry's source document and its counterparty one by one."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounting.models import Account, AccountType, JournalEntry, JournalItem
from billing.models import Invoice
from contacts.models import Contact
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder
from treasury.models import TreasuryMovement

pytestmark = pytest.mark.ci_gate


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser(username="viewer", password="x"))
    return client


def _entry(source, partner, accounts) -> JournalEntry:
    entry = JournalEntry.objects.create(
        description="Asiento", source_content_type=ContentType.objects.get_for_model(source),
        source_object_id=source.pk,
    )
    debit, credit = accounts
    JournalItem.objects.create(entry=entry, account=debit, partner=partner, debit=Decimal("100"))
    JournalItem.objects.create(entry=entry, account=credit, partner=partner, credit=Decimal("100"))
    return entry


def _make_entries(index: int, accounts) -> None:
    """One entry per kind of source document, each with its own counterparty."""
    partner = Contact.objects.create(name=f"Contraparte {index}", tax_id=f"3333333{index}-{index}")
    order = SaleOrder.objects.create(customer=partner, status=SaleOrder.Status.CONFIRMED)
    purchase = PurchaseOrder.objects.create(supplier=partner)
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA, number=f"F-{index}", sale_order=order, contact=partner
    )
    movement = TreasuryMovement.objects.create(
        movement_type="INBOUND", amount=Decimal("100"), sale_order=order, contact=partner
    )
    for source in (order, purchase, invoice, movement):
        _entry(source, partner, accounts)


def _list(api) -> tuple[int, list]:
    with CaptureQueriesContext(connection) as captured:
        response = api.get("/api/accounting/entries/", {"page_size": 50})
    assert response.status_code == 200
    return len(captured), response.data["results"]


def test_journal_entry_list_query_count_does_not_grow_with_rows(api):
    accounts = (
        Account.objects.create(name="Debe", code="1.1.01.700", account_type=AccountType.ASSET),
        Account.objects.create(name="Haber", code="1.1.01.701", account_type=AccountType.ASSET),
    )
    _make_entries(1, accounts)
    _list(api)  # first-request-only queries
    one, rows = _list(api)
    assert len(rows) == 4

    for index in range(2, 5):
        _make_entries(index, accounts)
    many, rows = _list(api)

    assert len(rows) == 16
    assert many <= one
    assert {row["source_document"]["label"] for row in rows} == {
        "sales.saleorder", "purchasing.purchaseorder", "billing.invoice", "treasury.treasurymovement",
    }
    assert all(row["source_document"]["exists"] and row["source_document"]["display_id"] for row in rows)


def test_journal_entry_list_marks_a_deleted_source(api):
    accounts = (
        Account.objects.create(name="Debe", code="1.1.01.700", account_type=AccountType.ASSET),
        Account.objects.create(name="Haber", code="1.1.01.701", account_type=AccountType.ASSET),
    )
    partner = Contact.objects.create(name="Contraparte", tax_id="44444444-4")
    order = SaleOrder.objects.create(customer=partner)
    entry = _entry(order, partner, accounts)
    JournalEntry.objects.filter(pk=entry.pk).update(source_object_id=order.pk + 999)

    (row,) = _list(api)[1]

    assert row["source_document"]["exists"] is False
