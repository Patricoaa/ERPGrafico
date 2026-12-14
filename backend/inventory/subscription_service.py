"""Contrato recurrente (`Subscription`, ADR-0215): alta, cambios, estados y calendario.

El calendario usa solo datos del contrato. `next_period_date` es la fecha de la próxima
OC sin generar; avanza cuando la OC se genera (`purchasing.subscription_orders`), no
cuando se paga.
"""

from __future__ import annotations

from calendar import monthrange
from datetime import date, timedelta
from decimal import Decimal

from dateutil.relativedelta import relativedelta
from django.core.exceptions import ValidationError
from django.db import transaction
from django.db.models import Max
from django.utils import timezone

from .models import Product, Subscription
from .product_traits import is_service

Period = Subscription.RecurrencePeriod
DayType = Subscription.PaymentDayType

PERIOD_DELTA = {
    Period.WEEKLY: relativedelta(weeks=1),
    Period.MONTHLY: relativedelta(months=1),
    Period.QUARTERLY: relativedelta(months=3),
    Period.SEMIANNUAL: relativedelta(months=6),
    Period.ANNUAL: relativedelta(years=1),
}

# Días de anticipación con que se genera la OC de un período.
ORDER_LEAD_DAYS = 7

# Campos que el alta y la edición aceptan (el resto lo maneja el servicio).
EDITABLE = (
    "supplier",
    "amount",
    "is_variable_amount",
    "currency",
    "recurrence_period",
    "payment_day_type",
    "payment_day",
    "payment_interval_days",
    "renewal_notice_days",
    "default_invoice_type",
    "end_date",
    "notes",
)
# Cambian el calendario: tras editarlos se recalcula la próxima fecha.
SCHEDULE_FIELDS = {"recurrence_period", "payment_day_type", "payment_day", "payment_interval_days"}


def _on_day(d: date, day: int) -> date:
    """El día `day` del mes de `d`, o el último si el mes es más corto."""
    return d.replace(day=min(day, monthrange(d.year, d.month)[1]))


class SubscriptionService:
    # ─── Calendario ─────────────────────────────────────────────────────────

    @staticmethod
    def next_due_date(sub: Subscription, from_date: date) -> date:
        """La fecha de la OC siguiente a `from_date`. Siempre posterior a `from_date`."""
        if sub.payment_day_type == DayType.INTERVAL and sub.payment_interval_days:
            return from_date + timedelta(days=sub.payment_interval_days)
        candidate = from_date + PERIOD_DELTA.get(
            sub.recurrence_period, PERIOD_DELTA[Period.MONTHLY]
        )
        if sub.payment_day_type == DayType.FIXED_DAY and sub.payment_day:
            if sub.recurrence_period != Period.WEEKLY:
                candidate = _on_day(candidate, sub.payment_day)
        if candidate <= from_date:  # nunca devuelve la misma fecha (evita bucles)
            candidate = from_date + PERIOD_DELTA.get(
                sub.recurrence_period, PERIOD_DELTA[Period.MONTHLY]
            )
        return candidate

    @staticmethod
    def first_due_date(sub: Subscription) -> date:
        """Primera OC de un contrato nuevo: su inicio, o el primer día de pago desde el inicio."""
        start = sub.start_date
        if (
            sub.payment_day_type == DayType.FIXED_DAY
            and sub.payment_day
            and sub.recurrence_period != Period.WEEKLY
        ):
            candidate = _on_day(start, sub.payment_day)
            return (
                candidate
                if candidate >= start
                else _on_day(start + relativedelta(months=1), sub.payment_day)
            )
        return start

    @staticmethod
    def periods_due(sub: Subscription, until: date, limit: int = 24) -> list[date]:
        """Fechas sin OC hasta `until` (incluidas las atrasadas), sin pasar del fin del contrato."""
        periods: list[date] = []
        current = sub.next_period_date
        while current and current <= until and len(periods) < limit:
            if sub.end_date and current > sub.end_date:
                break
            periods.append(current)
            current = SubscriptionService.next_due_date(sub, current)
        return periods

    @staticmethod
    def next_order_date(sub: Subscription, today: date) -> date | None:
        """Cuándo se genera sola la próxima OC; `None` si el contrato ya no genera."""
        period = sub.next_period_date
        if sub.status != Subscription.Status.ACTIVE or period is None:
            return None
        if sub.end_date and period > sub.end_date:
            return None
        return max(period - timedelta(days=ORDER_LEAD_DAYS), today)

    @staticmethod
    def _realign(sub: Subscription) -> None:
        """Tras cambiar el calendario: próxima fecha por la regla nueva, sin repetir períodos."""
        last = sub.purchase_orders.aggregate(last=Max("subscription_period"))["last"]
        if last is None:
            sub.next_period_date = SubscriptionService.first_due_date(sub)
            return
        candidate = SubscriptionService.next_due_date(sub, last)
        sub.next_period_date = candidate

    # ─── Alta y edición ─────────────────────────────────────────────────────

    @staticmethod
    def _validate(sub: Subscription) -> None:
        errors = {}
        if not is_service(sub.product):
            errors["product"] = "Solo un servicio puede tener una suscripción."
        elif not sub.product.can_be_purchased:
            errors["product"] = "El servicio debe poder comprarse."
        if sub.amount is None or sub.amount < 0:
            errors["amount"] = "Indique el monto neto (0 si es variable)."
        if sub.payment_day_type == DayType.FIXED_DAY and not sub.payment_day:
            errors["payment_day"] = "Indique el día de pago."
        if sub.payment_day_type == DayType.INTERVAL and not sub.payment_interval_days:
            errors["payment_interval_days"] = "Indique cada cuántos días."
        if sub.end_date and sub.end_date < sub.start_date:
            errors["end_date"] = "El fin no puede ser anterior al inicio."
        if errors:
            raise ValidationError(errors)

    @staticmethod
    @transaction.atomic
    def create(*, product: Product, start_date: date, **fields) -> Subscription:
        """Contrato nuevo, activo; la primera OC sale en su primera fecha de pago."""
        data = {k: v for k, v in fields.items() if k in EDITABLE}
        data.setdefault("amount", Decimal("0"))
        sub = Subscription(product=product, start_date=start_date, **data)
        SubscriptionService._validate(sub)
        sub.next_period_date = SubscriptionService.first_due_date(sub)
        sub.save()
        return sub

    @staticmethod
    @transaction.atomic
    def create_covered(
        *, product: Product, supplier, start_date: date, amount: Decimal, currency: str, note: str
    ) -> Subscription:
        """Contrato cuyo primer período ya cubre una OC existente (la recepción que lo inicia).

        Nace mensual y con monto fijo; el calendario se ajusta luego en el contrato.
        """
        sub = Subscription(
            product=product,
            supplier=supplier,
            start_date=start_date,
            amount=amount,
            currency=currency,
            notes=note,
            recurrence_period=Period.MONTHLY,
        )
        SubscriptionService._validate(sub)
        sub.next_period_date = SubscriptionService.next_due_date(sub, start_date)
        sub.save()
        return sub

    @staticmethod
    @transaction.atomic
    def update(sub: Subscription, **changes) -> Subscription:
        """Los cambios de monto o calendario rigen desde el próximo período sin generar."""
        if sub.status in (Subscription.Status.CANCELLED, Subscription.Status.EXPIRED):
            raise ValidationError("Una suscripción cancelada o vencida no se edita.")
        changed = set()
        for field, value in changes.items():
            if field in EDITABLE and getattr(sub, field) != value:
                setattr(sub, field, value)
                changed.add(field)
        if not changed:
            return sub
        SubscriptionService._validate(sub)
        if changed & SCHEDULE_FIELDS:
            SubscriptionService._realign(sub)
        if "end_date" in changed:
            sub.renewal_notified_on = None
        sub.save()
        return sub

    # ─── Estados ────────────────────────────────────────────────────────────

    @staticmethod
    def pause(sub: Subscription) -> Subscription:
        if sub.status != Subscription.Status.ACTIVE:
            raise ValidationError("Solo se pueden pausar suscripciones activas")
        sub.status = Subscription.Status.PAUSED
        sub.save(update_fields=["status", "updated_at"])
        return sub

    @staticmethod
    def resume(sub: Subscription, today: date | None = None) -> Subscription:
        """Retoma desde el primer período que no haya pasado: los pausados no se generan."""
        if sub.status != Subscription.Status.PAUSED:
            raise ValidationError("Solo se pueden reanudar suscripciones pausadas")
        today = today or timezone.localdate()
        while sub.next_period_date and sub.next_period_date < today:
            sub.next_period_date = SubscriptionService.next_due_date(sub, sub.next_period_date)
        sub.status = Subscription.Status.ACTIVE
        sub.save(update_fields=["status", "next_period_date", "updated_at"])
        return sub

    @staticmethod
    def cancel(
        sub: Subscription, *, at_period_end: bool = False, today: date | None = None
    ) -> Subscription:
        """Hoy: cancelada ya. Al final del período: no genera más OC y vence sola."""
        if sub.status in (Subscription.Status.CANCELLED, Subscription.Status.EXPIRED):
            raise ValidationError("La suscripción ya terminó.")
        today = today or timezone.localdate()
        last_covered = sub.next_period_date and sub.next_period_date - timedelta(days=1)
        if at_period_end and last_covered and last_covered >= sub.start_date:
            sub.end_date = last_covered
            sub.save(update_fields=["end_date", "updated_at"])
            return sub
        sub.status = Subscription.Status.CANCELLED
        sub.end_date = today
        sub.save(update_fields=["status", "end_date", "updated_at"])
        return sub

    @staticmethod
    def expire_due(today: date) -> int:
        """Contratos cuyo fin ya pasó: pasan a Vencida."""
        return Subscription.objects.filter(
            status__in=[Subscription.Status.ACTIVE, Subscription.Status.PAUSED],
            end_date__lt=today,
        ).update(status=Subscription.Status.EXPIRED, updated_at=timezone.now())

    @staticmethod
    def ending_soon(today: date) -> list[Subscription]:
        """Activos cuyo fin entra en su ventana de aviso y aún no se avisó para esa fecha."""
        candidates = Subscription.objects.filter(
            status=Subscription.Status.ACTIVE, end_date__gte=today
        ).select_related("product", "supplier")
        return [
            sub
            for sub in candidates
            if sub.end_date - timedelta(days=sub.renewal_notice_days) <= today
            and sub.renewal_notified_on != sub.end_date
        ]
