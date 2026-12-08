"""Numeración de documentos con contador: sin huecos por fallos y sin atascarse con códigos ya usados (#573)."""

import pytest
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from contacts.models import Contact
from production.models import ProductionSettings, WorkOrder
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder

pytestmark = pytest.mark.django_db


@pytest.fixture
def customer():
    return Contact.objects.create(name="Cliente", tax_id="11111111-1")


def order(customer, **fields):
    return SaleOrder.objects.create(customer=customer, **fields)


def test_numbers_are_consecutive_and_padded(customer):
    assert [order(customer).number for _ in range(3)] == ["000001", "000002", "000003"]


def test_continues_after_the_highest_existing_number(customer):
    order(customer, number="000041")
    order(customer, number="000007")

    assert order(customer).number == "000042"


def test_skips_a_number_somebody_already_wrote(customer):
    assert order(customer).number == "000001"
    order(customer, number="000002")
    order(customer, number="000003")

    assert order(customer).number == "000004"


@pytest.mark.django_db(transaction=True)
def test_a_failed_creation_does_not_consume_a_number(customer):
    first = order(customer)

    with pytest.raises(RuntimeError), transaction.atomic():
        order(customer)
        raise RuntimeError("algo falla después de numerar")

    assert int(order(customer).number) == int(first.number) + 1


@pytest.mark.django_db(transaction=True)
def test_a_rejected_instance_does_not_keep_the_number(customer):
    """Si se corrige y se vuelve a guardar, tiene que pedir un número nuevo."""
    contact = Contact(name="Repetida", tax_id=customer.tax_id)
    with pytest.raises(ValidationError):
        contact.save()
    assert not contact.code

    contact.tax_id = "22222222-2"
    contact.save()

    assert int(contact.code) == int(customer.code) + 1


def test_work_orders_with_year_prefix_count_apart():
    settings = ProductionSettings.load()
    settings.use_year_prefix = False
    settings.save()
    WorkOrder.objects.create(description="sin prefijo")
    settings.use_year_prefix = True
    settings.save()
    year = timezone.now().year

    numbers = [WorkOrder.objects.create(description="con prefijo").number for _ in range(2)]

    assert numbers == [f"{year}-000001", f"{year}-000002"]


def test_purchase_orders_ignore_a_number_given_by_the_caller():
    supplier = Contact.objects.create(name="Proveedor", tax_id="33333333-3")
    from inventory.models import Warehouse

    warehouse = Warehouse.objects.create(name="Bodega", code="B1")

    numbers = [
        PurchaseOrder.objects.create(supplier=supplier, warehouse=warehouse, number="999").number
        for _ in range(2)
    ]

    assert numbers == ["000001", "000002"]
