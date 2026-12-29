import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from contacts.models import Contact
from sales.models import SaleOrder


@pytest.mark.django_db
def test_comments_can_be_added_and_listed():
    client = APIClient()
    client.force_authenticate(get_user_model().objects.create_superuser("ana", password="x"))
    order = SaleOrder.objects.create(
        customer=Contact.objects.create(name="Imprenta", tax_id="11111111-1")
    )
    url = f"/api/sales/orders/{order.pk}/comments/"

    assert client.post(url, {"text": "Hola"}, format="json").status_code == 201
    response = client.get(url)
    assert response.status_code == 200
    assert [c["text"] for c in response.json()] == ["Hola"]
