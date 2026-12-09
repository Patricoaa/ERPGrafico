"""Aviso de saldo de cierre de cartolas (treasury/integrity.py, #488)."""

from datetime import date
from decimal import Decimal

import pytest

from accounting.models import Account
from treasury.integrity import statement_notices
from treasury.models import BankStatement, BankStatementLine, TreasuryAccount

pytestmark = pytest.mark.django_db
D = Decimal


@pytest.fixture
def account():
    ledger = Account.objects.create(name="Banco", code="1.1.01.488", account_type="ASSET")
    return TreasuryAccount.objects.create(name="Cuenta", account_type="BANK", currency="CLP", account=ledger)


@pytest.fixture
def statement(account, django_user_model):
    user = django_user_model.objects.create_user(username="importer", password="x")
    return BankStatement.objects.create(
        treasury_account=account, statement_date=date(2026, 3, 31),
        opening_balance=D("1000.00"), closing_balance=D("1500.00"), imported_by=user, status="DRAFT",
    )


def line(statement, n, debit="0", credit="0"):
    return BankStatementLine.objects.create(
        statement=statement, line_number=n, transaction_date=date(2026, 3, 2), description="Mov",
        debit=D(debit), credit=D(credit), balance=D("0"),
    )


def test_statement_that_adds_up_has_no_notice(statement):
    line(statement, 1, credit="700")
    line(statement, 2, debit="200")
    assert statement_notices() == []


def test_closing_balance_that_does_not_add_up_is_reported(statement):
    line(statement, 1, credit="400")
    assert [n.rule for n in statement_notices()] == ["T2"]


def test_difference_within_a_cent_is_tolerated(statement):
    BankStatement.objects.filter(pk=statement.pk).update(closing_balance=D("1500.01"))
    line(statement, 1, credit="500")
    assert statement_notices() == []
