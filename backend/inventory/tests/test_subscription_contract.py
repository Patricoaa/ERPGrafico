"""El contrato recurrente (ADR-0215, fase 1): alta, calendario, cambios y estados."""

from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from contacts.models import Contact
from inventory.models import Product, ProductCategory, Subscription
from inventory.subscription_service import SubscriptionService

Period = Subscription.RecurrencePeriod
DayType = Subscription.PaymentDayType


@pytest.fixture
def supplier(db):
    return Contact.objects.create(name="Proveedor contrato", tax_id="44444444-4")


@pytest.fixture
def service(db):
    category = ProductCategory.objects.create(name="Contratos", prefix="CON")
    return Product.objects.create(
        name="Arriendo bodega", category=category, product_type=Product.Type.SERVICE
    )


def _create(service, supplier, **overrides):
    data = {
        "product": service,
        "supplier": supplier,
        "start_date": date(2026, 1, 10),
        "amount": Decimal("100000"),
        "recurrence_period": Period.MONTHLY,
    }
    data.update(overrides)
    return SubscriptionService.create(**data)


def test_first_period_is_the_start_date(service, supplier):
    sub = _create(service, supplier)

    assert sub.status == Subscription.Status.ACTIVE
    assert sub.next_period_date == date(2026, 1, 10)


def test_fixed_day_moves_the_first_period_to_that_day(service, supplier):
    sub = _create(service, supplier, payment_day_type=DayType.FIXED_DAY, payment_day=5)

    assert sub.next_period_date == date(2026, 2, 5)


def test_fixed_day_past_month_end_uses_the_last_day(service, supplier):
    sub = _create(
        service,
        supplier,
        start_date=date(2026, 1, 31),
        payment_day_type=DayType.FIXED_DAY,
        payment_day=31,
    )

    assert SubscriptionService.next_due_date(sub, date(2026, 1, 31)) == date(2026, 2, 28)


@pytest.mark.parametrize(
    "period, expected",
    [
        (Period.WEEKLY, date(2026, 1, 17)),
        (Period.QUARTERLY, date(2026, 4, 10)),
        (Period.ANNUAL, date(2027, 1, 10)),
    ],
)
def test_next_date_follows_the_contract_period(service, supplier, period, expected):
    sub = _create(service, supplier, recurrence_period=period)

    assert SubscriptionService.next_due_date(sub, date(2026, 1, 10)) == expected


def test_interval_days(service, supplier):
    sub = _create(service, supplier, payment_day_type=DayType.INTERVAL, payment_interval_days=45)

    assert SubscriptionService.next_due_date(sub, date(2026, 1, 10)) == date(2026, 2, 24)


def test_periods_due_include_overdue_ones_and_stop_at_the_end(service, supplier):
    sub = _create(service, supplier, end_date=date(2026, 3, 31))

    assert SubscriptionService.periods_due(sub, until=date(2026, 6, 1)) == [
        date(2026, 1, 10),
        date(2026, 2, 10),
        date(2026, 3, 10),
    ]


def test_goods_cannot_have_a_contract(service, supplier):
    goods = Product.objects.create(
        name="Papel", category=service.category, product_type=Product.Type.STORABLE
    )

    with pytest.raises(ValidationError):
        _create(goods, supplier)


def test_fixed_day_requires_the_day(service, supplier):
    with pytest.raises(ValidationError):
        _create(service, supplier, payment_day_type=DayType.FIXED_DAY)


def test_two_contracts_for_the_same_service_and_supplier(service, supplier):
    """Dos bodegas al mismo arrendador: dos contratos, cada uno con su monto."""
    first = _create(service, supplier)
    second = _create(service, supplier, amount=Decimal("80000"))

    assert first.pk != second.pk
    assert Subscription.objects.filter(product=service, supplier=supplier).count() == 2


def test_amount_change_applies_from_the_next_period(service, supplier):
    sub = _create(service, supplier)

    SubscriptionService.update(sub, amount=Decimal("120000"))

    sub.refresh_from_db()
    assert sub.amount == Decimal("120000")
    assert sub.next_period_date == date(2026, 1, 10)


def test_product_changes_do_not_touch_contracts(service, supplier):
    sub = _create(service, supplier)

    service.name = "Arriendo bodega norte"
    service.save()

    sub.refresh_from_db()
    assert sub.amount == Decimal("100000")
    assert sub.recurrence_period == Period.MONTHLY


def test_resume_skips_the_paused_periods(service, supplier):
    sub = _create(service, supplier)
    SubscriptionService.pause(sub)

    SubscriptionService.resume(sub, today=date(2026, 4, 1))

    assert sub.status == Subscription.Status.ACTIVE
    assert sub.next_period_date == date(2026, 4, 10)


def test_cancel_at_period_end_keeps_it_active_until_then(service, supplier):
    sub = _create(service, supplier)
    sub.next_period_date = date(2026, 2, 10)  # enero ya tiene su OC

    SubscriptionService.cancel(sub, at_period_end=True)

    assert sub.status == Subscription.Status.ACTIVE
    assert sub.end_date == date(2026, 2, 9)
    assert SubscriptionService.periods_due(sub, until=date(2026, 6, 1)) == []


def test_cancel_at_period_end_before_any_period_cancels_now(service, supplier):
    sub = _create(service, supplier)

    SubscriptionService.cancel(sub, at_period_end=True, today=date(2026, 1, 5))

    assert sub.status == Subscription.Status.CANCELLED


def test_cancel_now(service, supplier):
    sub = _create(service, supplier)

    SubscriptionService.cancel(sub, today=date(2026, 2, 1))

    assert sub.status == Subscription.Status.CANCELLED
    assert sub.end_date == date(2026, 2, 1)
    with pytest.raises(ValidationError):
        SubscriptionService.update(sub, amount=Decimal("1"))


def test_expire_due(service, supplier):
    ended = _create(service, supplier, end_date=date(2026, 3, 31))
    open_ended = _create(service, supplier)

    assert SubscriptionService.expire_due(date(2026, 4, 1)) == 1

    ended.refresh_from_db()
    open_ended.refresh_from_db()
    assert ended.status == Subscription.Status.EXPIRED
    assert open_ended.status == Subscription.Status.ACTIVE


def test_ending_soon_once_per_end_date(service, supplier):
    sub = _create(service, supplier, end_date=date(2026, 6, 30), renewal_notice_days=30)

    assert SubscriptionService.ending_soon(date(2026, 5, 30)) == []
    assert SubscriptionService.ending_soon(date(2026, 5, 31)) == [sub]

    sub.renewal_notified_on = sub.end_date
    sub.save()
    assert SubscriptionService.ending_soon(date(2026, 6, 1)) == []

    SubscriptionService.update(sub, end_date=date(2026, 12, 31))
    sub.refresh_from_db()
    assert sub.renewal_notified_on is None


def test_next_order_date_is_the_lead_before_the_period(service, supplier):
    sub = _create(service, supplier)
    period = sub.next_period_date
    early = period - timedelta(days=30)

    assert SubscriptionService.next_order_date(sub, early) == period - timedelta(days=7)
    # Ya dentro del margen (o atrasada): sale en la próxima revisión, nunca en el pasado.
    assert SubscriptionService.next_order_date(sub, period) == period

    sub.end_date = period - timedelta(days=1)
    assert SubscriptionService.next_order_date(sub, early) is None

    sub.end_date = None
    sub.status = Subscription.Status.PAUSED
    assert SubscriptionService.next_order_date(sub, early) is None
