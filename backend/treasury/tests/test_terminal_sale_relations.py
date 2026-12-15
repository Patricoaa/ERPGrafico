"""Relaciones documentales de la venta de terminal de cobro (`treasury.terminalsale`)."""

from datetime import date, datetime
from datetime import timezone as dt_tz
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from core.documents import DocumentRelationService, DocumentTypeRegistry
from tax.models import FiscalMatch
from treasury.models import TerminalSale, TerminalSyncRun
from treasury.relations import terminal_sale_relations
from treasury.tests.helpers import make_terminal_provider


def make_sale():
    return TerminalSale.objects.create(
        provider=make_terminal_provider(),
        natural_key="cash:S1",
        serial_number="SN1",
        sale_id="S1",
        sequence_number="1",
        transaction_at=datetime(2026, 11, 10, 15, 0, tzinfo=dt_tz.utc),
        status=TerminalSale.Status.COMPLETED,
        payment_type=TerminalSale.PaymentType.CASH,
        document_type=39,
        total_amount=Decimal("10000"),
    )


@pytest.fixture
def admin_client(db):
    client = APIClient()
    client.force_authenticate(
        user=get_user_model().objects.create_superuser(username="tsrel", password="x")
    )
    return client


def test_terminal_sale_is_a_registered_document_type_with_provider():
    doc_type = DocumentTypeRegistry.get("treasury.terminalsale")
    assert doc_type.date_field == "transaction_at"
    assert doc_type.amount_field == "total_amount"
    assert DocumentRelationService.has_provider("treasury.terminalsale")


def make_run(sale):
    return TerminalSyncRun.objects.create(
        provider=sale.provider,
        trigger=TerminalSyncRun.Trigger.MANUAL,
        status=TerminalSyncRun.Status.SUCCESS,
        start_date=date(2026, 11, 1),
        end_date=date(2026, 11, 10),
        started_at=datetime(2026, 11, 11, 3, 0, tzinfo=dt_tz.utc),
    )


@pytest.mark.django_db
def test_display_id_uses_tuu_sale_id_and_falls_back_to_sequence_number():
    sale = make_sale()
    assert sale.display_id == "TCV-S1"
    sale.sale_id = ""
    assert sale.display_id == "TCV-1"
    assert make_run(sale).display_id.startswith("SYNC-")


@pytest.mark.django_db
def test_sale_without_links_yields_nothing():
    assert list(terminal_sale_relations(make_sale())) == []


@pytest.mark.django_db
def test_relations_endpoint_links_fiscal_match_and_import_runs(admin_client):
    sale = make_sale()
    sale.fiscal_match = FiscalMatch.objects.create(direction=FiscalMatch.Direction.SALE)
    sale.first_seen_run = make_run(sale)
    sale.last_seen_run = make_run(sale)
    sale.save()

    response = admin_client.get(f"/api/core/documents/treasury.terminalsale/{sale.id}/relations/")

    assert response.status_code == 200
    body = response.json()
    links = {(r["target"]["label"], r["target"]["id"]) for r in body["relations"]}
    assert links == {
        ("tax.fiscalmatch", sale.fiscal_match_id),
        ("treasury.terminalsyncrun", sale.first_seen_run_id),
        ("treasury.terminalsyncrun", sale.last_seen_run_id),
    }
    assert body["unresolved"] == []
    document = body["document"]
    assert document["label"] == "treasury.terminalsale"
    assert document["id"] == sale.id
    assert document["domain"] == "treasury"
    assert document["status"] == "COMPLETED"
    assert document["amount"] == "10000"
    assert document["date"].startswith("2026-11-10")
    assert document["open"] == {"label": "treasury.terminalsale", "id": sale.id}
