"""Correcciones del ciclo de suscripción previas al contrato propio (ADR-0215, Task 0.3)."""

from datetime import date
from decimal import Decimal
from unittest import mock

import pytest

from contacts.models import Contact
from inventory.models import Product, ProductCategory, Subscription
from inventory.subscription_service import SubscriptionService
from purchasing import tasks as purchasing_tasks
from purchasing.models import PurchaseOrder


@pytest.fixture
def supplier(db):
    return Contact.objects.create(name="Proveedor ciclo", tax_id="55555555-5")


@pytest.fixture
def product(db):
    category = ProductCategory.objects.create(name="Suscripciones ciclo", prefix="CIC")
    return Product.objects.create(
        name="Arriendo bodega",
        category=category,
        product_type=Product.Type.SUBSCRIPTION,
        recurrence_period=Product.RecurrencePeriod.MONTHLY,
        subscription_amount=Decimal("100000"),
    )


def _subscription(product, supplier, **overrides):
    data = {
        "product": product,
        "supplier": supplier,
        "start_date": date(2026, 1, 1),
        "next_payment_date": date(2026, 1, 1),
        "amount": Decimal("100000"),
        "status": Subscription.Status.ACTIVE,
        "recurrence_period": Product.RecurrencePeriod.MONTHLY,
    }
    data.update(overrides)
    return Subscription.objects.create(**data)


def test_next_date_uses_the_subscription_period(product, supplier):
    """El período de la suscripción manda, no el del producto."""
    sub = _subscription(product, supplier, recurrence_period=Product.RecurrencePeriod.QUARTERLY)

    assert SubscriptionService.calculate_next_payment_date(sub) == date(2026, 4, 1)


def test_product_amount_change_keeps_a_contract_own_amount(product, supplier):
    following = _subscription(product, supplier)
    own = _subscription(product, supplier, amount=Decimal("80000"))

    product.subscription_amount = Decimal("120000")
    product.save()

    following.refresh_from_db()
    own.refresh_from_db()
    assert following.amount == Decimal("120000")
    assert own.amount == Decimal("80000")


def _order_for(sub, period):
    return PurchaseOrder.objects.create(
        supplier=sub.supplier,
        notes=f"[METADATA] subscription_id={sub.id}, period_date={period.isoformat()}",
    )


def test_paying_the_due_period_advances_once(product, supplier):
    sub = _subscription(product, supplier)
    order = _order_for(sub, date(2026, 1, 1))

    order.on_fully_paid()
    order.on_fully_paid()  # el mismo pago notificado dos veces

    sub.refresh_from_db()
    assert sub.next_payment_date == date(2026, 2, 1)


def test_paying_a_past_period_does_not_advance(product, supplier):
    sub = _subscription(product, supplier, next_payment_date=date(2026, 3, 1))

    _order_for(sub, date(2026, 1, 1)).on_fully_paid()

    sub.refresh_from_db()
    assert sub.next_payment_date == date(2026, 3, 1)


def test_generated_order_line_uses_the_default_vat_rate(product, supplier):
    """La OC del período no fuerza IVA 0: la línea toma la tasa por defecto, como una manual."""
    _subscription(product, supplier, next_payment_date=date.today())

    with mock.patch.object(purchasing_tasks, "WritePurchaseOrderSerializer") as ser:
        ser.return_value.is_valid.return_value = False
        purchasing_tasks.generate_subscription_orders()

    (line,) = ser.call_args.kwargs["data"]["lines"]
    assert "tax_rate" not in line
