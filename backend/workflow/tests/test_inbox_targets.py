"""Registro de cada tarea y aviso con su código visible (ADR-0262)."""

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from contacts.models import Contact
from core.documents.refs import reference_paths
from core.documents.types import DocumentTypeRegistry
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder
from workflow.models import Notification, Task

pytestmark = [pytest.mark.ci_gate, pytest.mark.django_db]

User = get_user_model()
TASKS = "/api/workflow/tasks/"
NOTIFICATIONS = "/api/workflow/notifications/"


@pytest.fixture
def viewer():
    return User.objects.create_superuser(username="viewer", password="x")


@pytest.fixture
def client(viewer):
    api = APIClient()
    api.force_authenticate(user=viewer)
    return api


def _contact(index: int) -> Contact:
    return Contact.objects.create(name=f"Contacto {index}", tax_id=f"1111111{index}-1")


def _rows(client, url):
    with CaptureQueriesContext(connection) as ctx:
        response = client.get(url)
    assert response.status_code == 200
    return response.data["results"], len(ctx)


def _expected(contact):
    return {
        "label": "contacts.contact",
        "id": contact.pk,
        "display_id": f"CON-{contact.pk}",
        "reference": contact.name,
    }


def _purchase_order(index: int) -> PurchaseOrder:
    return PurchaseOrder.objects.create(supplier=_contact(index))


def test_task_target_is_its_document(client):
    contact = _contact(1)
    Task.objects.create(title="t", task_type="TEST", content_object=contact)
    assert _rows(client, TASKS)[0][0]["target"] == _expected(contact)


def test_pos_credit_request_target_is_the_customer(client):
    contact = _contact(1)
    Task.objects.create(title="t", task_type="CREDIT_POS_REQUEST", data={"customer_id": contact.pk})
    assert _rows(client, TASKS)[0][0]["target"] == _expected(contact)


def test_documents_carry_their_counterpart(client):
    order, sale = _purchase_order(1), SaleOrder.objects.create(customer=_contact(2))
    for obj in (order, sale):
        Task.objects.create(title="t", task_type="TEST", content_object=obj)
    found = {
        row["target"]["display_id"]: row["target"]["reference"] for row in _rows(client, TASKS)[0]
    }
    assert found == {order.display_id: "Contacto 1", sale.display_id: "Contacto 2"}


def test_counterpart_needs_permission_to_view_the_document():
    worker = User.objects.create_user(username="worker", password="x")
    api = APIClient()
    api.force_authenticate(user=worker)
    order = _purchase_order(1)
    Task.objects.create(title="t", task_type="TEST", content_object=order, assigned_to=worker)
    target = _rows(api, TASKS)[0][0]["target"]
    assert target["display_id"] == order.display_id
    assert target["reference"] is None


@pytest.mark.parametrize(
    ("label", "path"),
    [
        ("production.workorder", "sale_order.customer"),
        ("billing.invoice", "contact"),
        ("treasury.check", "counterparty"),
        ("treasury.bankloan", "lender"),
        ("treasury.creditcardstatement", "card_account"),
        ("inventory.subscription", "supplier"),
    ],
)
def test_reference_path_of_each_document(label, path):
    assert reference_paths(label, DocumentTypeRegistry.model_for(label))[0] == path


def test_task_without_document_has_no_target(client):
    Task.objects.create(title="F29", task_type="F29_CREATE", data={"year": 2026, "month": 1})
    assert _rows(client, TASKS)[0][0]["target"] is None


def test_notification_target_carries_the_code(client, viewer):
    contact = _contact(1)
    ref = {"label": "contacts.contact", "id": contact.pk}
    Notification.objects.create(user=viewer, title="n", message="m", data={"target": ref})
    assert _rows(client, NOTIFICATIONS)[0][0]["target"] == _expected(contact)


def test_notification_of_a_deleted_record_keeps_its_target(client, viewer):
    ref = {"label": "contacts.contact", "id": 999999}
    Notification.objects.create(user=viewer, title="n", message="m", data={"target": ref})
    assert _rows(client, NOTIFICATIONS)[0][0]["target"] == ref


def test_query_count_does_not_grow_with_rows(client, viewer):
    def add(index):
        order = _purchase_order(index)
        Task.objects.create(title="t", task_type="TEST", content_object=order)
        ref = {"label": "purchasing.purchaseorder", "id": order.pk}
        Notification.objects.create(user=viewer, title="n", message="m", data={"target": ref})

    add(0)
    _rows(client, TASKS)  # calienta la caché de ContentType
    tasks_one, notifications_one = _rows(client, TASKS)[1], _rows(client, NOTIFICATIONS)[1]
    for index in range(1, 6):
        add(index)
    rows, tasks_many = _rows(client, TASKS)
    assert len(rows) == 6
    assert tasks_many <= tasks_one
    assert _rows(client, NOTIFICATIONS)[1] <= notifications_one
