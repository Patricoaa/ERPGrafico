"""Agrupación de pagos de venta en abonos de terminal (ADR-0224).

Reglas:
- TUU informa por conciliación el monto **bruto** y, por venta, la comisión **con IVA**.
- Solo se escriben abonos ``DRAFT`` automáticos, siempre con la fila bloqueada y la
  guarda ``status=DRAFT`` en el UPDATE: una confirmación concurrente nunca se pisa.
- Los recálculos de un mismo proveedor se serializan bloqueando su fila.
- Los pagos de abonos manuales (``external_id`` vacío) no se tocan.
"""

from collections import defaultdict
from datetime import date
from decimal import ROUND_HALF_UP, Decimal, InvalidOperation

from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import F, Prefetch, Q
from django.utils import timezone

from accounting.utils import get_default_vat_rate

from .integrations.tuu_normalizer import _NO_SETTLEMENT, split_vat
from .models import (
    PaymentTerminalProvider,
    TerminalSale,
    TerminalSalePayout,
    TerminalSettlement,
    TerminalSettlementAdjustment,
    TerminalSyncRunSale,
)

ZERO = Decimal("0")
_AFFECTED_INVOICE_DTE = 33  # Factura electrónica afecta (código SII)
_DRAFT = TerminalSettlement.Status.DRAFT
_CONFIRMED = TerminalSettlement.Status.CONFIRMED
_CANCELLED = TerminalSettlement.Status.CANCELLED


def _parse_date(value) -> date | None:
    try:
        return date.fromisoformat(str(value)[:10]) if value else None
    except ValueError:
        return None


def _dec(value) -> Decimal:
    try:
        return Decimal(str(value)).quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError, TypeError):
        return ZERO


def payouts_of(sale: TerminalSale) -> dict[tuple[str, int], dict]:
    """Pagos que TUU informa para la venta, por ``(ID de abono, N° de cuota)``.

    Cada pago lleva su parte de la comisión: proporcional al monto, y el resto del
    redondeo en la última cuota, para que las partes sumen la comisión de la venta.
    """
    rows: dict[tuple[str, int], dict] = {}
    for rec in sale.reconciliations or []:
        ext_id = str(rec.get("reconciliationId") or "").strip()
        if not ext_id or ext_id in _NO_SETTLEMENT:
            continue
        number = int(rec.get("installmentNumber") or 1)
        rows[(ext_id, number)] = {
            "payment_date": _parse_date(rec.get("paymentDate")),
            "amount": _dec(rec.get("amount")),
            "commission": None,
        }
    commission = sale.commission_amount
    if commission is None or not rows:
        return rows
    ordered = sorted(rows, key=lambda k: (k[1], k[0]))
    total = sum((rows[k]["amount"] for k in ordered), ZERO)
    assigned = ZERO
    for key in ordered[:-1]:
        share = _dec(commission * rows[key]["amount"] / total) if total > 0 else ZERO
        rows[key]["commission"] = share
        assigned += share
    rows[ordered[-1]]["commission"] = commission - assigned
    return rows


def _settlement_editable(payout: TerminalSalePayout) -> bool:
    return payout.settlement_id is None or payout.settlement.status == _DRAFT


def sync_sale_payouts(sale: TerminalSale) -> set[str]:
    """Deja los pagos de la venta iguales a lo que informa TUU; devuelve los IDs tocados.

    Espera ``sale.payouts`` precargado con su abono. Un pago de un abono confirmado no se
    modifica ni se borra: lo que TUU cambie después es una diferencia, no reescribe el abono.
    Los pagos manuales (``external_id`` vacío) quedan fuera.
    """
    if any(
        not p.external_id and p.settlement_id and p.settlement.status != _CANCELLED
        for p in sale.payouts.all()
    ):
        # Venta cubierta por un abono manual: no se duplica con lo que informe TUU.
        return set()
    wanted = payouts_of(sale)
    existing = {
        (p.external_id, p.installment_number): p for p in sale.payouts.all() if p.external_id
    }
    touched: set[str] = set()
    for key, data in wanted.items():
        payout = existing.get(key)
        if payout is None:
            TerminalSalePayout.objects.create(
                sale=sale, external_id=key[0], installment_number=key[1], **data
            )
            touched.add(key[0])
        elif _settlement_editable(payout):
            current = (payout.payment_date, payout.amount, payout.commission)
            if current != (data["payment_date"], data["amount"], data["commission"]):
                payout.payment_date = data["payment_date"]
                payout.amount = data["amount"]
                payout.commission = data["commission"]
                payout.save(update_fields=["payment_date", "amount", "commission", "updated_at"])
                touched.add(key[0])
    for key, payout in existing.items():
        if key not in wanted and _settlement_editable(payout):
            payout.delete()
            touched.add(key[0])
    return touched


def _sales_to_sync(provider: PaymentTerminalProvider, run_id: int | None):
    qs = TerminalSale.objects.filter(provider=provider).exclude(reconciliations=[])
    if run_id is not None:
        run_sales = TerminalSyncRunSale.objects.filter(run_id=run_id).values("sale_id")
        qs = qs.filter(pk__in=run_sales)
    return qs.prefetch_related(
        Prefetch("payouts", queryset=TerminalSalePayout.objects.select_related("settlement"))
    )


def _totals(items: list[TerminalSalePayout], vat_rate: Decimal) -> dict:
    gross = sum((i.amount for i in items), ZERO)
    commission = sum((i.commission for i in items if i.commission is not None), ZERO)
    net, vat = split_vat(commission, vat_rate)
    dates = [i.payment_date for i in items if i.payment_date]
    return {
        "gross_amount": gross,
        "commission_amount": commission,
        "commission_net": net,
        "commission_vat": vat,
        "net_amount": gross - commission,
        "sales_count": len({i.sale_id for i in items}),
        "is_complete": bool(items) and all(i.commission is not None for i in items),
        "has_installments": any(
            (i.sale.installment_count or 1) > 1 or i.installment_number > 1 for i in items
        ),
        "settlement_date": max(dates) if dates else timezone.localdate(),
    }


@transaction.atomic
def rebuild_settlements(provider: PaymentTerminalProvider, run_id: int | None = None) -> int:
    """Crea, recalcula o elimina los abonos automáticos en borrador del proveedor.

    Con ``run_id`` solo relee las ventas de esa sincronización; los abonos afectados y
    todos los borradores se recalculan igual desde sus pagos. Devuelve los abonos tocados.
    """
    PaymentTerminalProvider.objects.select_for_update().get(pk=provider.pk)
    vat_rate = get_default_vat_rate()

    touched_ids: set[str] = set()
    for sale in _sales_to_sync(provider, run_id).iterator(chunk_size=500):
        touched_ids |= sync_sale_payouts(sale)

    # Abonos vigentes (no anulados) por ID, bloqueados para que nadie los confirme a mitad.
    settlements = {
        s.external_id: s
        for s in TerminalSettlement.objects.select_for_update()
        .filter(provider=provider, source=TerminalSettlement.Source.AUTO)
        .exclude(status=_CANCELLED)
        .exclude(external_id="")
    }
    drafts = {ext for ext, s in settlements.items() if s.status == _DRAFT}
    # Pagos sin abono o de un abono anulado: hay que volver a agruparlos.
    loose = set(
        TerminalSalePayout.objects.filter(sale__provider=provider)
        .exclude(external_id="")
        .filter(Q(settlement__isnull=True) | Q(settlement__status=_CANCELLED))
        .values_list("external_id", flat=True)
        .distinct()
    )
    ids = touched_ids | drafts | loose

    payouts = (
        TerminalSalePayout.objects.filter(sale__provider=provider, external_id__in=ids)
        .select_related("sale", "settlement")
        .order_by("id")
    )
    groups: dict[str, list[TerminalSalePayout]] = defaultdict(list)
    late: list[int] = []
    on_time: list[int] = []
    for p in payouts:
        settlement = settlements.get(p.external_id)
        if settlement is not None and settlement.status == _CONFIRMED:
            # Llegó o cambió después de confirmar: diferencia para la mesa de ajustes.
            if p.settlement_id != settlement.pk:
                late.append(p.pk)
            continue
        if p.sale.status != TerminalSale.Status.COMPLETED:
            continue
        groups[p.external_id].append(p)
        on_time.append(p.pk)
    TerminalSalePayout.objects.filter(pk__in=late).update(is_late=True)
    TerminalSalePayout.objects.filter(pk__in=on_time, is_late=True).update(is_late=False)

    touched = 0
    for ext_id in ids:
        settlement = settlements.get(ext_id)
        if settlement is not None and settlement.status != _DRAFT:
            continue
        items = groups.get(ext_id, [])
        if not items:
            if settlement is not None:
                # Quedó sin pagos (ventas anuladas o ID cambiado). Si nunca se confirmó, se
                # elimina; si tiene historia (reabierto, con ajustes), se anula.
                TerminalSalePayout.objects.filter(settlement=settlement).update(settlement=None)
                if _has_history(settlement):
                    TerminalSettlement.objects.filter(pk=settlement.pk, status=_DRAFT).update(
                        status=_CANCELLED,
                        cancelled_at=timezone.now(),
                        updated_at=timezone.now(),
                    )
                else:
                    TerminalSettlement.objects.filter(pk=settlement.pk, status=_DRAFT).delete()
                touched += 1
            continue
        values = _totals(items, vat_rate)
        if settlement is None:
            settlement = TerminalSettlement.objects.create(
                provider=provider,
                external_id=ext_id,
                source=TerminalSettlement.Source.AUTO,
                **values,
            )
        else:
            TerminalSettlement.objects.filter(pk=settlement.pk, status=_DRAFT).update(
                **values, updated_at=timezone.now()
            )
        pks = [i.pk for i in items]
        TerminalSalePayout.objects.filter(pk__in=pks).exclude(settlement=settlement).update(
            settlement=settlement
        )
        # Pagos que el abono ya no debe tener (venta anulada): se sueltan.
        TerminalSalePayout.objects.filter(settlement=settlement).exclude(pk__in=pks).update(
            settlement=None
        )
        touched += 1
    detect_adjustments(provider)
    return touched


def _has_history(settlement: TerminalSettlement) -> bool:
    return (
        settlement.history.filter(status=_CONFIRMED).exists()
        or TerminalSettlementAdjustment.objects.filter(
            Q(settlement=settlement) | Q(applied_settlement=settlement)
        ).exists()
    )


# ── Confirmación, anulación y registro manual (fase 2) ───────────────────────

_DEPOSIT_METHOD_TYPES = ("CASH", "TRANSFER", "CARD", "DEBIT_CARD", "CREDIT_CARD")


def resolve_deposit_method(provider: PaymentTerminalProvider, payment_method=None):
    """Método de depósito del abono: el indicado o, si no, el de la cuenta por defecto del
    proveedor. Debe llevar a un banco o caja real, nunca a la cuenta puente."""
    from .models import PaymentMethod, TreasuryAccount

    if payment_method is None and provider.default_deposit_account_id:
        payment_method = PaymentMethod.objects.filter(
            treasury_account=provider.default_deposit_account,
            method_type__in=_DEPOSIT_METHOD_TYPES,
            allow_for_sales=True,
            is_active=True,
        ).first()
    if payment_method is None:
        raise ValidationError(
            "Elija un método de depósito o configure la cuenta de depósito "
            "por defecto del proveedor."
        )
    if payment_method.method_type == PaymentMethod.Type.CARD_TERMINAL:
        raise ValidationError(
            "El método de depósito no puede ser de terminal de cobro: debe llevar al banco."
        )
    account = payment_method.treasury_account
    if account is None or account.account is None:
        raise ValidationError("El método de depósito no tiene una cuenta de tesorería válida.")
    if account.account_type in TreasuryAccount._NON_CASH_EQUIVALENT_TYPES:
        raise ValidationError(
            "La cuenta del método de depósito es una cuenta puente; elija un banco o caja."
        )
    if provider.receivable_account_id and account.account_id == provider.receivable_account_id:
        raise ValidationError(
            "El método de depósito apunta a la cuenta puente del proveedor; elija el banco real."
        )
    return payment_method


def _lock(settlement: TerminalSettlement) -> TerminalSettlement:
    return (
        TerminalSettlement.objects.select_for_update()
        .select_related("provider", "provider__supplier")
        .get(pk=settlement.pk)
    )


def _post_settlement_entry(settlement: TerminalSettlement, bank_account):
    """Asiento: Debe banco (neto) + Debe cuenta puente de comisión (comisión con IVA);
    Haber cuenta puente por cobrar del terminal (bruto). El IVA se reconoce con la factura
    mensual (ADR-0224 §5)."""
    from accounting.glosa_builder import GlosaBuilder, Roles
    from accounting.models import JournalEntry, JournalItem
    from accounting.services import JournalEntryService

    provider = settlement.provider
    receivable, commission_bridge = (
        provider.receivable_account,
        provider.commission_expense_account,
    )
    if receivable is None:
        raise ValidationError(
            "El proveedor no tiene configurada la cuenta por cobrar del terminal."
        )
    if commission_bridge is None and settlement.commission_amount:
        raise ValidationError("El proveedor no tiene configurada la cuenta de comisión.")
    doc_ref = settlement.display_id
    entry = JournalEntry.objects.create(
        date=settlement.settlement_date,
        description=GlosaBuilder.build(
            GlosaBuilder.LIQUIDACION_TC, doc_ref, provider.name, settlement.gross_amount
        ),
        reference=doc_ref,
        status=JournalEntry.State.DRAFT,
    )
    lines = (
        (
            bank_account,
            settlement.net_amount,
            0,
            GlosaBuilder.item(Roles.BANCO, "Abono TC", doc_ref),
        ),
        (
            commission_bridge,
            settlement.commission_amount,
            0,
            GlosaBuilder.item(Roles.COMISION, doc_ref=doc_ref),
        ),
        (receivable, 0, settlement.gross_amount, GlosaBuilder.item(Roles.CXC, "Abono TC", doc_ref)),
    )
    for account, debit, credit, label in lines:
        if debit or credit:
            JournalItem.objects.create(
                entry=entry, account=account, debit=debit, credit=credit, label=label
            )
    JournalEntryService.post_entry(entry)
    return entry


@transaction.atomic
def confirm_settlement(settlement: TerminalSettlement, user, payment_method=None):
    """Confirma un abono revisado contra la cuenta corriente: crea asiento y movimiento."""
    from tax.services import validate_period_open

    from .models import TreasuryMovement

    settlement = _lock(settlement)
    if settlement.status != _DRAFT:
        raise ValidationError("Solo se puede confirmar un abono en borrador.")
    if not settlement.is_complete:
        raise ValidationError(
            "Falta la comisión de alguna venta: espere a que el proveedor la informe."
        )
    if settlement.gross_amount <= 0:
        raise ValidationError("El abono no tiene ventas.")
    validate_period_open(settlement.settlement_date, action="confirmar el abono")
    method = resolve_deposit_method(settlement.provider, payment_method)
    deposit = method.treasury_account
    entry = _post_settlement_entry(settlement, deposit.account)
    movement = TreasuryMovement.objects.create(
        movement_type=TreasuryMovement.Type.INBOUND,
        payment_method=TreasuryMovement.Method.TRANSFER,
        amount=settlement.net_amount,
        date=settlement.settlement_date,
        to_account=deposit,
        payment_method_new=method,
        contact=settlement.provider.supplier,
        reference=settlement.display_id,
        # La conciliación compara este número con el ID y la referencia de la cartola.
        transaction_number=settlement.external_id or None,
        notes=(
            f"Abono {settlement.external_id or 'manual'} {settlement.provider.name} "
            f"(bruto ${settlement.gross_amount}, comisión ${settlement.commission_amount})"
        ),
        created_by=user,
        is_reconciled=False,
    )
    settlement.status = TerminalSettlement.Status.CONFIRMED
    settlement.payment_method = method
    settlement.journal_entry = entry
    settlement.movement = movement
    settlement.confirmed_at = timezone.now()
    settlement.confirmed_by = user
    settlement.save()
    return settlement


@transaction.atomic
def cancel_settlement(settlement: TerminalSettlement, user, reason: str = ""):
    """Anula un abono: revierte asiento y movimiento y suelta sus pagos.

    Un abono automático vuelve a armarse en borrador con el mismo ID en el próximo recálculo.
    Un borrador manual se descarta.
    """

    settlement = _lock(settlement)
    if settlement.status == _CANCELLED:
        return settlement
    if settlement.status == _DRAFT and settlement.source == TerminalSettlement.Source.AUTO:
        raise ValidationError(
            "Un abono automático en borrador no se anula: se recalcula con lo que informe TUU."
        )
    if settlement.status == _CONFIRMED:
        if not reason.strip():
            raise ValidationError("Indique el motivo de la anulación.")
        _assert_not_invoiced(settlement)
        _assert_no_resolved_adjustments(settlement)
        _undo_posting(settlement, user, f"Anulación de {settlement.display_id}: {reason}")
        _close_open_adjustments(settlement, user, "El abono se anuló.")
    manual = settlement.source == TerminalSettlement.Source.MANUAL
    payouts = TerminalSalePayout.objects.filter(settlement=settlement)
    if manual:
        payouts.delete()
    else:
        payouts.update(settlement=None)
    settlement.status = TerminalSettlement.Status.CANCELLED
    settlement.cancelled_at = timezone.now()
    settlement.cancelled_by = user
    if reason:
        settlement.notes = "\n".join(filter(None, [settlement.notes, f"Anulado: {reason}"]))
    settlement.save()
    if not manual:
        provider_id = settlement.provider_id
        transaction.on_commit(lambda: _enqueue_rebuild(provider_id))
    return settlement


def _enqueue_rebuild(provider_id: int) -> None:
    from .tasks import rebuild_terminal_settlements

    rebuild_terminal_settlements.delay(provider_id)


def _active_payout_sales(sale_ids) -> set[int]:
    return set(
        TerminalSalePayout.objects.filter(sale_id__in=sale_ids)
        .filter(Q(settlement__isnull=False) & ~Q(settlement__status=_CANCELLED))
        .values_list("sale_id", flat=True)
    )


@transaction.atomic
def create_manual_settlement(
    provider: PaymentTerminalProvider,
    settlement_date: date,
    sale_ids: list[int],
    user,
    commission_amount: Decimal | None = None,
    notes: str = "",
) -> TerminalSettlement:
    """Registra a mano el abono de ventas concretas cuando TUU no lo informa.

    La comisión es la que informó TUU por venta; si falta en alguna, se exige el total y se
    reparte según el monto de cada venta.
    """
    PaymentTerminalProvider.objects.select_for_update().get(pk=provider.pk)
    sales = list(
        TerminalSale.objects.filter(
            provider=provider, pk__in=sale_ids, status=TerminalSale.Status.COMPLETED
        ).order_by("transaction_at", "pk")
    )
    if not sales or len(sales) != len(set(sale_ids)):
        raise ValidationError(
            "Elija ventas completadas del mismo proveedor; alguna no existe o no corresponde."
        )
    if any(s.payment_type == TerminalSale.PaymentType.CASH for s in sales):
        raise ValidationError("Las ventas en efectivo no se abonan.")
    taken = _active_payout_sales([s.pk for s in sales])
    if taken:
        raise ValidationError("Alguna venta ya está en otro abono.")
    gross = sum((s.total_amount for s in sales), ZERO)
    if commission_amount is None:
        if any(s.commission_amount is None for s in sales):
            raise ValidationError(
                "Alguna venta no tiene comisión informada: indique la comisión total del abono."
            )
        shares = [s.commission_amount for s in sales]
    else:
        commission_amount = _dec(commission_amount)
        if commission_amount < 0 or commission_amount > gross:
            raise ValidationError("La comisión debe estar entre 0 y el monto bruto.")
        shares, assigned = [], ZERO
        for sale in sales[:-1]:
            share = _dec(commission_amount * sale.total_amount / gross) if gross else ZERO
            shares.append(share)
            assigned += share
        shares.append(commission_amount - assigned)
    commission = sum(shares, ZERO)
    net, vat = split_vat(commission, get_default_vat_rate())
    settlement = TerminalSettlement.objects.create(
        provider=provider,
        source=TerminalSettlement.Source.MANUAL,
        settlement_date=settlement_date,
        gross_amount=gross,
        commission_amount=commission,
        commission_net=net,
        commission_vat=vat,
        net_amount=gross - commission,
        sales_count=len(sales),
        is_complete=True,
        notes=notes,
    )
    TerminalSalePayout.objects.bulk_create(
        [
            TerminalSalePayout(
                sale=sale,
                settlement=settlement,
                external_id="",
                installment_number=1,
                payment_date=settlement_date,
                amount=sale.total_amount,
                commission=share,
            )
            for sale, share in zip(sales, shares, strict=True)
        ]
    )
    return settlement


# ── Mesa de ajustes (fase 3) ─────────────────────────────────────────────────

_OPEN = TerminalSettlementAdjustment.Status.OPEN
_RESOLVED = TerminalSettlementAdjustment.Status.RESOLVED
_DISMISSED = TerminalSettlementAdjustment.Status.DISMISSED
_LATE = TerminalSettlementAdjustment.Kind.LATE_PAYOUT
_REVERSED = TerminalSettlementAdjustment.Kind.REVERSED_SALE


def detect_adjustments(provider: PaymentTerminalProvider) -> None:
    """Abre las incidencias de abonos confirmados y cierra las que ya no aplican.

    - Pago tardío: pago con el ID de un abono confirmado que no está en él (``is_late``).
      Se resuelve sola cuando el pago entra al abono (reabierto y recalculado).
    - Venta anulada tras abonar: pago de un abono confirmado cuya venta ya no está
      completada. Se descarta sola si el pago deja el abono (reabierto o anulado).
    """
    now = timezone.now()
    confirmed = {
        s.external_id: s
        for s in TerminalSettlement.objects.filter(
            provider=provider, status=_CONFIRMED, source=TerminalSettlement.Source.AUTO
        ).exclude(external_id="")
    }
    late = TerminalSalePayout.objects.filter(
        sale__provider=provider, is_late=True, external_id__in=list(confirmed)
    )
    for payout in late:
        _open_adjustment(payout, _LATE, confirmed[payout.external_id])

    reversed_payouts = (
        TerminalSalePayout.objects.filter(sale__provider=provider, settlement__status=_CONFIRMED)
        .exclude(sale__status=TerminalSale.Status.COMPLETED)
        .select_related("settlement")
    )
    for payout in reversed_payouts:
        _open_adjustment(payout, _REVERSED, payout.settlement)

    open_adjustments = TerminalSettlementAdjustment.objects.filter(provider=provider, status=_OPEN)
    open_adjustments.filter(kind=_LATE, payout__is_late=False).update(
        status=_RESOLVED,
        resolved_at=now,
        notes="El pago entró al abono al reabrirlo y recalcularlo.",
        updated_at=now,
    )
    stale_reversed = open_adjustments.filter(kind=_REVERSED).filter(
        ~Q(payout__settlement=F("settlement"))
        | ~Q(settlement__status=_CONFIRMED)
        | Q(payout__sale__status=TerminalSale.Status.COMPLETED)
    )
    stale_reversed.update(
        status=_DISMISSED,
        resolved_at=now,
        notes="La venta ya no está en el abono confirmado.",
        updated_at=now,
    )


def _open_adjustment(payout: TerminalSalePayout, kind: str, settlement: TerminalSettlement):
    adjustment, created = TerminalSettlementAdjustment.objects.get_or_create(
        payout=payout,
        kind=kind,
        defaults={
            "provider_id": settlement.provider_id,
            "settlement": settlement,
            "amount": payout.amount,
        },
    )
    # Resuelta antes y vuelve a ocurrir (p. ej. el abono se reconfirmó sin el pago): se reabre.
    # Una descartada a mano sigue descartada.
    if not created and adjustment.status == _RESOLVED and adjustment.journal_entry_id is None:
        adjustment.status = _OPEN
        adjustment.settlement = settlement
        adjustment.amount = payout.amount
        adjustment.resolved_at = None
        adjustment.resolved_by = None
        adjustment.save()


def _undo_posting(settlement: TerminalSettlement, user, reason: str) -> None:
    """Anula el movimiento y revierte el asiento de un abono confirmado."""
    from accounting.services import JournalEntryService
    from tax.services import validate_period_open

    from .services import TreasuryService

    if settlement.movement_id:
        TreasuryService.annul_movement(
            settlement.movement, user=user, reason=reason, from_owner=True
        )
    if settlement.journal_entry_id:
        validate_period_open(timezone.localdate(), action="revertir el asiento del abono")
        JournalEntryService.reverse_entry(
            settlement.journal_entry, description=reason, allow_automatic=True
        )


def _assert_no_resolved_adjustments(settlement: TerminalSettlement) -> None:
    if (
        TerminalSettlementAdjustment.objects.filter(
            Q(settlement=settlement) | Q(applied_settlement=settlement), status=_RESOLVED
        )
        .exclude(journal_entry__isnull=True)
        .exists()
    ):
        raise ValidationError(
            "El abono tiene ajustes por ventas anuladas ya contabilizados: "
            "no se puede reabrir ni anular."
        )


def _close_open_adjustments(settlement: TerminalSettlement, user, note: str) -> None:
    now = timezone.now()
    TerminalSettlementAdjustment.objects.filter(settlement=settlement, status=_OPEN).update(
        status=_DISMISSED, resolved_at=now, resolved_by=user, notes=note, updated_at=now
    )


@transaction.atomic
def reopen_settlement(settlement: TerminalSettlement, user, reason: str):
    """Reabre un abono confirmado: revierte asiento y movimiento y lo deja en borrador.

    Un automático se recalcula en el acto con lo que TUU informa (incorpora los pagos
    tardíos y suelta las ventas anuladas). Luego se confirma de nuevo.
    """
    settlement = _lock(settlement)
    if settlement.status != _CONFIRMED:
        raise ValidationError("Solo se puede reabrir un abono confirmado.")
    if not reason.strip():
        raise ValidationError("Indique el motivo para reabrir el abono.")
    movement = settlement.movement
    if movement is not None and (movement.reconciliation_match_id or movement.is_reconciled):
        raise ValidationError(
            "El ingreso del abono está conciliado con la cartola: "
            "deshaga esa conciliación antes de reabrirlo."
        )
    _assert_not_invoiced(settlement)
    _assert_no_resolved_adjustments(settlement)
    _undo_posting(settlement, user, f"Reapertura de {settlement.display_id}: {reason}")
    settlement.status = _DRAFT
    settlement.journal_entry = None
    settlement.movement = None
    settlement.payment_method = None
    settlement.confirmed_at = None
    settlement.confirmed_by = None
    settlement.notes = "\n".join(filter(None, [settlement.notes, f"Reabierto: {reason}"]))
    settlement.save()
    if settlement.source == TerminalSettlement.Source.AUTO:
        rebuild_settlements(settlement.provider)
    else:
        detect_adjustments(settlement.provider)
    return TerminalSettlement.objects.filter(pk=settlement.pk).first() or settlement


def _lock_adjustment(adjustment: TerminalSettlementAdjustment) -> TerminalSettlementAdjustment:
    return (
        TerminalSettlementAdjustment.objects.select_for_update()
        .select_related("provider", "settlement", "payout")
        .get(pk=adjustment.pk)
    )


@transaction.atomic
def resolve_reversed_sale(
    adjustment: TerminalSettlementAdjustment,
    user,
    applied_settlement: TerminalSettlement,
    amount: Decimal | None = None,
    notes: str = "",
) -> TerminalSettlementAdjustment:
    """TUU descontó una venta anulada de un depósito posterior: Debe CxC del terminal /
    Haber banco por lo descontado, y un egreso del banco que se concilia junto al ingreso
    de ese abono."""
    from accounting.glosa_builder import GlosaBuilder, Roles
    from accounting.models import JournalEntry, JournalItem
    from accounting.services import JournalEntryService
    from tax.services import validate_period_open

    from .models import TreasuryMovement

    adjustment = _lock_adjustment(adjustment)
    if adjustment.status != _OPEN:
        raise ValidationError("El ajuste ya está cerrado.")
    if adjustment.kind != _REVERSED:
        raise ValidationError("Un pago tardío se resuelve reabriendo el abono, no descontándolo.")
    applied = _lock(applied_settlement)
    if applied.provider_id != adjustment.provider_id:
        raise ValidationError("El abono del descuento debe ser del mismo proveedor.")
    if applied.status != _CONFIRMED or applied.payment_method is None:
        raise ValidationError("El descuento se aplica sobre un abono confirmado.")
    amount = adjustment.amount if amount is None else Decimal(amount)
    if amount <= 0:
        raise ValidationError("El monto descontado debe ser positivo.")
    receivable = adjustment.provider.receivable_account
    if receivable is None:
        raise ValidationError(
            "El proveedor no tiene configurada la cuenta por cobrar del terminal."
        )
    bank = applied.payment_method.treasury_account
    validate_period_open(applied.settlement_date, action="registrar el descuento")

    doc_ref = adjustment.display_id
    entry = JournalEntry.objects.create(
        date=applied.settlement_date,
        description=(
            f"Descuento de venta anulada {adjustment.payout.sale.display_id} "
            f"en {applied.display_id} ({adjustment.provider.name})"
        ),
        reference=doc_ref,
        status=JournalEntry.State.DRAFT,
    )
    JournalItem.objects.create(
        entry=entry,
        account=receivable,
        debit=amount,
        credit=0,
        label=GlosaBuilder.item(Roles.CXC, "Venta anulada", doc_ref),
    )
    JournalItem.objects.create(
        entry=entry,
        account=bank.account,
        debit=0,
        credit=amount,
        label=GlosaBuilder.item(Roles.BANCO, "Descuento TC", doc_ref),
    )
    JournalEntryService.post_entry(entry)
    movement = TreasuryMovement.objects.create(
        movement_type=TreasuryMovement.Type.OUTBOUND,
        payment_method=TreasuryMovement.Method.TRANSFER,
        amount=amount,
        date=applied.settlement_date,
        from_account=bank,
        payment_method_new=applied.payment_method,
        contact=adjustment.provider.supplier,
        reference=doc_ref,
        transaction_number=applied.external_id or None,
        notes=f"Venta anulada descontada por {adjustment.provider.name} en {applied.display_id}",
        created_by=user,
        is_reconciled=False,
    )
    adjustment.status = _RESOLVED
    adjustment.applied_settlement = applied
    adjustment.applied_amount = amount
    adjustment.journal_entry = entry
    adjustment.movement = movement
    adjustment.resolved_at = timezone.now()
    adjustment.resolved_by = user
    if notes:
        adjustment.notes = notes
    adjustment.save()
    return adjustment


@transaction.atomic
def dismiss_adjustment(
    adjustment: TerminalSettlementAdjustment, user, notes: str
) -> TerminalSettlementAdjustment:
    """Cierra una incidencia sin contabilidad, con el motivo."""
    adjustment = _lock_adjustment(adjustment)
    if adjustment.status != _OPEN:
        raise ValidationError("El ajuste ya está cerrado.")
    if not notes.strip():
        raise ValidationError("Indique por qué se descarta el ajuste.")
    adjustment.status = _DISMISSED
    adjustment.notes = notes
    adjustment.resolved_at = timezone.now()
    adjustment.resolved_by = user
    adjustment.save()
    return adjustment


# ── Factura mensual de comisiones (fase 4) ──────────────────────────────────


def invoiceable_settlements(provider: PaymentTerminalProvider, year: int, month: int):
    """Abonos confirmados y sin factura cuyo depósito cae en el mes (mes por fecha de abono)."""
    return TerminalSettlement.objects.filter(
        provider=provider,
        status=_CONFIRMED,
        supplier_invoice__isnull=True,
        settlement_date__year=year,
        settlement_date__month=month,
    ).order_by("settlement_date", "id")


def invoice_preview(provider: PaymentTerminalProvider, year: int, month: int) -> dict:
    """Totales del mes para cuadrar contra el DTE de comisiones."""
    from django.db.models import Count, Sum

    totals = invoiceable_settlements(provider, year, month).aggregate(
        count=Count("id"),
        commission=Sum("commission_amount"),
        commission_net=Sum("commission_net"),
        commission_vat=Sum("commission_vat"),
    )
    return {
        "count": totals["count"],
        "commission": totals["commission"] or ZERO,
        "commission_net": totals["commission_net"] or ZERO,
        "commission_vat": totals["commission_vat"] or ZERO,
    }


def _invoice_accounts(provider: PaymentTerminalProvider):
    from accounting.models import AccountingSettings

    settings = AccountingSettings.get_solo()
    payable = settings.default_payable_account if settings else None
    if not provider.supplier_id:
        raise ValidationError(f"El proveedor {provider.name} no tiene contacto proveedor.")
    if not provider.commission_product_id:
        raise ValidationError(
            f"El proveedor {provider.name} no tiene un 'Producto de Comisión' configurado."
        )
    if not provider.commission_expense_account_id:
        raise ValidationError(
            f"El proveedor {provider.name} no tiene la cuenta puente de comisión configurada."
        )
    if payable is None:
        raise ValidationError("Configure la cuenta por pagar por defecto en contabilidad.")
    if provider.commission_product.get_expense_account is None:
        raise ValidationError(
            "El producto de comisión no tiene cuenta de gasto: configúrela en su categoría."
        )
    return provider.commission_expense_account, payable


def _receive_commission(order, receipt_date) -> None:
    """La comisión es un servicio: se recibe en el acto para llevar el neto a gasto."""
    from inventory.models import Warehouse
    from purchasing.services import PurchasingService

    warehouse = order.warehouse or Warehouse.objects.order_by("id").first()
    if warehouse is None:
        raise ValidationError("No hay bodega para registrar la recepción de la comisión.")
    PurchasingService.receive_order(order, warehouse, receipt_date=receipt_date)


@transaction.atomic
def create_commission_invoice(
    provider: PaymentTerminalProvider,
    year: int,
    month: int,
    *,
    number: str,
    invoice_date: date,
    total_net: Decimal,
    total_tax: Decimal,
    user,
    document_attachment=None,
):
    """Registra el DTE mensual de comisiones y cancela la cuenta puente de sus abonos.

    El DTE manda: la factura lleva el neto y el IVA que trae el documento. La puente
    tiene Σ comisiones con IVA que TUU descontó en los abonos del mes; se cancela contra
    el proveedor por ese monto. Si el DTE no calza, la diferencia queda como saldo con
    el proveedor (por pagar si el DTE es mayor). La orden de compra se recibe en el acto
    para que el neto llegue a la cuenta de gasto del producto de comisión.
    """
    from accounting.glosa_builder import GlosaBuilder, Roles
    from accounting.models import JournalEntry
    from accounting.services import JournalEntryService
    from billing.services import BillingService
    from purchasing.models import PurchaseLine, PurchaseOrder
    from purchasing.services import PurchaseOrderService

    total_net, total_tax = _dec(total_net), _dec(total_tax)
    if total_net <= ZERO or total_tax < ZERO:
        raise ValidationError("Ingrese el neto y el IVA del DTE.")
    bridge, payable = _invoice_accounts(provider)
    settlements = list(invoiceable_settlements(provider, year, month).select_for_update())
    if not settlements:
        raise ValidationError("No hay abonos confirmados sin facturar en ese mes.")
    commission = sum((s.commission_amount for s in settlements), ZERO)

    supplier = provider.supplier
    product = provider.commission_product
    order = PurchaseOrder.objects.create(
        supplier=supplier,
        date=invoice_date,
        notes=f"Comisiones {provider.name} {month:02d}/{year}",
        payment_method=PurchaseOrder.PaymentMethod.CREDIT,
    )
    tax_rate = (total_tax * 100 / total_net).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    PurchaseLine.objects.create(
        order=order,
        product=product,
        quantity=1,
        unit_cost=total_net,
        tax_rate=tax_rate,
        uom=product.uom,
    )
    PurchaseOrderService().confirm(order, user=user)
    order.refresh_from_db()
    if order.total_tax != total_tax:
        raise ValidationError(
            f"El IVA del DTE (${total_tax}) no corresponde a una tasa sobre el neto "
            f"(${order.total_tax} al {tax_rate} %). Revise los montos."
        )
    _receive_commission(order, invoice_date)
    invoice = BillingService.create_purchase_bill(
        order,
        supplier_invoice_number=number,
        date=invoice_date,
        document_attachment=document_attachment,
    )

    doc_ref = invoice.display_id
    entry = JournalEntryService.create_entry(
        {
            "date": invoice_date,
            "description": GlosaBuilder.build(
                GlosaBuilder.TRASPASO_CONCILIACION, doc_ref, provider.name, commission
            ),
            "reference": f"COM-TERM-{invoice.id}",
            "status": JournalEntry.State.DRAFT,
            "is_manual": False,
            "source_content_type": invoice_content_type(),
            "source_object_id": invoice.id,
        },
        [
            {
                "account": payable,
                "debit": commission,
                "credit": ZERO,
                "partner": supplier,
                "partner_name": supplier.name,
                "label": GlosaBuilder.item(Roles.CXP, "Comisiones descontadas", doc_ref),
            },
            {
                "account": bridge,
                "debit": ZERO,
                "credit": commission,
                "label": GlosaBuilder.item(Roles.COMISION, "Puente", doc_ref),
            },
        ],
    )
    JournalEntryService.post_entry(entry)
    TerminalSettlement.objects.filter(pk__in=[s.pk for s in settlements]).update(
        supplier_invoice=invoice, invoice_entry=entry, updated_at=timezone.now()
    )
    return invoice


def commission_dte_from_rcv(provider: PaymentTerminalProvider, fiscal_match_id: int):
    """Documento del RCV elegido para la factura de comisiones: (grupo de cuadre, documento).

    Debe ser una factura afecta de compra, sin factura del ERP asignada, del proveedor del
    terminal. Folio, fecha, neto e IVA se toman de él: no se tipean.
    """
    from accounting.integrations.rcv_normalizer import normalize_rut
    from accounting.models import RCVImport
    from tax.models import FiscalMatch

    match = FiscalMatch.objects.filter(pk=fiscal_match_id, invoice__isnull=True).first()
    doc = (
        match.rcv_documents.filter(direction=RCVImport.Direction.PURCHASES).order_by("id").first()
        if match
        else None
    )
    if doc is None:
        raise ValidationError("Seleccione un documento de compra del RCV que aún no esté asignado.")
    if doc.dte_type != _AFFECTED_INVOICE_DTE:
        raise ValidationError("El documento del RCV debe ser una factura afecta (tipo 33).")
    supplier_rut = normalize_rut(provider.supplier.tax_id or "")
    if supplier_rut and normalize_rut(doc.counterparty_rut) != supplier_rut:
        raise ValidationError(
            f"El documento del RCV es de {doc.counterparty_name or doc.counterparty_rut}, "
            f"no de {provider.supplier.name}."
        )
    if doc.exempt_amount:
        raise ValidationError(
            "El documento del RCV tiene monto exento: no es una factura de comisiones."
        )
    return match, doc


@transaction.atomic
def create_commission_invoice_from_request(data: dict, user) -> dict:
    """Crea la factura con el documento del RCV elegido, lo vincula y resume el cuadre."""
    from tax.fiscal_match import services as match_services

    provider = data["provider"]
    match, doc = commission_dte_from_rcv(provider, data["fiscal_match_id"])
    invoice = create_commission_invoice(
        provider,
        data["year"],
        data["month"],
        number=str(doc.folio),
        invoice_date=doc.issue_date,
        total_net=doc.net_amount,
        total_tax=doc.vat_amount,
        user=user,
        document_attachment=data.get("document_attachment"),
    )
    match_services.apply_changes(match, [{"op": "link", "part": "erp", "id": invoice.id}])
    settlements = TerminalSettlement.objects.filter(supplier_invoice=invoice)
    commission = sum(settlements.values_list("commission_amount", flat=True), ZERO)
    return {
        "invoice_id": invoice.id,
        "number": invoice.number,
        "settlements": settlements.count(),
        "commission": str(commission),
        "difference": str(invoice.total - commission),
    }


def invoice_content_type():
    from django.contrib.contenttypes.models import ContentType

    from billing.models import Invoice

    return ContentType.objects.get_for_model(Invoice)


def release_commission_invoice(invoice, user=None, reason: str = "") -> None:
    """Al anular la factura de comisiones: anula la recepción automática de su orden,
    revierte la cancelación de la puente y suelta sus abonos, que vuelven a poder
    facturarse. No hace nada con otras facturas."""
    from accounting.models import JournalEntry
    from accounting.services import JournalEntryService
    from purchasing.models import PurchaseReceipt
    from purchasing.services import PurchasingService

    rows = list(
        TerminalSettlement.objects.filter(supplier_invoice=invoice).values_list(
            "pk", "invoice_entry"
        )
    )
    if not rows:
        return
    if invoice.purchase_order_id:
        receipts = invoice.purchase_order.receipts.filter(status=PurchaseReceipt.Status.CONFIRMED)
        for receipt in receipts:
            PurchasingService.annul_receipt(receipt, user=user, reason=reason)
    for entry in JournalEntry.objects.filter(pk__in={e for _, e in rows if e}):
        JournalEntryService.reverse_entry(
            entry,
            description=f"Anulación de la factura de comisiones {invoice.number}",
            allow_automatic=True,
        )
    TerminalSettlement.objects.filter(pk__in=[pk for pk, _ in rows]).update(
        supplier_invoice=None, invoice_entry=None, updated_at=timezone.now()
    )


def _assert_not_invoiced(settlement: TerminalSettlement) -> None:
    if settlement.supplier_invoice_id:
        raise ValidationError(
            "El abono ya está en una factura de comisiones: anule esa factura antes."
        )
