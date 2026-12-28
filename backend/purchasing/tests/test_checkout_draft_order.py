"""Una OC en borrador se confirma con el asistente de compra (ADR-0257)."""

import json
import uuid
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType
from accounting.tests.test_posting_by_product_kind import accounts  # noqa: F401 — fixture
from purchasing.models import PurchaseOrder
from purchasing.subscription_orders import SubscriptionOrderService
from tax.models import AccountingPeriod

from .test_checkout_decimal_cost import URL
from .test_subscription_orders import (  # noqa: F401 — fixtures
    _contract,
    quiet_workflow,
    service,
    supplier,
    warehouse,
)

pytestmark = pytest.mark.django_db


@pytest.fixture
def draft(service, supplier):  # noqa: F811
    """Genera la OC en borrador de un contrato de monto variable para el período dado."""
    settings = AccountingSettings.get_solo()
    if not settings.default_tax_receivable_account:
        settings.default_tax_receivable_account = Account.objects.create(
            code="1.1.06.082", name="IVA Crédito", account_type=AccountType.ASSET
        )
    if not settings.default_payable_account:
        settings.default_payable_account = Account.objects.create(
            code="2.1.01.082", name="Proveedores", account_type=AccountType.LIABILITY
        )
    settings.save()

    def make(period):
        sub = _contract(
            service,
            supplier,
            start_date=period,
            is_variable_amount=True,
            amount=Decimal("0"),
            default_invoice_type="BOLETA",
        )
        return SubscriptionOrderService.generate_period(sub, period, today=timezone.localdate())

    return make


def _api(*codenames, superuser=False):
    users = get_user_model().objects
    if superuser:
        user = users.create_superuser("jefa", password="x")
    else:
        user = users.create_user("compras", password="x")
        user.user_permissions.set(Permission.objects.filter(codename__in=codenames))
    api = APIClient()
    api.force_authenticate(user)
    return api


def _finish(api, order, *, cost=1000, receipt_type="IMMEDIATE"):
    line = order.lines.get()
    receipt = {}
    if receipt_type == "PARTIAL":
        receipt = {"line_data": [{"product_id": line.product_id, "quantity": 1}]}
    return api.post(
        URL,
        {
            "order_data": json.dumps(
                {
                    "id": order.id,
                    "supplier": order.supplier_id,
                    "warehouse": order.warehouse_id,
                    "lines": [
                        {
                            "id": line.id,
                            "product": line.product_id,
                            "quantity": 1,
                            "unit_cost": cost,
                            "uom": None,
                            "tax_rate": 19,
                        }
                    ],
                }
            ),
            "dte_type": "FACTURA",
            "payment_method": "CREDIT",
            "amount": "0",
            "receipt_type": receipt_type,
            "receipt_data": json.dumps(receipt),
        },
        format="multipart",
        HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
    )


def _past_period() -> date:
    return timezone.localdate() - timedelta(days=40)


@pytest.mark.parametrize("receipt_type", ["IMMEDIATE", "PARTIAL"])
def test_an_arrived_period_is_received_on_its_date(draft, receipt_type):
    period = _past_period()
    order = draft(period)

    response = _finish(_api(superuser=True), order, receipt_type=receipt_type)

    assert response.status_code == 201, response.content
    order.refresh_from_db()
    assert order.status == PurchaseOrder.Status.CONFIRMED
    assert order.receipts.get().receipt_date == period


def test_a_closed_month_receives_today(draft):
    period = _past_period()
    AccountingPeriod.objects.update_or_create(
        year=period.year,
        month=period.month,
        defaults={"status": AccountingPeriod.Status.CLOSED},
    )
    order = draft(period)

    response = _finish(_api(superuser=True), order)

    assert response.status_code == 201, response.content
    assert order.receipts.get().receipt_date == timezone.localdate()


def test_a_future_period_waits_for_its_date(draft):
    period = timezone.localdate() + timedelta(days=5)
    order = draft(period)

    response = _finish(_api(superuser=True), order)

    assert response.status_code == 201, response.content
    order.refresh_from_db()
    assert order.status == PurchaseOrder.Status.CONFIRMED
    assert not order.receipts.exists()

    SubscriptionOrderService.run(period)
    assert order.receipts.get().receipt_date == period


def test_a_subscription_order_is_not_confirmed_at_zero(draft):
    order = draft(_past_period())

    response = _finish(_api(superuser=True), order, cost=0)

    assert response.status_code == 400
    assert "monto" in response.json()["error"]
    order.refresh_from_db()
    assert order.status == PurchaseOrder.Status.DRAFT


def test_confirming_a_draft_needs_the_confirm_permission(draft):
    order = draft(_past_period())
    api = _api("add_purchaseorder")

    response = _finish(api, order)

    assert response.status_code == 403, response.content
    order.refresh_from_db()
    assert order.status == PurchaseOrder.Status.DRAFT


def test_the_confirm_permission_is_enough(draft):
    order = draft(_past_period())

    response = _finish(_api("add_purchaseorder", "confirm_purchaseorder"), order)

    assert response.status_code == 201, response.content


def test_the_order_exposes_its_contract(draft):
    period = _past_period()
    order = draft(period)

    data = _api(superuser=True).get(f"/api/purchasing/orders/{order.id}/").json()

    assert data["subscription"] == order.subscription_id
    assert data["subscription_period"] == period.isoformat()
    assert data["subscription_invoice_type"] == "BOLETA"
