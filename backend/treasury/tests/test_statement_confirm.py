"""Confirmar una cartola publica los ajustes de diferencia que estaban en borrador."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient

from accounting.models import Account, AccountType, JournalEntry
from treasury.models import BankStatement, BankStatementLine, ReconciliationMatch, TreasuryAccount
from treasury.services import BankStatementService

pytestmark = pytest.mark.django_db


def _statement_with_difference(debit, credit):
    """Cartola conciliada con un ajuste de diferencia en borrador."""
    user = get_user_model().objects.create_user(username="cartola", password="x")
    ledger = Account.objects.create(name="Banco", code="1.1.01.904", account_type=AccountType.ASSET)
    other = Account.objects.create(name="Diferencias", code="5.2.904", account_type=AccountType.EXPENSE)
    treasury = TreasuryAccount.objects.create(name="Banco", account_type="BANK", account=ledger)
    statement = BankStatement.objects.create(
        treasury_account=treasury,
        statement_date=date(2026, 3, 31),
        opening_balance=Decimal("1000"),
        closing_balance=Decimal("1500"),
        imported_by=user,
    )
    entry = JournalEntry.objects.create(date=date(2026, 3, 31), description="Ajuste")
    entry.items.create(account=other, debit=debit, credit=0)
    entry.items.create(account=ledger, debit=0, credit=credit)
    match = ReconciliationMatch.objects.create(
        treasury_account=treasury, difference_journal_entry=entry, created_by=user
    )
    BankStatementLine.objects.create(
        statement=statement,
        line_number=1,
        transaction_date=date(2026, 3, 2),
        description="Transferencia",
        debit=Decimal("0"),
        credit=Decimal("500"),
        balance=Decimal("1500"),
        reconciliation_status="RECONCILED",
        reconciliation_match=match,
    )
    return statement, entry


def test_confirming_posts_the_draft_difference():
    statement, entry = _statement_with_difference(Decimal("10"), Decimal("10"))

    BankStatementService.confirm(statement=statement)

    entry.refresh_from_db()
    assert statement.status == "CONFIRMED"
    assert entry.status == JournalEntry.Status.POSTED


def test_confirming_rejects_an_unbalanced_difference():
    statement, entry = _statement_with_difference(Decimal("10"), Decimal("7"))

    with pytest.raises(ValidationError):
        BankStatementService.confirm(statement=statement)

    entry.refresh_from_db()
    statement.refresh_from_db()
    assert entry.status == JournalEntry.Status.DRAFT
    assert statement.status == "DRAFT"


def test_the_api_explains_why_it_cannot_confirm():
    statement, _entry = _statement_with_difference(Decimal("10"), Decimal("7"))
    client = APIClient()
    client.force_authenticate(get_user_model().objects.create_superuser(username="admin", password="x"))

    response = client.post(f"/api/treasury/statements/{statement.id}/confirm/")

    assert response.status_code == 400
    assert "cuadrado" in response.data["error"]
