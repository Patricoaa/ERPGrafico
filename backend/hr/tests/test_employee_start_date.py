"""La fecha de ingreso es obligatoria al escribir por la API; la columna sigue aceptando nulos."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from contacts.models import Contact
from hr.models import Employee

pytestmark = pytest.mark.django_db


@pytest.fixture
def client():
    user = get_user_model().objects.create_superuser(username="hr_admin", password="x")
    c = APIClient()
    c.force_authenticate(user=user)
    return c


def _contact():
    return Contact.objects.create(name="Ana", tax_id="1-9")


@pytest.mark.parametrize("extra", [{}, {"start_date": None}, {"start_date": ""}])
def test_create_without_start_date_is_rejected(client, extra):
    payload = {"contact": _contact().id, "base_salary": 500000, **extra}
    response = client.post("/api/hr/employees/", payload, format="json")
    assert response.status_code == 400
    assert "start_date" in response.json()["error"]["details"]
    assert not Employee.objects.exists()


def test_start_date_cannot_be_cleared(client):
    employee = Employee.objects.create(contact=_contact(), base_salary=500000, start_date="2024-03-01")
    response = client.patch(f"/api/hr/employees/{employee.id}/", {"start_date": None}, format="json")
    assert response.status_code == 400
    assert "start_date" in response.json()["error"]["details"]


def test_legacy_employee_without_date_can_still_be_archived(client):
    employee = Employee.objects.create(contact=_contact(), base_salary=500000)
    response = client.patch(f"/api/hr/employees/{employee.id}/", {"is_active": False}, format="json")
    assert response.status_code == 200
