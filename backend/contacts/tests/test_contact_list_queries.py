"""#583: the contact list computed each row's credit used and partner balances query by query."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from billing.models import Invoice
from contacts.models import Contact
from contacts.partner_models import PartnerTransaction
from sales.models import SaleOrder
from treasury.models import TreasuryMovement

pytestmark = pytest.mark.ci_gate

PARTNER_FIGURES = (
    "partner_balance", "partner_total_contributions", "partner_pending_capital", "partner_excess_capital",
    "partner_provisional_withdrawals_balance", "partner_earnings_balance",
    "partner_dividends_payable_balance", "partner_net_equity",
)


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(user=get_user_model().objects.create_superuser(username="viewer", password="x"))
    return client


def _make_contact(index: int) -> Contact:
    """A partner that is also a credit customer: two orders, one invoiced and partly paid."""
    contact = Contact.objects.create(
        name=f"Cliente {index}", tax_id=f"1111111{index}-{index}", credit_limit=Decimal("10000"), is_partner=True
    )
    for number in range(2):
        order = SaleOrder.objects.create(customer=contact, status=SaleOrder.Status.CONFIRMED, total=Decimal("500"))
        Invoice.objects.create(
            dte_type=Invoice.DTEType.FACTURA, number=f"F-{index}-{number}", status=Invoice.Status.POSTED,
            sale_order=order, contact=contact, total=Decimal("600"),
        )
        TreasuryMovement.objects.create(
            movement_type="INBOUND", amount=Decimal("150"), sale_order=order, contact=contact
        )
    T = PartnerTransaction.Type
    for kind, amount in (
        (T.EQUITY_SUBSCRIPTION, 900), (T.CAPITAL_CONTRIBUTION_CASH, 400), (T.PROVISIONAL_WITHDRAWAL, 50),
        (T.DIVIDEND, 80), (T.DIVIDEND_PAYMENT, 30), (T.RETAINED, 200),
    ):
        PartnerTransaction.objects.create(partner=contact, transaction_type=kind, amount=Decimal(amount), date=date(2026, 1, 15))
    return contact


def _list(api) -> tuple[int, list]:
    with CaptureQueriesContext(connection) as captured:
        response = api.get("/api/contacts/", {"page_size": 50})
    assert response.status_code == 200
    return len(captured), response.data["results"]


def test_contact_list_query_count_does_not_grow_with_rows(api):
    _make_contact(1)
    _list(api)  # first-request-only queries
    one, rows = _list(api)
    assert len(rows) == 1

    for index in range(2, 6):
        _make_contact(index)
    many, rows = _list(api)

    assert len(rows) == 5
    assert many <= one


def test_contact_list_figures_match_the_contact_model(api):
    contact = _make_contact(1)
    plain = Contact.objects.create(name="Sin historia", tax_id="22222222-2")

    rows = {row["id"]: row for row in _list(api)[1]}

    for expected in (contact, plain):
        row = rows[expected.pk]
        for figure in ("credit_balance_used", "credit_available", *PARTNER_FIGURES):
            assert Decimal(row[figure]) == getattr(expected, figure), figure
    # 2 x (600 invoiced - 150 paid)
    assert Decimal(rows[contact.pk]["credit_balance_used"]) == Decimal("900")
