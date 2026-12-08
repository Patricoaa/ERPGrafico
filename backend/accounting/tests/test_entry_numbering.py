"""Numeración correlativa sin huecos: se asigna con bloqueo y los asientos se anulan, no se borran (#566)."""

import threading

import pytest
from django.core.exceptions import ValidationError
from django.db import connection, transaction
from django.db.models import ProtectedError

from accounting.models import Account, AccountType, JournalEntry, JournalItem
from accounting.services import JournalEntryService

pytestmark = pytest.mark.django_db


def new_entry(**fields):
    return JournalEntry.objects.create(description="prueba", **fields)


def number(entry):
    return int(entry.number)


def draft_with_lines():
    account = Account.objects.create(code="1.9.01", name="Pruebas", account_type=AccountType.ASSET)
    entry = new_entry()
    JournalItem.objects.create(entry=entry, account=account, debit=100, credit=0)
    JournalItem.objects.create(entry=entry, account=account, debit=0, credit=100)
    return entry


def test_numbers_are_consecutive():
    assert [number(new_entry()) for _ in range(3)] == [1, 2, 3]


def test_a_rolled_back_creation_does_not_consume_a_number():
    first = new_entry()
    with pytest.raises(RuntimeError), transaction.atomic():
        new_entry()
        raise RuntimeError("falla la operación que creó el asiento")

    assert number(new_entry()) == number(first) + 1


def test_continues_after_the_highest_existing_number():
    """Una base con asientos anteriores al contador: el mayor número, no el último creado."""
    new_entry(number="000041")
    new_entry(number="7")

    assert number(new_entry()) == 42


def test_a_voided_entry_keeps_its_row_number_and_lines():
    entry = draft_with_lines()

    JournalEntryService.void(entry)

    entry.refresh_from_db()
    assert entry.status == JournalEntry.Status.CANCELLED
    assert entry.items.count() == 2
    assert number(new_entry()) == number(entry) + 1


def test_voiding_removes_a_posted_entry_from_the_balances():
    entry = draft_with_lines()
    account = entry.items.first().account
    JournalEntryService.post_entry(entry)
    account.refresh_from_db()
    assert account.posted_debit_total == 100

    JournalEntryService.void(entry)

    account.refresh_from_db()
    assert (account.posted_debit_total, account.posted_credit_total) == (0, 0)


def test_void_refuses_while_a_document_protects_the_entry():
    from billing.models import Invoice

    entry = new_entry()
    Invoice.objects.create(dte_type=Invoice.DTEType.BOLETA, journal_entry=entry)

    with pytest.raises(ProtectedError):
        JournalEntryService.void(entry)

    entry.refresh_from_db()
    assert entry.status == JournalEntry.Status.DRAFT


def test_void_unlinks_the_references_that_deleting_used_to_clear():
    from treasury.models import ReconciliationMatch, TreasuryAccount

    cash_group = Account.objects.create(
        code=Account.CASH_GROUP_CODE, name="Efectivo", account_type=AccountType.ASSET
    )
    ledger = Account.objects.create(
        code="1.1.01.901", name="Banco", account_type=AccountType.ASSET, parent=cash_group
    )
    bank = TreasuryAccount.objects.create(name="Banco", account_type="BANK", account=ledger)
    entry = new_entry()
    match = ReconciliationMatch.objects.create(treasury_account=bank, difference_journal_entry=entry)

    JournalEntryService.void(entry)

    match.refresh_from_db()
    assert match.difference_journal_entry_id is None


def test_discard_gives_the_number_back():
    kept = new_entry()

    with transaction.atomic():
        JournalEntryService.discard(new_entry())

    assert JournalEntry.objects.count() == 1
    assert number(new_entry()) == number(kept) + 1


def test_discard_only_takes_the_last_number():
    older = new_entry()
    new_entry()

    with pytest.raises(ValidationError):
        JournalEntryService.discard(older)

    assert JournalEntry.objects.count() == 2


def test_an_entry_cannot_be_deleted():
    entry = new_entry()

    with pytest.raises(ValidationError):
        entry.delete()

    assert JournalEntry.objects.filter(pk=entry.pk).exists()


def test_the_period_report_leaves_voided_entries_out():
    from tax.printables import build_accounting_period, printable_accounting_periods

    kept = draft_with_lines()
    voided = new_entry()
    JournalEntryService.void(voided)

    period = printable_accounting_periods().get(pk=kept.accounting_period_id)
    text = repr(build_accounting_period(period))

    assert kept.display_id in text
    assert voided.display_id not in text


@pytest.mark.django_db(transaction=True)
@pytest.mark.skipif(connection.vendor != "postgresql", reason="necesita bloqueos de fila (PostgreSQL)")
@pytest.mark.parametrize("existing", [0, 1], ids=["primer-asiento", "con-historial"])
def test_two_simultaneous_creations_get_consecutive_numbers(existing):
    for _ in range(existing):
        new_entry()
    # El período se crea al guardar el primer asiento: aquí se prueba la numeración, no eso.
    from tax.models import AccountingPeriod

    today = JournalEntry().date
    AccountingPeriod.objects.get_or_create(year=today.year, month=today.month)
    first_numbered, second_started = threading.Event(), threading.Event()
    outcomes = {}

    def run(name):
        try:
            with transaction.atomic():
                if name == "second":
                    assert first_numbered.wait(10)
                    second_started.set()
                outcomes[name] = number(new_entry())
                if name == "first":
                    first_numbered.set()
                    second_started.wait(10)
                    threading.Event().wait(1)  # da tiempo a la segunda a pedir su número sin confirmar aún
        except Exception as error:  # se reporta en el assert del hilo principal
            outcomes[name] = repr(error)
        finally:
            connection.close()

    threads = [threading.Thread(target=run, args=(name,)) for name in ("first", "second")]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(30)

    assert outcomes == {"first": existing + 1, "second": existing + 2}
