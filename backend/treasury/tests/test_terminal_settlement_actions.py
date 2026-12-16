"""Confirmación, anulación y registro manual de abonos de terminal (ADR-0224, fase 2)."""

from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountType, JournalEntry
from treasury.models import (
    Bank,
    PaymentMethod,
    TerminalSale,
    TerminalSalePayout,
    TerminalSettlement,
    TreasuryAccount,
    TreasuryMovement,
)
from treasury.services import TreasuryService
from treasury.terminal_settlement_service import (
    cancel_settlement,
    confirm_settlement,
    create_manual_settlement,
    rebuild_settlements,
)
from treasury.tests.helpers import make_terminal_provider

pytestmark = pytest.mark.django_db

DAY = "2026-12-10"


def make_settlement_user():
    return get_user_model().objects.create_superuser("abonos", "a@b.cl", "x")


def make_deposit_method():
    acc = Account.objects.create(
        code="1.1.02.951", name="Banco abonos", account_type=AccountType.ASSET
    )
    treasury = TreasuryAccount.objects.create(
        name="Cta Cte abonos",
        account_type="CHECKING",
        bank=Bank.objects.create(name="Banco abonos", code="BA"),
        account_number="951",
        account=acc,
    )
    return PaymentMethod.objects.create(
        name="Transferencia abonos", method_type="TRANSFER", treasury_account=treasury
    )


def make_settlement_provider(deposit_method):
    p = make_terminal_provider()
    p.default_deposit_account = deposit_method.treasury_account
    p.save()
    return p


@pytest.fixture
def user():
    return make_settlement_user()


@pytest.fixture
def bank_method():
    return make_deposit_method()


@pytest.fixture
def provider(bank_method):
    return make_settlement_provider(bank_method)


def _sale(provider, key, amount, commission, recs=None, **kw):
    return TerminalSale.objects.create(
        provider=provider,
        natural_key=key,
        serial_number="S1",
        sale_id=key,
        sequence_number=key,
        transaction_at=timezone.now(),
        payment_type=kw.pop("payment_type", TerminalSale.PaymentType.DEBIT),
        total_amount=amount,
        commission_amount=commission,
        reconciliations=recs if recs is not None else [],
        **kw,
    )


def _rec(ext_id, amount):
    return {
        "reconciliationId": ext_id,
        "paymentDate": DAY,
        "installmentNumber": 1,
        "amount": amount,
    }


def _auto_settlement(provider):
    _sale(provider, "a", 1600, 93, [_rec("100", 1600)])
    _sale(provider, "b", 3200, 107, [_rec("100", 3200)])
    rebuild_settlements(provider)
    return TerminalSettlement.objects.get(external_id="100")


def _lines(entry):
    return {(i.account_id, i.debit, i.credit) for i in entry.items.all()}


# ── Confirmación ─────────────────────────────────────────────────────────────


def test_confirm_posts_entry_to_bridge_and_creates_bank_movement(provider, bank_method, user):
    s = confirm_settlement(_auto_settlement(provider), user)
    assert s.status == TerminalSettlement.Status.CONFIRMED
    assert s.payment_method == bank_method and s.confirmed_by == user
    entry = s.journal_entry
    assert entry.status == JournalEntry.State.POSTED
    bank = bank_method.treasury_account.account_id
    assert _lines(entry) == {
        (bank, Decimal("4600"), Decimal("0")),
        (provider.commission_expense_account_id, Decimal("200"), Decimal("0")),
        (provider.receivable_account_id, Decimal("0"), Decimal("4800")),
    }
    movement = s.movement
    assert movement.amount == 4600 and movement.to_account == bank_method.treasury_account
    assert movement.movement_type == TreasuryMovement.Type.INBOUND


def test_display_id_uses_tuu_id_and_manual_prefix(provider):
    auto = _auto_settlement(provider)
    assert auto.display_id == "ABO-100"
    auto.source = TerminalSettlement.Source.MANUAL
    assert auto.display_id == f"ABOM-{auto.pk}"


def test_confirm_requires_complete_draft(provider, user):
    _sale(provider, "a", 1600, None, [_rec("100", 1600)])
    rebuild_settlements(provider)
    s = TerminalSettlement.objects.get()
    with pytest.raises(ValidationError, match="comisión"):
        confirm_settlement(s, user)
    TerminalSettlement.objects.update(is_complete=True, status=TerminalSettlement.Status.CONFIRMED)
    with pytest.raises(ValidationError, match="borrador"):
        confirm_settlement(s, user)


def test_confirm_rejects_deposit_to_the_providers_receivable(provider, user):
    s = _auto_settlement(provider)
    wrong = TreasuryAccount.objects.create(
        name="Mal configurada",
        account_type="CHECKING",
        bank=Bank.objects.create(name="Otro banco", code="OB"),
        account_number="952",
        account=provider.receivable_account,
    )
    method = PaymentMethod.objects.create(
        name="Al puente", method_type="TRANSFER", treasury_account=wrong
    )
    with pytest.raises(ValidationError, match="puente"):
        confirm_settlement(s, user, method)


def test_movement_of_settlement_cannot_be_annulled_directly(provider, user):
    s = confirm_settlement(_auto_settlement(provider), user)
    with pytest.raises(ValidationError, match="abono"):
        TreasuryService.assert_not_owned(s.movement)


# ── Anulación ────────────────────────────────────────────────────────────────


def test_cancel_reverses_and_frees_id_for_a_new_draft(
    provider, user, django_capture_on_commit_callbacks
):
    s = confirm_settlement(_auto_settlement(provider), user)
    with django_capture_on_commit_callbacks(execute=False):
        cancel_settlement(s, user, "Depósito no llegó")
    s.refresh_from_db()
    assert s.status == TerminalSettlement.Status.CANCELLED
    assert JournalEntry.objects.filter(reversal_of=s.journal_entry).exists()
    assert s.movement.status == TreasuryMovement.MovementStatus.CANCELLED
    assert not TerminalSalePayout.objects.filter(settlement=s).exists()
    rebuild_settlements(provider)
    fresh = TerminalSettlement.objects.exclude(pk=s.pk).get(external_id="100")
    assert fresh.status == TerminalSettlement.Status.DRAFT and fresh.gross_amount == 4800


def test_cancel_confirmed_requires_reason(provider, user):
    s = confirm_settlement(_auto_settlement(provider), user)
    with pytest.raises(ValidationError, match="motivo"):
        cancel_settlement(s, user, "")


def test_auto_draft_cannot_be_cancelled(provider, user):
    with pytest.raises(ValidationError, match="recalcula"):
        cancel_settlement(_auto_settlement(provider), user, "x")


# ── Registro manual ──────────────────────────────────────────────────────────


def test_manual_settlement_uses_sale_commissions(provider, user):
    a = _sale(provider, "a", 1600, 93)
    b = _sale(provider, "b", 3200, 107)
    s = create_manual_settlement(provider, timezone.localdate(), [a.pk, b.pk], user)
    assert s.source == TerminalSettlement.Source.MANUAL and s.is_complete
    assert (s.gross_amount, s.commission_amount, s.net_amount) == (4800, 200, 4600)
    assert s.payouts.count() == 2 and not s.payouts.exclude(external_id="").exists()
    confirm_settlement(s, user)


def test_manual_settlement_needs_total_commission_when_missing(provider, user):
    a = _sale(provider, "a", 1000, None)
    b = _sale(provider, "b", 2000, None)
    with pytest.raises(ValidationError, match="comisión total"):
        create_manual_settlement(provider, timezone.localdate(), [a.pk, b.pk], user)
    s = create_manual_settlement(
        provider, timezone.localdate(), [a.pk, b.pk], user, commission_amount=Decimal("100")
    )
    assert sorted(p.commission for p in s.payouts.all()) == [33, 67]


def test_manual_settlement_rejects_sales_already_settled_or_cash(provider, user):
    _auto_settlement(provider)
    taken = TerminalSale.objects.get(natural_key="a")
    with pytest.raises(ValidationError, match="otro abono"):
        create_manual_settlement(provider, timezone.localdate(), [taken.pk], user)
    cash = _sale(provider, "c", 500, None, payment_type=TerminalSale.PaymentType.CASH)
    with pytest.raises(ValidationError, match="efectivo"):
        create_manual_settlement(provider, timezone.localdate(), [cash.pk], user)


def test_tuu_payout_does_not_duplicate_a_manual_one(provider, user):
    sale = _sale(provider, "a", 1600, 93)
    manual = create_manual_settlement(provider, timezone.localdate(), [sale.pk], user)
    sale.reconciliations = [_rec("100", 1600)]
    sale.save()
    rebuild_settlements(provider)
    assert not TerminalSettlement.objects.filter(external_id="100").exists()
    assert TerminalSalePayout.objects.get().settlement == manual


def test_cancel_manual_draft_discards_its_payouts(provider, user):
    sale = _sale(provider, "a", 1600, 93)
    s = create_manual_settlement(provider, timezone.localdate(), [sale.pk], user)
    cancel_settlement(s, user)
    assert not TerminalSalePayout.objects.exists()
    create_manual_settlement(provider, timezone.localdate(), [sale.pk], user)


# ── API ──────────────────────────────────────────────────────────────────────


def test_api_list_orders_by_whitelisted_columns(provider, user):
    client = APIClient()
    client.force_authenticate(user)
    _sale(provider, "a", 1600, 93, [_rec("100", 1600)])
    _sale(provider, "b", 3200, 107, [_rec("200", 3200)])
    rebuild_settlements(provider)
    url = "/api/treasury/terminal-settlements/"

    def ids(ordering):
        return [r["external_id"] for r in client.get(url, {"ordering": ordering}).json()["results"]]

    assert ids("gross_amount,id") == ["100", "200"]
    assert ids("-gross_amount,id") == ["200", "100"]
    # Un campo fuera de la lista se ignora (no hay 500 ni filtración de columnas).
    assert sorted(ids("notes")) == ["100", "200"]


def test_api_confirm_cancel_manual_and_unsettled(
    provider, user, django_capture_on_commit_callbacks
):
    client = APIClient()
    client.force_authenticate(user)
    s = _auto_settlement(provider)
    free = _sale(provider, "c", 1000, 30)

    res = client.get(f"/api/treasury/terminal-settlements/{s.pk}/")
    assert res.status_code == 200 and len(res.json()["payouts"]) == 2

    res = client.get(
        "/api/treasury/terminal-settlements/unsettled-sales/", {"provider": provider.pk}
    )
    assert [r["id"] for r in res.json()["results"]] == [free.pk]

    res = client.post(f"/api/treasury/terminal-settlements/{s.pk}/confirm/", {}, format="json")
    assert res.status_code == 200, res.content
    assert res.json()["status"] == "CONFIRMED" and res.json()["movement"]

    with django_capture_on_commit_callbacks(execute=False):
        res = client.post(
            f"/api/treasury/terminal-settlements/{s.pk}/cancel/", {"reason": "error"}, format="json"
        )
    assert res.status_code == 200 and res.json()["status"] == "CANCELLED"

    res = client.post(
        "/api/treasury/terminal-settlements/manual/",
        {"provider": provider.pk, "settlement_date": DAY, "sales": [free.pk]},
        format="json",
    )
    assert res.status_code == 201, res.content
    assert res.json()["source"] == "MANUAL" and res.json()["display_id"].startswith("ABOM-")


def test_sale_relations_link_to_its_settlement(provider, user):
    from core.documents import DocumentRelationService

    s = _auto_settlement(provider)
    sale = TerminalSale.objects.get(natural_key="a")

    def roles(label, pk):
        rels = DocumentRelationService.relations(label, pk, user)["relations"]
        return {r["role"] for r in rels}

    assert "terminal_settlement" in roles("treasury.terminalsale", sale.pk)
    assert roles("treasury.terminalsettlement", s.pk) == {"terminal_sale"}
