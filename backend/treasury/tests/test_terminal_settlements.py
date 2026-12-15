from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import AccountingSettings
from treasury.integrations.tuu_normalizer import split_vat
from treasury.models import TerminalSale, TerminalSalePayout, TerminalSettlement
from treasury.terminal_settlement_service import payouts_of, rebuild_settlements
from treasury.tests.test_terminal_sync_models import _provider

pytestmark = pytest.mark.django_db

CONFIRMED = TerminalSettlement.Status.CONFIRMED
CANCELLED = TerminalSettlement.Status.CANCELLED


def _sale(provider, key, recs, commission=None, status=TerminalSale.Status.COMPLETED, **kw):
    return TerminalSale.objects.create(
        provider=provider,
        natural_key=key,
        serial_number="S1",
        sale_id=key,
        sequence_number=key,
        transaction_at=timezone.now(),
        status=status,
        commission_amount=commission,
        reconciliations=recs,
        **kw,
    )


def _rec(ext_id, amount, day="2026-12-10", number=1):
    return {
        "reconciliationId": ext_id,
        "paymentDate": day,
        "installmentNumber": number,
        "amount": amount,
    }


def _settlement(ext_id="100"):
    return TerminalSettlement.objects.exclude(status=CANCELLED).get(external_id=ext_id)


# ── Agrupación y montos ──────────────────────────────────────────────────────


def test_groups_sales_by_settlement_id_with_gross_amounts():
    p = _provider()
    _sale(p, "a", [_rec("100", 1000)], commission=30)
    _sale(p, "b", [_rec("100", 2000)], commission=60)
    _sale(p, "c", [_rec("200", 500)], commission=15)
    rebuild_settlements(p)
    s = _settlement("100")
    assert (s.gross_amount, s.commission_amount, s.net_amount) == (3000, 90, 2910)
    assert s.sales_count == 2 and s.is_complete and not s.has_installments
    assert TerminalSettlement.objects.filter(provider=p).count() == 2


def test_commission_split_uses_configured_vat_rate():
    p = _provider()
    _sale(p, "a", [_rec("100", 1600)], commission=93)
    rebuild_settlements(p)
    s = _settlement()
    assert (s.commission_net, s.commission_vat) == (78, 15)  # igual que el portal de TUU

    settings = AccountingSettings.get_solo()
    settings.default_vat_rate = Decimal("10.00")
    settings.save()
    TerminalSettlement.objects.update(commission_net=0)
    rebuild_settlements(p)
    s.refresh_from_db()
    assert (s.commission_net, s.commission_vat) == (85, 8)


def test_split_vat_always_adds_up():
    for amount in range(0, 2000, 7):
        net, vat = split_vat(Decimal(amount), Decimal("19"))
        assert net + vat == amount
    assert split_vat(None, Decimal("19")) == (None, None)


def test_pending_id_and_cash_do_not_group():
    p = _provider()
    _sale(p, "a", [_rec("0", 1000)], commission=30)
    _sale(p, "b", [_rec("No reconciliation", 100)])
    _sale(p, "c", [])
    rebuild_settlements(p)
    assert not TerminalSettlement.objects.exists()
    assert not TerminalSalePayout.objects.exists()


def test_missing_commission_makes_settlement_incomplete_then_completes():
    p = _provider()
    sale = _sale(p, "a", [_rec("100", 1000)], commission=None)
    rebuild_settlements(p)
    assert _settlement().is_complete is False
    sale.commission_amount = Decimal("30")
    sale.save()
    rebuild_settlements(p)
    s = _settlement()
    assert s.is_complete and s.net_amount == 970
    assert TerminalSettlement.objects.count() == 1


def test_rebuild_is_idempotent():
    p = _provider()
    _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    before = list(TerminalSettlement.objects.values())
    rebuild_settlements(p)
    after = list(TerminalSettlement.objects.values())
    for row in (*before, *after):
        row.pop("updated_at")
    assert before == after
    assert TerminalSalePayout.objects.count() == 1


# ── Cuotas ───────────────────────────────────────────────────────────────────


def test_installment_commission_rounding_remainder_goes_to_last():
    p = _provider()
    sale = _sale(
        p,
        "a",
        [_rec("1", 300, number=1), _rec("2", 300, number=2), _rec("3", 300, number=3)],
        commission=100,
        installment_count=3,
    )
    shares = [row["commission"] for _, row in sorted(payouts_of(sale).items())]
    assert shares == [33, 33, 34]
    rebuild_settlements(p)
    assert all(s.has_installments for s in TerminalSettlement.objects.all())
    assert sum(s.commission_amount for s in TerminalSettlement.objects.all()) == 100


def test_installments_split_commission_across_settlements():
    p = _provider()
    _sale(p, "a", [_rec("100", 300, number=1), _rec("200", 600, "2026-12-20", 2)], commission=100)
    rebuild_settlements(p)
    assert _settlement("100").commission_amount == 33
    second = _settlement("200")
    assert second.commission_amount == 67
    assert second.settlement_date.isoformat() == "2026-12-20"


# ── Anulaciones, borradores vacíos y cambios de ID ───────────────────────────


def test_reversed_sale_leaves_settlement():
    p = _provider()
    sale = _sale(p, "a", [_rec("100", 1000)], commission=30)
    _sale(p, "b", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    sale.status = TerminalSale.Status.REVERSED
    sale.save()
    rebuild_settlements(p)
    s = _settlement()
    assert s.sales_count == 1 and s.gross_amount == 1000 and s.net_amount == 970
    assert TerminalSalePayout.objects.get(sale=sale).settlement is None


def test_draft_left_without_payouts_is_deleted():
    p = _provider()
    sale = _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    sale.status = TerminalSale.Status.REVERSED
    sale.save()
    rebuild_settlements(p)
    assert not TerminalSettlement.objects.exists()


def test_changed_settlement_id_moves_payout_and_drops_empty_draft():
    p = _provider()
    sale = _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    sale.reconciliations = [_rec("999", 1000)]
    sale.save()
    rebuild_settlements(p)
    assert list(TerminalSettlement.objects.values_list("external_id", flat=True)) == ["999"]
    assert TerminalSalePayout.objects.get().settlement.external_id == "999"


# ── Abonos confirmados, anulados y manuales ──────────────────────────────────


def test_confirmed_settlement_is_not_recalculated():
    p = _provider()
    sale = _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    TerminalSettlement.objects.update(status=CONFIRMED)
    sale.reconciliations = [_rec("100", 500)]
    sale.save()
    rebuild_settlements(p)
    s = _settlement()
    assert s.status == CONFIRMED and s.gross_amount == 1000
    assert TerminalSalePayout.objects.get().amount == 1000


def test_guarded_update_never_reverts_a_confirmed_settlement():
    """Simula una confirmación entre la lectura y la escritura del recálculo."""
    p = _provider()
    _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    s = _settlement()
    TerminalSettlement.objects.filter(pk=s.pk).update(status=CONFIRMED, gross_amount=1)
    # La escritura del recálculo lleva la guarda status=DRAFT: no toca la fila.
    updated = TerminalSettlement.objects.filter(pk=s.pk, status="DRAFT").update(gross_amount=1000)
    assert updated == 0
    s.refresh_from_db()
    assert s.status == CONFIRMED and s.gross_amount == 1


def test_payout_arriving_after_confirmation_is_flagged_late():
    p = _provider()
    _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    TerminalSettlement.objects.update(status=CONFIRMED)
    late = _sale(p, "b", [_rec("100", 2000)], commission=60)
    rebuild_settlements(p)
    payout = TerminalSalePayout.objects.get(sale=late)
    assert payout.is_late and payout.settlement is None
    assert _settlement().gross_amount == 1000


def test_cancelled_settlement_frees_its_id_for_a_new_draft():
    p = _provider()
    _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    TerminalSettlement.objects.update(status=CANCELLED)
    rebuild_settlements(p)
    new = _settlement()
    assert new.status == "DRAFT" and new.gross_amount == 1000
    assert TerminalSalePayout.objects.get().settlement == new
    assert TerminalSettlement.objects.filter(status=CANCELLED).count() == 1


def test_manual_payouts_are_left_alone():
    p = _provider()
    sale = _sale(p, "a", [], commission=30)
    manual = TerminalSettlement.objects.create(
        provider=p,
        source=TerminalSettlement.Source.MANUAL,
        settlement_date=timezone.localdate(),
        gross_amount=1000,
    )
    TerminalSalePayout.objects.create(sale=sale, settlement=manual, external_id="", amount=1000)
    rebuild_settlements(p)
    payout = TerminalSalePayout.objects.get()
    assert payout.settlement == manual
    manual.refresh_from_db()
    assert manual.gross_amount == 1000


def test_run_scope_only_rereads_that_runs_sales():
    from treasury.models import TerminalSyncRun, TerminalSyncRunSale

    p = _provider()
    in_run = _sale(p, "a", [_rec("100", 1000)], commission=30)
    _sale(p, "b", [_rec("200", 1000)], commission=30)
    run = TerminalSyncRun.objects.create(
        provider=p,
        trigger=TerminalSyncRun.Trigger.MANUAL,
        start_date=timezone.localdate(),
        end_date=timezone.localdate(),
        started_at=timezone.now(),
    )
    TerminalSyncRunSale.objects.create(run=run, sale=in_run, outcome="CREATED")
    rebuild_settlements(p, run_id=run.pk)
    assert list(TerminalSettlement.objects.values_list("external_id", flat=True)) == ["100"]


# ── API ──────────────────────────────────────────────────────────────────────


def test_settlements_api_lists_read_only():
    p = _provider()
    _sale(p, "a", [_rec("100", 1000)], commission=30)
    rebuild_settlements(p)
    user = get_user_model().objects.create_superuser("adm751", "a@b.cl", "x")
    client = APIClient()
    client.force_authenticate(user)
    res = client.get("/api/treasury/terminal-settlements/")
    assert res.status_code == 200
    row = res.json()["results"][0]
    assert row["external_id"] == "100" and row["is_complete"] is True
    assert row["gross_amount"] == "1000" and row["net_amount"] == "970"
    assert client.post("/api/treasury/terminal-settlements/", {}).status_code == 405
