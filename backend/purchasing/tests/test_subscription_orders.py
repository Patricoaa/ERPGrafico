"""Una OC por período de cada contrato (ADR-0215, fase 1)."""

from datetime import date
from decimal import Decimal
from unittest import mock

import pytest
from django.db import IntegrityError, transaction

from accounting.tests.test_posting_by_product_kind import accounts  # noqa: F401 — fixture
from contacts.models import Contact
from inventory.models import Location, Product, ProductCategory, Subscription, Warehouse
from inventory.subscription_service import SubscriptionService
from purchasing import subscription_orders
from purchasing.models import PurchaseOrder
from purchasing.subscription_orders import SubscriptionOrderService

TODAY = date(2026, 3, 15)


@pytest.fixture(autouse=True)
def quiet_workflow():
    """Las tareas del hub y las notificaciones no son parte de lo que se prueba."""
    with (
        mock.patch("workflow.services.WorkflowService.sync_hub_tasks"),
        mock.patch("workflow.services.WorkflowService.send_notification") as notify,
        mock.patch("workflow.services.WorkflowService.create_draft_purchase_order_task"),
    ):
        yield notify


@pytest.fixture
def warehouse(db):
    warehouse = Warehouse.objects.create(name="Bodega", code="B1")
    Location.objects.create(name="Principal", location_type="INTERNAL", warehouse=warehouse)
    Location.objects.create(name="Proveedores", location_type="VENDOR")
    return warehouse


@pytest.fixture
def service(accounts, warehouse):  # noqa: F811
    category = ProductCategory.objects.create(name="Contratos OC", prefix="COC")
    return Product.objects.create(
        name="Arriendo bodega",
        category=category,
        product_type=Product.Type.SERVICE,
        receiving_warehouse=warehouse,
    )


@pytest.fixture
def supplier(db):
    return Contact.objects.create(name="Arrendador", tax_id="33333333-3")


def _contract(service, supplier, **overrides):
    data = {
        "product": service,
        "supplier": supplier,
        "start_date": date(2026, 3, 1),
        "amount": Decimal("100000"),
        "recurrence_period": Subscription.RecurrencePeriod.MONTHLY,
    }
    data.update(overrides)
    return SubscriptionService.create(**data)


def test_one_order_per_period_linked_and_advanced(service, supplier):
    sub = _contract(service, supplier)

    result = SubscriptionOrderService.run(TODAY)

    (order,) = PurchaseOrder.objects.filter(subscription=sub)
    assert result.generated == [order.id]
    assert order.subscription_period == date(2026, 3, 1)
    assert order.status == PurchaseOrder.Status.CONFIRMED
    sub.refresh_from_db()
    assert sub.next_period_date == date(2026, 4, 1)


def test_amount_is_net_and_the_line_adds_vat(service, supplier):
    sub = _contract(service, supplier)

    SubscriptionOrderService.run(TODAY)

    order = PurchaseOrder.objects.get(subscription=sub)
    (line,) = order.lines.all()
    assert line.unit_cost == Decimal("100000")
    assert line.tax_rate == Decimal("19")
    assert order.total == Decimal("119000")


def test_a_second_run_does_not_duplicate(service, supplier):
    sub = _contract(service, supplier)

    SubscriptionOrderService.run(TODAY)
    SubscriptionOrderService.run(TODAY)

    assert PurchaseOrder.objects.filter(subscription=sub).count() == 1


def test_unpaid_periods_still_generate(service, supplier):
    """Sin pagar la OC de marzo, abril genera la suya igual: la deuda se ve, no se esconde."""
    sub = _contract(service, supplier)

    SubscriptionOrderService.run(TODAY)
    SubscriptionOrderService.run(date(2026, 4, 2))

    periods = sorted(
        PurchaseOrder.objects.filter(subscription=sub).values_list("subscription_period", flat=True)
    )
    assert periods == [date(2026, 3, 1), date(2026, 4, 1)]


def test_overdue_periods_are_all_generated(service, supplier):
    sub = _contract(service, supplier, start_date=date(2026, 1, 1))

    SubscriptionOrderService.run(TODAY)

    assert PurchaseOrder.objects.filter(subscription=sub).count() == 3
    sub.refresh_from_db()
    assert sub.next_period_date == date(2026, 4, 1)


def test_period_within_lead_days_is_generated_early(service, supplier):
    sub = _contract(service, supplier, start_date=date(2026, 3, 20))

    SubscriptionOrderService.run(TODAY)

    order = PurchaseOrder.objects.get(subscription=sub)
    assert order.date == TODAY
    assert order.receiving_status == PurchaseOrder.ReceivingStatus.PENDING


def test_receipt_is_dated_at_the_period_start(service, supplier):
    sub = _contract(service, supplier)

    result = SubscriptionOrderService.run(TODAY)

    order = PurchaseOrder.objects.get(subscription=sub)
    assert result.received == [order.id]
    assert order.receiving_status == PurchaseOrder.ReceivingStatus.RECEIVED
    assert order.receipts.get().receipt_date == date(2026, 3, 1)


def test_future_period_is_received_when_it_arrives(service, supplier):
    sub = _contract(service, supplier, start_date=date(2026, 3, 20))
    SubscriptionOrderService.run(TODAY)

    SubscriptionOrderService.run(date(2026, 3, 20))

    order = PurchaseOrder.objects.get(subscription=sub)
    assert order.receiving_status == PurchaseOrder.ReceivingStatus.RECEIVED


def test_variable_amount_leaves_a_draft_to_complete(service, supplier):
    sub = _contract(service, supplier, is_variable_amount=True, amount=Decimal("0"))

    result = SubscriptionOrderService.run(TODAY)

    order = PurchaseOrder.objects.get(subscription=sub)
    assert order.status == PurchaseOrder.Status.DRAFT
    assert result.received == []


@pytest.mark.parametrize("status", [Subscription.Status.PAUSED, Subscription.Status.CANCELLED])
def test_inactive_contracts_do_not_generate(service, supplier, status):
    sub = _contract(service, supplier)
    Subscription.objects.filter(pk=sub.pk).update(status=status)

    SubscriptionOrderService.run(TODAY)

    assert not PurchaseOrder.objects.filter(subscription=sub).exists()


def test_ended_contract_expires_and_stops(service, supplier):
    sub = _contract(service, supplier, start_date=date(2026, 1, 1), end_date=date(2026, 2, 28))

    result = SubscriptionOrderService.run(TODAY)

    sub.refresh_from_db()
    assert result.expired == 1
    assert sub.status == Subscription.Status.EXPIRED
    assert not PurchaseOrder.objects.filter(subscription=sub).exists()


def test_the_database_refuses_two_live_orders_for_one_period(service, supplier):
    sub = _contract(service, supplier)
    SubscriptionOrderService.run(TODAY)

    with pytest.raises(IntegrityError), transaction.atomic():
        PurchaseOrder.objects.create(
            supplier=supplier, subscription=sub, subscription_period=date(2026, 3, 1)
        )


def test_a_cancelled_order_frees_its_period(service, supplier):
    sub = _contract(service, supplier)
    SubscriptionOrderService.run(TODAY)
    PurchaseOrder.objects.filter(subscription=sub).update(status=PurchaseOrder.Status.CANCELLED)

    PurchaseOrder.objects.create(
        supplier=supplier, subscription=sub, subscription_period=date(2026, 3, 1)
    )

    assert PurchaseOrder.objects.filter(subscription=sub).count() == 2


def test_a_failing_contract_does_not_stop_the_others(service, supplier):
    broken = _contract(service, supplier)
    healthy = _contract(service, supplier, amount=Decimal("50000"))
    real = SubscriptionOrderService.generate_period

    def flaky(sub, period, **kwargs):
        if sub.pk == broken.pk:
            raise ValueError("sin bodega")
        return real(sub, period, **kwargs)

    with mock.patch.object(SubscriptionOrderService, "generate_period", side_effect=flaky):
        result = SubscriptionOrderService.run(TODAY)

    assert len(result.failed) == 1
    assert PurchaseOrder.objects.filter(subscription=healthy).count() == 1
    broken.refresh_from_db()
    assert broken.next_period_date == date(2026, 3, 1)


def test_run_is_capped(service, supplier):
    for _ in range(3):
        _contract(service, supplier)

    with mock.patch.object(subscription_orders, "MAX_SUBSCRIPTIONS_PER_RUN", 2):
        result = SubscriptionOrderService.run(TODAY)

    assert len(result.generated) == 2


def test_ending_contract_is_notified_once(service, supplier, quiet_workflow):
    _contract(service, supplier, start_date=date(2026, 4, 1), end_date=date(2026, 4, 10))

    first = SubscriptionOrderService.run(TODAY)
    second = SubscriptionOrderService.run(TODAY)

    assert (first.notified, second.notified) == (1, 0)
    ending = [
        c
        for c in quiet_workflow.call_args_list
        if c.kwargs["notification_type"] == "SUBSCRIPTION_ENDING"
    ]
    assert len(ending) == 1


def test_manual_receipt_starts_a_new_contract_per_line(service, supplier, warehouse):
    """Un servicio recibido con fecha de inicio inicia un contrato nuevo cada vez (ADR-0215)."""
    from purchasing.services import PurchasingService

    def receive(dates=None):
        order = PurchasingService.create_purchase_order(
            {
                "supplier": supplier,
                "warehouse": warehouse,
                "lines": [{"product": service, "quantity": 1, "unit_cost": Decimal("70000")}],
            }
        )
        PurchasingService.confirm_purchase(order)
        PurchasingService.receive_order(
            order, warehouse, receipt_date=date(2026, 3, 1), subscription_dates=dates
        )

    receive()  # sin fecha de inicio: una compra puntual, sin contrato
    assert not Subscription.objects.filter(product=service).exists()

    receive({str(service.id): "2026-03-01"})
    receive({str(service.id): "2026-03-01"})

    contracts = Subscription.objects.filter(product=service, supplier=supplier)
    assert contracts.count() == 2
    assert {c.next_period_date for c in contracts} == {date(2026, 4, 1)}


def test_generated_order_receipt_does_not_start_another_contract(service, supplier):
    sub = _contract(service, supplier)

    SubscriptionOrderService.run(TODAY)

    assert Subscription.objects.filter(product=service).count() == 1
    assert Subscription.objects.get() == sub
