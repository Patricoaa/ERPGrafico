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
