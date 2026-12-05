"""
Muestra que ejecuta `test_ledger_guard.py` en un proceso aparte. No se recoge en la suite normal.
Cada `*_style` deja un asiento publicado sin apuntes.
"""

import pytest
from django.test import TestCase, TransactionTestCase

from accounting.models import JournalEntry


def _empty_posted_entry():
    JournalEntry.objects.create(description="muestra", status=JournalEntry.Status.POSTED)


@pytest.mark.django_db
def test_function_style():
    _empty_posted_entry()


class ClassStyle(TestCase):
    def test_case_class_style(self):
        _empty_posted_entry()


class TransactionStyle(TransactionTestCase):
    def test_transaction_class_style(self):
        _empty_posted_entry()


@pytest.mark.django_db
def test_clean():
    pass


def test_without_database():
    pass


@pytest.mark.django_db
@pytest.mark.invalid_ledger("muestra: asiento vacío a propósito")
def test_declared_invalid():
    _empty_posted_entry()


@pytest.mark.django_db
@pytest.mark.invalid_ledger
def test_declared_without_reason():
    _empty_posted_entry()
