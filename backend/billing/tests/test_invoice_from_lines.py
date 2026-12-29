"""
M4b (ADR-0081) — escenarios D6 de facturación parcial y multi-orden por cantidad.
"""

import uuid
from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from billing.invoice_from_lines import InvoiceFromLinesService
from billing.invoicing import InvoicingService
from billing.models import Invoice
from billing.selectors import InvoiceableLinesSelector
from billing.services import BillingService
from inventory.models import UoM
from purchasing.models import PurchaseLine, PurchaseOrder, PurchaseReceipt, PurchaseReceiptLine
from sales.models import SaleDelivery, SaleDeliveryLine, SaleLine, SaleOrder
from sales.services import SalesService
from treasury.models import PaymentAllocation, TreasuryMovement
from treasury.services import TreasuryService

FACTURA = Invoice.DTEType.FACTURA


def _order(env, product, qty, price="1190", customer=None):
    order = SaleOrder.objects.create(
        customer=customer or env["customer"],
        date=date(2026, 10, 1),
        status=SaleOrder.Status.CONFIRMED,
    )
    SaleLine.objects.create(
        order=order,
        product=product,
        quantity=Decimal(qty),
        unit_price=Decimal("1000"),
        unit_price_gross=Decimal(price),
        tax_rate=Decimal("19"),
        uom=env["uom"],
    )
    order.recalculate_totals()
    return order


def _deliver(env, order, qty):
    line = order.lines.get()
    delivery = SaleDelivery.objects.create(
        sale_order=order, warehouse=env["warehouse"], delivery_date=date(2026, 10, 2)
    )
    dl = SaleDeliveryLine.objects.create(
        delivery=delivery,
        sale_line=line,
        product=line.product,
        uom=env["uom"],
        quantity=Decimal(qty),
        unit_price=line.unit_price,
    )
    SalesService.confirm_delivery(delivery)
    return dl


def _invoice(items, **kw):
    return InvoiceFromLinesService.create(side="sale", dte_type=FACTURA, items=items, **kw)


@pytest.mark.django_db
def test_partial_invoices_tied_to_deliveries_until_complete(env):
    order = _order(env, env["storable"], 5)
    line = order.lines.get()
    first_delivery = _deliver(env, order, 2)

    inv1 = _invoice(
        [{"order_line_id": line.id, "quantity": 2, "fulfillment_line_id": first_delivery.id}]
    )

    order.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.PARTIAL
    assert inv1.total == Decimal("2380")  # 2 × 1190 bruto
    assert inv1.total_net + inv1.total_tax == inv1.total
    entry_total = sum(i.debit for i in inv1.journal_entry.items.all())
    assert entry_total == inv1.total

    second_delivery = _deliver(env, order, 3)
    _invoice([{"order_line_id": line.id, "quantity": 3, "fulfillment_line_id": second_delivery.id}])

    order.refresh_from_db()
    line.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.INVOICED
    assert line.quantity_invoiced == Decimal("5")
    assert len(InvoicingService.invoices_of(order)) == 2


@pytest.mark.django_db
def test_cannot_invoice_more_than_delivered(env):
    order = _order(env, env["storable"], 5)
    dl = _deliver(env, order, 2)

    with pytest.raises(ValidationError, match="más de lo entregado"):
        _invoice(
            [{"order_line_id": order.lines.get().id, "quantity": 3, "fulfillment_line_id": dl.id}]
        )


@pytest.mark.django_db
def test_partial_invoice_of_deliverable_requires_delivery_line(env):
    order = _order(env, env["storable"], 5)

    with pytest.raises(ValidationError, match="D1.2"):
        _invoice([{"order_line_id": order.lines.get().id, "quantity": 2}])

    # Servicios: factura parcial sin entrega es válida
    service_order = _order(env, env["service"], 4)
    _invoice([{"order_line_id": service_order.lines.get().id, "quantity": 1}])
    service_order.refresh_from_db()
    assert service_order.invoicing_status == SaleOrder.InvoicingStatus.PARTIAL


@pytest.mark.django_db
def test_multi_order_invoice_same_customer(env):
    a, b = _order(env, env["service"], 2), _order(env, env["service"], 3)

    invoice = _invoice(
        [
            {"order_line_id": a.lines.get().id, "quantity": 2},
            {"order_line_id": b.lines.get().id, "quantity": 3},
        ]
    )

    assert {o.pk for o in InvoicingService.orders_of(invoice)} == {a.pk, b.pk}
    assert invoice.total == Decimal("5950")
    for order in (a, b):
        order.refresh_from_db()
        assert order.invoicing_status == SaleOrder.InvoicingStatus.INVOICED
        assert order.status == SaleOrder.Status.CONFIRMED  # ADR-0084: facturar no cambia el estado


@pytest.mark.django_db
def test_multi_order_invoice_rejects_different_customers(env):
    a, b = _order(env, env["service"], 1), _order(env, env["service"], 1, customer=env["other"])

    with pytest.raises(ValidationError, match="mismo cliente"):
        _invoice(
            [
                {"order_line_id": a.lines.get().id, "quantity": 1},
                {"order_line_id": b.lines.get().id, "quantity": 1},
            ]
        )


@pytest.mark.django_db
def test_cannot_invoice_more_than_pending(env):
    order = _order(env, env["service"], 2)
    _invoice([{"order_line_id": order.lines.get().id, "quantity": 2}])

    with pytest.raises(ValidationError, match="quedan 0"):
        _invoice([{"order_line_id": order.lines.get().id, "quantity": 1}])


@pytest.mark.django_db
def test_advance_is_split_across_partial_invoices_and_released_on_cancel(env):
    order = _order(env, env["service"], 2)  # total 2380
    advance = TreasuryService.create_movement(
        amount=Decimal("2000"),
        movement_type=TreasuryMovement.Type.INBOUND,
        to_account=env["cash"],
        partner=env["customer"],
        sale_order=order,
    )
    line = order.lines.get()

    inv1 = _invoice([{"order_line_id": line.id, "quantity": 1}])
    inv2 = _invoice([{"order_line_id": line.id, "quantity": 1}])

    assert PaymentAllocation.objects.get(invoice=inv1).amount == Decimal("1190")
    assert PaymentAllocation.objects.get(invoice=inv2).amount == Decimal(
        "810"
    )  # resto del anticipo
    inv1.refresh_from_db()
    inv2.refresh_from_db()
    assert inv1.pending_amount == 0 and inv2.pending_amount == Decimal("380")
    order.refresh_from_db()
    assert order.total_paid == Decimal("2000")  # el anticipo cuenta una sola vez en la orden

    BillingService.cancel_invoice(inv2)
    assert not PaymentAllocation.objects.filter(invoice=inv2).exists()
    order.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.PARTIAL
    assert sum(a.amount for a in advance.allocations.all()) == Decimal("1190")


@pytest.mark.django_db
def test_endpoints(env):
    order = _order(env, env["storable"], 4)
    dl = _deliver(env, order, 4)
    client = APIClient()
    client.force_authenticate(
        get_user_model().objects.create_superuser(username="m4b", password="x", email="m4b@x.cl")
    )

    listing = client.get(
        "/api/billing/invoices/invoiceable-lines/", {"side": "sale", "partner": env["customer"].id}
    )
    assert listing.status_code == 200
    line = listing.data[0]["lines"][0]
    assert line["pending"] == Decimal("4") and line["fulfillments"][0]["id"] == dl.id

    payload = {
        "side": "sale",
        "dte_type": FACTURA,
        "items": [{"order_line_id": line["id"], "quantity": "4", "fulfillment_line_id": dl.id}],
    }
    res = client.post(
        "/api/billing/invoices/from-lines/",
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert res.status_code == 201, res.data
    assert len(res.data["lines"]) == 1

    bad = client.post(
        "/api/billing/invoices/from-lines/",
        payload,
        format="json",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )
    assert bad.status_code == 400 and "quedan 0" in bad.data["error"]


# ── entregas en otra unidad que el pedido (#989) ──────────────────────────


@pytest.fixture
def box(env):
    return UoM.objects.create(
        name="caja", ratio=10, category=env["uom"].category, uom_type="BIGGER"
    )


def _fulfil(env, side, *, ordered, order_uom, delivered, uom):
    """Pedido de una línea con entrega confirmada; devuelve (pedido, línea, línea de entrega)."""
    day, product, contact = date(2026, 10, 1), env["storable"], env["customer"]
    if side == "sale":
        order = SaleOrder.objects.create(customer=contact, date=day, status="CONFIRMED")
        line = SaleLine.objects.create(
            order=order,
            product=product,
            quantity=ordered,
            uom=order_uom,
            unit_price=1000,
            unit_price_gross=1190,
            tax_rate=19,
        )
        doc = SaleDelivery.objects.create(
            sale_order=order, warehouse=env["warehouse"], delivery_date=day, status="CONFIRMED"
        )
        return (
            order,
            line,
            SaleDeliveryLine.objects.create(
                delivery=doc,
                sale_line=line,
                product=product,
                uom=uom,
                quantity=delivered,
                unit_price=1000,
            ),
        )
    order = PurchaseOrder.objects.create(
        supplier=contact, date=day, status="CONFIRMED", warehouse=env["warehouse"]
    )
    line = PurchaseLine.objects.create(
        order=order, product=product, quantity=ordered, uom=order_uom, unit_cost=1000, tax_rate=19
    )
    doc = PurchaseReceipt.objects.create(
        purchase_order=order, warehouse=env["warehouse"], receipt_date=day, status="CONFIRMED"
    )
    return (
        order,
        line,
        PurchaseReceiptLine.objects.create(
            receipt=doc,
            purchase_line=line,
            product=product,
            uom=uom,
            quantity_received=delivered,
            unit_cost=1000,
        ),
    )


def _validate(side, line, fulfil, quantity):
    from billing.invoice_from_lines import _Side

    items = [{"order_line_id": line.pk, "quantity": quantity, "fulfillment_line_id": fulfil.pk}]
    s = _Side(is_sale=side == "sale")
    InvoiceFromLinesService._validate(s, items, *InvoiceFromLinesService._load(s, items))


@pytest.mark.django_db
@pytest.mark.parametrize("side", ["sale", "purchase"])
def test_delivery_in_a_bigger_unit_can_be_invoiced_in_full(env, box, side):
    order, line, fulfil = _fulfil(env, side, ordered=30, order_uom=env["uom"], delivered=2, uom=box)

    (row,) = InvoiceableLinesSelector.list(side, order_ids=[order.pk])[0]["lines"][0][
        "fulfillments"
    ]
    assert (row["delivered"], row["pending"]) == (20, 20)
    _validate(side, line, fulfil, 20)
    with pytest.raises(ValidationError, match="más de lo entregado"):
        _validate(side, line, fulfil, 21)


@pytest.mark.django_db
@pytest.mark.parametrize("side", ["sale", "purchase"])
def test_delivery_in_a_smaller_unit_does_not_allow_overbilling(env, box, side):
    order, line, fulfil = _fulfil(env, side, ordered=5, order_uom=box, delivered=10, uom=env["uom"])

    (row,) = InvoiceableLinesSelector.list(side, order_ids=[order.pk])[0]["lines"][0][
        "fulfillments"
    ]
    assert (row["delivered"], row["pending"]) == (1, 1)
    _validate(side, line, fulfil, 1)
    with pytest.raises(ValidationError, match="más de lo entregado"):
        _validate(side, line, fulfil, 4)


@pytest.mark.django_db
def test_invoicing_a_delivery_in_another_unit_reduces_its_pending(env, box):
    order, line, fulfil = _fulfil(
        env, "sale", ordered=30, order_uom=env["uom"], delivered=2, uom=box
    )

    invoice = _invoice(
        [{"order_line_id": line.pk, "quantity": 15, "fulfillment_line_id": fulfil.pk}]
    )

    assert invoice.total == Decimal("17850")  # 15 × 1190 bruto
    (row,) = InvoiceableLinesSelector.list("sale", order_ids=[order.pk])[0]["lines"][0][
        "fulfillments"
    ]
    assert (row["invoiced"], row["pending"]) == (15, 5)


@pytest.mark.django_db
@pytest.mark.parametrize("side", ["sale", "purchase"])
def test_invoiceable_lines_query_count_is_constant(env, box, side):
    def queries(order_ids):
        with CaptureQueriesContext(connection) as ctx:
            rows = InvoiceableLinesSelector.list(side, order_ids=order_ids)
        assert len(rows) == len(order_ids)
        return len(ctx)

    def order():
        return _fulfil(env, side, ordered=30, order_uom=env["uom"], delivered=2, uom=box)[0].pk

    ids = [order()]
    one = queries(ids)
    ids += [order() for _ in range(4)]
    assert queries(ids) == one
