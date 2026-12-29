"""El asistente «Movilizar utilidades» envía una lista por socio; el endpoint la contabiliza."""

import uuid
from decimal import Decimal

import pytest

from contacts.partner_models import PartnerTransaction
from contacts.tests.test_partner_capital_entries import _partner, accounts  # noqa: F401
from contacts.tests.test_partner_endpoints_hardening import client  # noqa: F401

pytestmark = pytest.mark.django_db


def _post(client, mobilizations):  # noqa: F811
    return client.post(
        "/api/contacts/mass_mobilize_retained_earnings/",
        {"date": "2026-06-01", "description": "Reparto", "mobilizations": mobilizations},
        format="json",
        headers={"Idempotency-Key": str(uuid.uuid4())},
    )


def test_mobilizing_several_partners(client, accounts):  # noqa: F811
    ana = _partner("Ana", "11111111-1", RETAINED="1000")
    eva = _partner("Eva", "22222222-2", RETAINED="1000")

    response = _post(
        client,
        [
            {"partner_id": ana.pk, "dividend_amount": 300, "reinvest_amount": 200},
            {"partner_id": eva.pk, "dividend_amount": 0, "reinvest_amount": 100},
        ],
    )

    assert response.status_code == 200, response.content
    ana.refresh_from_db()
    eva.refresh_from_db()
    assert (ana.partner_earnings_balance, eva.partner_earnings_balance) == (500, 900)
    entries = PartnerTransaction.objects.filter(journal_entry__isnull=False)
    assert {t.journal_entry.status for t in entries} == {"POSTED"}


def test_one_partner_over_the_limit_mobilizes_nothing(client, accounts):  # noqa: F811
    ana = _partner("Ana", "11111111-1", RETAINED="1000")
    eva = _partner("Eva", "22222222-2", RETAINED="10")

    response = _post(
        client,
        [
            {"partner_id": ana.pk, "dividend_amount": 300, "reinvest_amount": 0},
            {"partner_id": eva.pk, "dividend_amount": 300, "reinvest_amount": 0},
        ],
    )

    assert response.status_code == 400
    ana.refresh_from_db()
    assert ana.partner_earnings_balance == Decimal("1000")
