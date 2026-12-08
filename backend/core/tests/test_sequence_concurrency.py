"""Dos documentos creados a la vez deben recibir números distintos y consecutivos (#573)."""

import threading

import pytest
from django.db import connection, transaction

from contacts.models import Contact
from production.models import WorkOrder
from sales.models import SaleOrder

pytestmark = [
    pytest.mark.django_db(transaction=True),
    pytest.mark.skipif(connection.vendor != "postgresql", reason="necesita bloqueos de fila (PostgreSQL)"),
]


def sale_order(customer_id, tag):
    return SaleOrder.objects.create(customer_id=customer_id).number


TAX_IDS = {"previa": "22222222-2", "first": "33333333-3", "second": "44444444-4"}


def contact(customer_id, tag):
    return Contact.objects.create(name=tag, tax_id=TAX_IDS[tag]).code


def work_order(customer_id, tag):
    return WorkOrder.objects.create(description=tag).number


def trailing(number):
    return int(number.split("-")[-1])


@pytest.mark.parametrize("create", [sale_order, contact, work_order])
def test_two_simultaneous_creations_get_consecutive_numbers(create):
    customer_id = Contact.objects.create(name="Cliente", tax_id="11111111-1").pk
    previous = trailing(create(customer_id, "previa"))
    first_numbered, second_started = threading.Event(), threading.Event()
    outcomes = {}

    def run(name):
        try:
            with transaction.atomic():
                if name == "second":
                    assert first_numbered.wait(10)
                    second_started.set()
                outcomes[name] = trailing(create(customer_id, name))
                if name == "first":
                    first_numbered.set()
                    second_started.wait(10)
                    threading.Event().wait(1)  # la segunda pide su número antes de que la primera confirme
        except Exception as error:  # se reporta en el assert del hilo principal
            outcomes[name] = repr(error)[:160]
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(name,)) for name in ("first", "second")]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(30)

    assert outcomes == {"first": previous + 1, "second": previous + 2}
