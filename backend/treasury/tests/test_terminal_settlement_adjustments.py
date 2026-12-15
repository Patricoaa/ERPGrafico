"""Mesa de ajustes de abonos de terminal y reapertura (ADR-0224, fase 3)."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient

from accounting.models import JournalEntry
from treasury.models import (
    TerminalSale,
    TerminalSalePayout,
    TerminalSettlement,
    TerminalSettlementAdjustment,
    TreasuryMovement,
)
from treasury.services import TreasuryService
from treasury.terminal_settlement_service import (
    cancel_settlement,
    confirm_settlement,
    dismiss_adjustment,
    rebuild_settlements,
    reopen_settlement,
    resolve_reversed_sale,
)
from treasury.tests.test_terminal_settlement_actions import (
    _auto_settlement,
    _rec,
    _sale,
    make_deposit_method,
    make_settlement_provider,
    make_settlement_user,
)

pytestmark = pytest.mark.django_db

Adj = TerminalSettlementAdjustment


@pytest.fixture
def user():
    return make_settlement_user()


@pytest.fixture
def bank_method():
    return make_deposit_method()


@pytest.fixture
def provider(bank_method):
    return make_settlement_provider(bank_method)


def _confirmed(provider, user):
    return confirm_settlement(_auto_settlement(provider), user)


def _late_payout(provider):
    """Una venta más con el ID 100, informada después de confirmar."""
    _sale(provider, "c", 1000, 50, [_rec("100", 1000)])
    rebuild_settlements(provider)
    return TerminalSalePayout.objects.get(sale__natural_key="c")


def _reverse(provider, key):
    TerminalSale.objects.filter(natural_key=key).update(status=TerminalSale.Status.REVERSED)
    rebuild_settlements(provider)


def _second_settlement(provider, user):
    _sale(provider, "d", 5000, 100, [_rec("200", 5000)])
    rebuild_settlements(provider)
    return confirm_settlement(TerminalSettlement.objects.get(external_id="200"), user)


# ── Pagos tardíos y reapertura ───────────────────────────────────────────────


def test_late_payout_opens_one_adjustment(provider, user):
    s = _confirmed(provider, user)
    payout = _late_payout(provider)
    rebuild_settlements(provider)
    adj = Adj.objects.get()
    assert (adj.kind, adj.status, adj.settlement, adj.payout) == (
        Adj.Kind.LATE_PAYOUT,
        Adj.Status.OPEN,
        s,
        payout,
    )
    assert adj.amount == 1000 and payout.is_late and payout.settlement is None


def test_reopen_recalculates_with_late_payout_and_resolves_it(provider, user):
    s = _confirmed(provider, user)
    old_entry, old_movement = s.journal_entry, s.movement
    _late_payout(provider)

    s = reopen_settlement(s, user, "Llegó una venta más")

    assert s.status == TerminalSettlement.Status.DRAFT
    assert (s.gross_amount, s.commission_amount, s.net_amount) == (5800, 250, 5550)
    assert s.journal_entry is None and s.movement is None
    assert JournalEntry.objects.filter(reversal_of=old_entry).exists()
    old_movement.refresh_from_db()
    assert old_movement.status == TreasuryMovement.MovementStatus.CANCELLED
    adj = Adj.objects.get()
    assert adj.status == Adj.Status.RESOLVED
    assert not TerminalSalePayout.objects.get(sale__natural_key="c").is_late

    s = confirm_settlement(s, user)
    assert s.movement.amount == 5550


def test_reopen_requires_reason_and_unreconciled_movement(provider, user):
    s = _confirmed(provider, user)
    with pytest.raises(ValidationError, match="motivo"):
        reopen_settlement(s, user, " ")
    TreasuryMovement.objects.filter(pk=s.movement_id).update(is_reconciled=True)
    with pytest.raises(ValidationError, match="conciliado"):
        reopen_settlement(s, user, "x")


def test_reopen_drops_reversed_sale_and_dismisses_its_adjustment(provider, user):
    s = _confirmed(provider, user)
    _reverse(provider, "a")
    assert Adj.objects.get().kind == Adj.Kind.REVERSED_SALE

    s = reopen_settlement(s, user, "Venta anulada antes del depósito")

    assert s.gross_amount == 3200
    assert Adj.objects.get().status == Adj.Status.DISMISSED


def test_reopened_settlement_left_empty_is_cancelled_not_deleted(provider, user):
    s = _confirmed(provider, user)
    TerminalSale.objects.update(status=TerminalSale.Status.REVERSED)
    rebuild_settlements(provider)
    reopen_settlement(s, user, "Todo anulado")
    s.refresh_from_db()
    assert s.status == TerminalSettlement.Status.CANCELLED


# ── Venta anulada tras abonar ────────────────────────────────────────────────


def test_reversed_sale_resolved_against_later_settlement(provider, bank_method, user):
    _confirmed(provider, user)
    _reverse(provider, "a")
    adj = Adj.objects.get(kind=Adj.Kind.REVERSED_SALE)
    later = _second_settlement(provider, user)

    adj = resolve_reversed_sale(adj, user, later)

    assert adj.status == Adj.Status.RESOLVED and adj.applied_settlement == later
    bank = bank_method.treasury_account.account_id
    lines = {(i.account_id, i.debit, i.credit) for i in adj.journal_entry.items.all()}
    assert lines == {
        (provider.receivable_account_id, Decimal("1600"), Decimal("0")),
        (bank, Decimal("0"), Decimal("1600")),
    }
    movement = adj.movement
    assert movement.movement_type == TreasuryMovement.Type.OUTBOUND
    assert (movement.amount, movement.transaction_number) == (1600, "200")
    with pytest.raises(ValidationError, match="venta anulada"):
        TreasuryService.assert_not_owned(movement)


def test_settlement_with_booked_adjustment_cannot_be_reopened_or_cancelled(provider, user):
    first = _confirmed(provider, user)
    _reverse(provider, "a")
    later = _second_settlement(provider, user)
    resolve_reversed_sale(Adj.objects.get(), user, later)
    for s in (first, later):
        with pytest.raises(ValidationError, match="ajustes"):
            reopen_settlement(s, user, "x")
        with pytest.raises(ValidationError, match="ajustes"):
            cancel_settlement(s, user, "x")


def test_late_payout_is_not_resolved_by_discount(provider, user):
    s = _confirmed(provider, user)
    _late_payout(provider)
    with pytest.raises(ValidationError, match="reabriendo"):
        resolve_reversed_sale(Adj.objects.get(), user, s)


def test_dismiss_requires_notes(provider, user):
    _confirmed(provider, user)
    _reverse(provider, "a")
    adj = Adj.objects.get()
    with pytest.raises(ValidationError, match="por qué"):
        dismiss_adjustment(adj, user, "")
    adj = dismiss_adjustment(adj, user, "TUU no lo descontó")
    assert adj.status == Adj.Status.DISMISSED
    rebuild_settlements(provider)
    assert Adj.objects.get().status == Adj.Status.DISMISSED


def test_cancel_confirmed_settlement_dismisses_open_adjustments(
    provider, user, django_capture_on_commit_callbacks
):
    s = _confirmed(provider, user)
    _late_payout(provider)
    with django_capture_on_commit_callbacks(execute=False):
        cancel_settlement(s, user, "error")
    assert Adj.objects.get().status == Adj.Status.DISMISSED


def test_confirmed_movement_carries_tuu_id_for_bank_matching(provider, user):
    assert _confirmed(provider, user).movement.transaction_number == "100"


# ── API y relaciones ─────────────────────────────────────────────────────────


def test_api_adjustments_reopen_resolve_and_dismiss(provider, user):
    client = APIClient()
    client.force_authenticate(user)
    first = _confirmed(provider, user)
    _reverse(provider, "a")
    later = _second_settlement(provider, user)

    res = client.get("/api/treasury/terminal-settlement-adjustments/", {"status": "OPEN"})
    rows = res.json()["results"]
    assert res.status_code == 200 and len(rows) == 1
    row = rows[0]
    assert row["kind"] == "REVERSED_SALE" and row["settlement_display_id"] == first.display_id
    assert row["display_id"].startswith("AJA-")

    res = client.get(f"/api/treasury/terminal-settlements/{first.pk}/")
    assert res.json()["open_adjustments"] == 1 and res.json()["movement_reconciled"] is False

    res = client.post(
        f"/api/treasury/terminal-settlement-adjustments/{row['id']}/resolve/",
        {"applied_settlement": later.pk},
        format="json",
    )
    assert res.status_code == 200, res.content
    assert res.json()["status"] == "RESOLVED" and res.json()["movement"]

    _late_payout(provider)
    late = Adj.objects.get(kind=Adj.Kind.LATE_PAYOUT)
    res = client.post(
        f"/api/treasury/terminal-settlement-adjustments/{late.pk}/dismiss/",
        {"notes": "Revisado con TUU"},
        format="json",
    )
    assert res.status_code == 200 and res.json()["status"] == "DISMISSED"

    res = client.post(
        f"/api/treasury/terminal-settlements/{later.pk}/reopen/", {"reason": "x"}, format="json"
    )
    assert res.status_code == 400


def test_adjustment_relations(provider, user):
    from core.documents import DocumentRelationService

    _confirmed(provider, user)
    _reverse(provider, "a")
    later = _second_settlement(provider, user)
    adj = resolve_reversed_sale(Adj.objects.get(), user, later)

    rels = DocumentRelationService.relations("treasury.terminalsettlementadjustment", adj.pk, user)[
        "relations"
    ]
    assert {r["role"] for r in rels} >= {
        "terminal_settlement",
        "terminal_sale",
        "payment",
        "journal_entry",
    }
    rels = DocumentRelationService.relations("treasury.terminalsettlement", later.pk, user)[
        "relations"
    ]
    assert "terminal_settlement_adjustment" in {r["role"] for r in rels}
