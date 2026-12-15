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
from django.db.models import Prefetch, Q
from django.utils import timezone

from accounting.utils import get_default_vat_rate

from .integrations.tuu_normalizer import _NO_SETTLEMENT, split_vat
from .models import (
    PaymentTerminalProvider,
    TerminalSale,
    TerminalSalePayout,
    TerminalSettlement,
    TerminalSyncRunSale,
)

ZERO = Decimal("0")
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
                # Quedó sin pagos (ventas anuladas o ID cambiado): nunca se confirmó, se elimina.
                TerminalSalePayout.objects.filter(settlement=settlement).update(settlement=None)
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
    return touched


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
    from .services import TreasuryService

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
        if settlement.movement_id:
            TreasuryService.annul_movement(
                settlement.movement,
                user=user,
                reason=f"Anulación de {settlement.display_id}: {reason}",
                from_owner=True,
            )
        if settlement.journal_entry_id:
            from accounting.services import JournalEntryService
            from tax.services import validate_period_open

            validate_period_open(timezone.localdate(), action="anular el abono")
            JournalEntryService.reverse_entry(
                settlement.journal_entry,
                description=f"Anulación {settlement.display_id}",
                allow_automatic=True,
            )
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
