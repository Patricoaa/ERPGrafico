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


def _item(line, quantity, **where):
    """Lo que envía el asistente por cada línea."""
    return {
        **(where or {"line_id": line.pk}),
        "product_id": line.product_id,
        "quantity": quantity,
        "uom": line.uom_id,
    }


@pytest.mark.parametrize("where", ["line_id", "line_index"])
def test_partial_dispatches_the_given_quantity(env, goods, sell, where):
    def items(lines):
        position = {"line_index": 0} if where == "line_index" else {}
        return [_item(lines[0], 1, **position), _item(lines[1], 0)]

    order = sell([goods, env["service"]], "PARTIAL", items)

    assert (order.delivery_status, _delivered(order)) == (Status.PARTIAL, [1, 0])
    assert order.delivery_date == LATER
    assert order.deliveries.get().lines.get().uom == env["uom"]


@pytest.mark.parametrize("where", ["line_id", "line_index"])
def test_partial_tells_apart_lines_of_the_same_product(goods, sell, where):
    def items(lines):
        by_index = where == "line_index"
        return [
            _item(line, quantity, **({"line_index": i} if by_index else {}))
            for i, (line, quantity) in enumerate(zip(lines, [4, 1], strict=True))
        ]

    assert _delivered(sell([goods, goods], "PARTIAL", items)) == [4, 1]


@pytest.mark.parametrize(
    "where",
    [
        lambda lines: {"line_id": lines[1].pk},  # existe, pero es de otro producto
        lambda lines: {"line_id": 999999},
        lambda lines: {"line_index": 1},
        lambda lines: {"line_index": 2},
        lambda lines: {"line_index": -2},
        lambda lines: {"line_index": None},
    ],
)
def test_partial_rejects_a_line_that_does_not_match(env, goods, sell, where):
    with pytest.raises(ValidationError, match="no corresponde al pedido"):
        sell([goods, env["service"]], "PARTIAL", lambda ls: [_item(ls[0], 1, **where(ls))])
    assert not SaleDelivery.objects.exists()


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
