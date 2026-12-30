"""Entrega del checkout POS: inmediata, parcial, programada y con retiro (#994)."""

from datetime import date
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from billing.services import BillingService
from billing.tests.test_pos_checkout_documents import pos  # noqa: F401
from inventory.models import Location, StockMove, Warehouse
from sales.models import SaleDelivery, SaleLine, SaleOrder

D = Decimal
Status = SaleOrder.DeliveryStatus
LATER = date(2027, 1, 10)
pytestmark = pytest.mark.django_db


def _stocked(env, product, quantity=20):
    supplier, _ = Location.objects.get_or_create(
        location_type="SUPPLIER", defaults={"name": "Proveedor"}
    )
    StockMove.objects.create(
        product=product,
        source_location=supplier,
        destination_location=Location.objects.get(
            location_type="INTERNAL", warehouse=env["warehouse"]
        ),
        quantity=D(quantity),
    )
    return product


@pytest.fixture
def goods(env):
    """Producto físico con stock de sobra."""
    return _stocked(env, env["storable"])


@pytest.fixture
def sell(env, pos):  # noqa: F811
    """Vende una línea de 4 por producto y devuelve el pedido releído."""

    def _sell(products, delivery_type, immediate=None, delivery_date=LATER):
        order = SaleOrder.objects.create(customer=env["customer"], date=date(2026, 10, 1))
        lines = [
            SaleLine.objects.create(
                order=order,
                product=product,
                quantity=D("4"),
                unit_price=D("1000"),
                unit_price_gross=D("1190"),
                tax_rate=D("19"),
                uom=env["uom"],
            )
            for product in products
        ]
        order.recalculate_totals()
        BillingService._pos_checkout_internal(
            order_data={"id": order.id},
            dte_type="BOLETA",
            payment_method="CASH",
            payment_method_id=pos["cash"].id,
            pos_session_id=pos["session"].id,
            user=pos["user"],
            delivery_type=delivery_type,
            delivery_date=delivery_date,
            immediate_lines=immediate(lines) if immediate else None,
        )
        return SaleOrder.objects.get(pk=order.pk)

    return _sell


def _delivered(order):
    return [line.quantity_delivered for line in order.lines.order_by("id")]


def test_immediate_dispatches_everything_today(env, goods, sell):
    order = sell([goods, env["service"]], "IMMEDIATE")

    assert (order.delivery_status, _delivered(order)) == (Status.DELIVERED, [4, 4])
    delivery = order.deliveries.get()
    assert (delivery.warehouse, delivery.status) == (env["warehouse"], "CONFIRMED")
    assert delivery.delivery_date != LATER
    assert order.delivery_date is None


def test_scheduled_leaves_goods_pending(env, goods, sell):
    order = sell([goods, env["service"]], "SCHEDULED")

    assert (order.delivery_status, order.delivery_date) == (Status.PENDING, LATER)
    assert not order.deliveries.exists()


def test_scheduled_services_are_fulfilled_on_their_date(env, sell):
    order = sell([env["service"]], "SCHEDULED")

    assert (order.delivery_status, order.delivery_date) == (Status.DELIVERED, None)
    assert order.deliveries.get().delivery_date == LATER


def test_pickup_stays_pending_without_date(goods, sell):
    order = sell([goods], "PICKUP")

    assert (order.delivery_status, order.delivery_date) == (Status.PENDING, None)
    assert not order.deliveries.exists()


# Formas en que puede llegar la línea; el asistente del POS envía el id del producto.
@pytest.mark.parametrize(
    "item",
    [
        lambda line: {"line_id": line.product_id, "quantity": "1", "uom": line.uom_id},
        lambda line: {"line_id": line.id, "quantity": "1", "uom_id": line.uom_id},
        lambda line: {"lineId": line.id, "quantity": 1},
        lambda line: {"id": line.id, "quantity": 1},
    ],
    ids=["product", "line_id", "lineId", "id"],
)
def test_partial_dispatches_the_given_quantity(env, goods, sell, item):
    order = sell([goods, env["service"]], "PARTIAL", lambda lines: [item(lines[0])])

    assert (order.delivery_status, _delivered(order)) == (Status.PARTIAL, [1, 0])
    assert order.delivery_date == LATER
    assert order.deliveries.get().lines.get().uom == env["uom"]


def test_partial_with_only_the_id_dispatches_the_whole_line(env, goods, sell):
    order = sell([goods, env["service"]], "PARTIAL", lambda lines: [lines[0].id])

    assert _delivered(order) == [4, 0]


def test_partial_ignores_zero_and_unknown_lines(env, goods, sell):
    order = sell(
        [goods],
        "PARTIAL",
        lambda lines: [
            {"line_id": lines[0].id, "quantity": 0},
            {"line_id": 999999, "quantity": 1},
            {"line_id": [1], "quantity": 1},
            {"quantity": 1},
        ],
    )

    assert (order.delivery_status, order.delivery_date) == (Status.PENDING, LATER)
    assert not order.deliveries.exists()


def test_partial_without_lines_only_schedules(env, sell):
    order = sell([env["service"]], "PARTIAL")

    # A diferencia de SCHEDULED, no da por cumplidos los servicios.
    assert (order.delivery_status, order.delivery_date) == (Status.PENDING, LATER)
    assert not order.deliveries.exists()


@pytest.mark.parametrize(
    ("delivery_type", "message"),
    [
        ("IMMEDIATE", "para realizar despachos"),
        ("PARTIAL", "para realizar despachos"),
        ("SCHEDULED", "para registrar cumplimiento"),
    ],
)
def test_dispatch_needs_a_warehouse(env, sell, delivery_type, message):
    Warehouse.objects.all().delete()

    with pytest.raises(ValidationError, match=message):
        sell([env["service"]], delivery_type)
    assert not SaleDelivery.objects.exists()


@pytest.mark.parametrize("delivery_type", ["SCHEDULED", "PICKUP"])
def test_pending_delivery_needs_no_warehouse(env, sell, delivery_type):
    Warehouse.objects.all().delete()

    assert sell([env["storable"]], delivery_type).delivery_status == Status.PENDING


def test_delivery_date_reaches_the_work_orders(goods, sell, monkeypatch):
    from production.models import WorkOrder
    from sales.services import SalesService

    confirm = SalesService.confirm_sale

    def confirm_with_work_order(order, **kwargs):
        confirm(order, **kwargs)
        WorkOrder.objects.create(sale_order=order, description="Impresión")

    monkeypatch.setattr(SalesService, "confirm_sale", staticmethod(confirm_with_work_order))

    order = sell([goods], "PICKUP")

    assert WorkOrder.objects.get(sale_order=order).estimated_completion_date == LATER
