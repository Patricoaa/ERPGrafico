"""Un préstamo tiene un solo saldo insoluto, el mismo en la lista y en el resumen de bancos (P1-7)."""

from decimal import Decimal

import pytest

from treasury.loan_service import LoanService
from treasury.models import LoanInstallment
from treasury.serializers import BankLoanSerializer
from treasury.tests.test_loans import _make_loan, base  # noqa: F401


def _pay(loan, count):
    first = list(loan.installments.order_by("number")[:count])
    LoanInstallment.objects.filter(pk__in=[i.pk for i in first]).update(
        status=LoanInstallment.Status.PAID
    )
    return sum(i.principal_amount for i in first)


@pytest.mark.django_db
def test_outstanding_balance_is_principal_minus_paid_principal(base):  # noqa: F811
    loan = _make_loan(base)
    LoanService.generate_schedule(loan)
    paid = _pay(loan, 2)

    assert loan.outstanding_balance == (loan.principal - paid).quantize(Decimal("0.01"))


@pytest.mark.django_db
def test_unpaid_loan_owes_the_whole_principal(base):  # noqa: F811
    loan = _make_loan(base)
    LoanService.generate_schedule(loan)

    assert loan.outstanding_balance == loan.principal.quantize(Decimal("0.01"))


@pytest.mark.django_db
def test_list_and_model_agree(base):  # noqa: F811
    loan = _make_loan(base)
    LoanService.generate_schedule(loan)
    _pay(loan, 3)

    assert BankLoanSerializer(loan).data["outstanding_balance"] == str(loan.outstanding_balance)


@pytest.mark.django_db
def test_fully_paid_loan_owes_nothing(base):  # noqa: F811
    loan = _make_loan(base)
    LoanService.generate_schedule(loan)
    _pay(loan, 12)

    assert loan.outstanding_balance == Decimal("0.00")
