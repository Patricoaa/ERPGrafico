"""Dos castigos a la vez sobre la misma deuda: solo uno puede aplicarse (#561)."""

import threading
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from django.db import connection

from accounting.models import Account, AccountingSettings, AccountType
from contacts.models import Contact
from contacts.services import ContactService
from sales.models import SaleOrder
from sales.services import SalesService
from treasury.models import TreasuryMovement

pytestmark = [
    pytest.mark.django_db(transaction=True),
    pytest.mark.skipif(connection.vendor != "postgresql", reason="necesita bloqueos de fila (PostgreSQL)"),
]

# Lo que la primera solicitud espera a la segunda antes de seguir. Con el bloqueo, la segunda
# no puede avanzar y este plazo siempre se agota.
HOLD_SECONDS = 2


def by_order(contact_id, order_id):
    SalesService.write_off(SaleOrder.objects.get(pk=order_id))


def by_contact(contact_id, order_id):
    ContactService.write_off_debt(Contact.objects.get(pk=contact_id))


@pytest.fixture
def debt():
    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = Account.objects.create(
        name="Clientes", code="1.1.02.903", account_type=AccountType.ASSET
    )
    settings.default_uncollectible_expense_account = Account.objects.create(
        name="Incobrables", code="5.2.903", account_type=AccountType.EXPENSE
    )
    settings.save()
    contact = Contact.objects.create(name="Deudora", tax_id="11111111-1")
    order = SaleOrder.objects.create(customer=contact, status=SaleOrder.Status.CONFIRMED, total=Decimal("1000"))
    return contact.pk, order.pk


@pytest.mark.parametrize(
    "first, second",
    [(by_order, by_order), (by_contact, by_contact), (by_order, by_contact), (by_contact, by_order)],
    ids=["orden-orden", "contacto-contacto", "orden-contacto", "contacto-orden"],
)
def test_a_debt_is_written_off_only_once(debt, monkeypatch, first, second):
    first_has_balance, second_finished = threading.Event(), threading.Event()
    read_settings = AccountingSettings.get_solo

    def hold_first_after_reading_the_balance():
        # Ambos caminos leen la configuración después de calcular el saldo y antes de escribir.
        if threading.current_thread().name == "first" and not first_has_balance.is_set():
            first_has_balance.set()
            second_finished.wait(HOLD_SECONDS)
        return read_settings()

    monkeypatch.setattr(AccountingSettings, "get_solo", hold_first_after_reading_the_balance)
    outcomes = {}

    def run(write_off):
        name = threading.current_thread().name
        try:
            if name == "second":
                assert first_has_balance.wait(10)
            write_off(*debt)
            outcomes[name] = "castigado"
        except ValidationError:
            outcomes[name] = "rechazado"
        except Exception as error:  # se reporta en el assert del hilo principal
            outcomes[name] = repr(error)
        finally:
            if name == "second":
                second_finished.set()
            connection.close()

    threads = [
        threading.Thread(name=name, target=run, args=(write_off,))
        for name, write_off in (("first", first), ("second", second))
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(30)

    assert outcomes == {"first": "castigado", "second": "rechazado"}
    written_off = TreasuryMovement.objects.filter(contact_id=debt[0], payment_method="WRITE_OFF")
    assert [movement.amount for movement in written_off] == [Decimal("1000")]
