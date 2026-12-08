"""Reglas de integridad de un asiento publicado (accounting/integrity.py)."""

from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection

from accounting.integrity import posted_entry_violations
from accounting.models import Account, AccountType, JournalEntry, JournalItem

pytestmark = [
    pytest.mark.django_db,
    pytest.mark.invalid_ledger("las reglas se prueban con asientos inválidos"),
]


@pytest.fixture
def account():
    return Account.objects.create(code="1.9.01", name="Pruebas", account_type=AccountType.ASSET)


@pytest.fixture
def make_entry(account):
    def make(*lines, status=JournalEntry.Status.POSTED):
        entry = JournalEntry.objects.create(description="prueba", status=status)
        # bulk_create: salta JournalItem.clean(), igual que algunos caminos del producto.
        JournalItem.objects.bulk_create(
            [JournalItem(entry=entry, account=account, debit=d, credit=c) for d, c in lines]
        )
        return entry

    return make


@pytest.fixture
def without_line_constraints():
    """
    La base ya no admite estos apuntes, pero la auditoría sigue sirviendo para revisar una base
    antes de migrarla. Se desactivan las restricciones solo dentro de la transacción del test.
    """
    if connection.vendor == "sqlite":
        with connection.cursor() as cursor:
            cursor.execute("PRAGMA ignore_check_constraints = ON")
        yield
        with connection.cursor() as cursor:
            cursor.execute("PRAGMA ignore_check_constraints = OFF")
        return
    table = connection.ops.quote_name(JournalItem._meta.db_table)
    with connection.cursor() as cursor:
        for constraint in JournalItem._meta.constraints:
            cursor.execute(f"ALTER TABLE {table} DROP CONSTRAINT {connection.ops.quote_name(constraint.name)}")
    yield


def rules(violations):
    return [(v.entry_id, v.rule) for v in violations]


def test_a_balanced_entry_has_no_violations(make_entry):
    make_entry((100, 0), (0, 100))
    assert posted_entry_violations() == []


@pytest.mark.parametrize(
    "lines, expected",
    [
        ([(100, 0), (0, 90)], ["R1"]),
        ([(0, 0)], ["R2"]),
        ([], ["R2"]),
        ([(-100, 0), (100, 0)], ["R3"]),
        ([(50, 50), (10, 0), (0, 10)], ["R4"]),
    ],
)
def test_each_rule(request, make_entry, lines, expected):
    if expected in (["R3"], ["R4"]):
        request.getfixturevalue("without_line_constraints")
    entry = make_entry(*lines)
    assert rules(posted_entry_violations()) == [(entry.id, rule) for rule in expected]


def test_the_detail_names_the_amounts(make_entry):
    make_entry((100, 0), (0, 90))
    assert posted_entry_violations()[0].detail == "debe 100, haber 90"


@pytest.mark.parametrize(
    "status, checked",
    [("DRAFT", False), ("CANCELLED", False), ("POSTED", True), ("CLOSED", True), ("REVERSAL", True)],
)
def test_only_entries_that_affect_balances(make_entry, status, checked):
    make_entry((100, 0), (0, 90), status=status)
    assert bool(posted_entry_violations()) is checked


def test_can_be_limited_to_some_entries(make_entry):
    make_entry((100, 0), (0, 90))
    good = make_entry((100, 0), (0, 100))
    assert posted_entry_violations(JournalEntry.objects.filter(pk=good.pk)) == []


def test_queries_do_not_grow_with_entries(make_entry, django_assert_num_queries):
    for _ in range(5):
        make_entry((100, 0), (0, 90))
    with django_assert_num_queries(2):
        assert len(posted_entry_violations()) == 5


def run_audit(**options):
    out = StringIO()
    call_command("audit_document_integrity", stdout=out, no_color=True, **options)
    return out.getvalue()


def test_the_audit_command_passes_with_a_clean_ledger(make_entry):
    make_entry((100, 0), (0, 100))
    assert "OK   ASIENTO-R1 asientos descuadrados: 0" in run_audit(strict=True)


def test_the_audit_command_reports_and_fails_in_strict_mode(make_entry):
    entry = make_entry((100, 0), (0, 90))
    report = run_audit()
    assert "FALLA ASIENTO-R1 asientos descuadrados: 1" in report
    assert f"asiento {entry.id}: R1 debe 100, haber 90" in report
    with pytest.raises(CommandError):
        run_audit(strict=True)
