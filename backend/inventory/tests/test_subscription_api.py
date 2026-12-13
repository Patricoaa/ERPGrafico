"""API del contrato recurrente (ADR-0215, fase 1): alta, edición, estados e historial."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from contacts.models import Contact
from inventory.models import Product, ProductCategory, Subscription
from purchasing.models import PurchaseOrder

URL = "/api/inventory/subscriptions/"


@pytest.fixture
def client(db):
    api = APIClient()
    api.force_authenticate(
        get_user_model().objects.create_superuser(username="admin", password="x")
    )
    return api


@pytest.fixture
def service(db):
    return Product.objects.create(
        name="Hosting",
        category=ProductCategory.objects.create(name="Servicios API", prefix="SAP"),
        product_type=Product.Type.SUBSCRIPTION,
    )


@pytest.fixture
def supplier(db):
    return Contact.objects.create(name="Proveedor hosting", tax_id="66666666-6")


def _payload(service, supplier, **overrides):
    data = {
        "product": service.id,
        "supplier": supplier.id,
        "start_date": "2026-05-01",
        "amount": "25000",
        "recurrence_period": "MONTHLY",
        "default_invoice_type": "FACTURA",
    }
    data.update(overrides)
    return data


def test_create_returns_the_contract(client, service, supplier):
    response = client.post(URL, _payload(service, supplier), format="json")

    assert response.status_code == 201, response.data
    assert response.data["next_period_date"] == "2026-05-01"
    assert response.data["status"] == "ACTIVE"
    assert response.data["default_invoice_type"] == "FACTURA"


def test_create_rejects_goods(client, service, supplier):
    goods = Product.objects.create(
        name="Resma", category=service.category, product_type=Product.Type.STORABLE
    )

    response = client.post(URL, _payload(goods, supplier), format="json")

    assert response.status_code == 400


def test_update_changes_amount_but_not_the_service(client, service, supplier):
    sub_id = client.post(URL, _payload(service, supplier), format="json").data["id"]
    other = Product.objects.create(
        name="Otro", category=service.category, product_type=Product.Type.SERVICE
    )

    response = client.patch(
        f"{URL}{sub_id}/", {"amount": "30000", "product": other.id}, format="json"
    )

    assert response.status_code == 200, response.data
    sub = Subscription.objects.get(pk=sub_id)
    assert sub.amount == Decimal("30000")
    assert sub.product_id == service.id


def test_delete_is_not_offered(client, service, supplier):
    sub_id = client.post(URL, _payload(service, supplier), format="json").data["id"]

    assert client.delete(f"{URL}{sub_id}/").status_code == 405


def test_pause_resume_and_cancel(client, service, supplier):
    sub_id = client.post(URL, _payload(service, supplier), format="json").data["id"]

    assert client.post(f"{URL}{sub_id}/pause/").data["status"] == "PAUSED"
    assert client.post(f"{URL}{sub_id}/pause/").status_code == 400
    assert client.post(f"{URL}{sub_id}/resume/").data["status"] == "ACTIVE"
    response = client.post(f"{URL}{sub_id}/cancel/", {}, format="json")
    assert response.data["status"] == "CANCELLED"


def test_history_lists_only_the_contract_orders(client, service, supplier):
    first = client.post(URL, _payload(service, supplier), format="json").data["id"]
    second = client.post(URL, _payload(service, supplier), format="json").data["id"]
    PurchaseOrder.objects.create(
        supplier=supplier, subscription_id=first, subscription_period=date(2026, 5, 1)
    )
    PurchaseOrder.objects.create(
        supplier=supplier, subscription_id=second, subscription_period=date(2026, 5, 1)
    )

    response = client.get(f"{URL}{first}/history/")

    assert response.status_code == 200
    assert [o["period"] for o in response.data["orders"]] == [date(2026, 5, 1)]


def test_contract_and_its_orders_link_each_other(client, service, supplier):
    sub_id = client.post(URL, _payload(service, supplier), format="json").data["id"]
    order = PurchaseOrder.objects.create(
        supplier=supplier, subscription_id=sub_id, subscription_period=date(2026, 5, 1)
    )

    def targets(label, pk):
        data = client.get(f"/api/core/documents/{label}/{pk}/relations/?window=all").data
        return {(r["role"], r["target"]["label"], r["target"]["id"]) for r in data["relations"]}

    assert ("purchase_order", "purchasing.purchaseorder", order.id) in targets(
        "inventory.subscription", sub_id
    )
    assert ("subscription", "inventory.subscription", sub_id) in targets(
        "purchasing.purchaseorder", order.id
    )
