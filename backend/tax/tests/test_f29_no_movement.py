"""Una declaración F29 sin montos se registra sin asiento (#480, ADR-0178)."""

import pytest
from django.core.exceptions import ValidationError

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from core.edit_policy import DocumentLockedError, assert_editable
from tax.models import F29Declaration, TaxPeriod
from tax.services import F29CalculationService

pytestmark = pytest.mark.django_db


def _account(code, kind=AccountType.LIABILITY):
    return Account.objects.create(name=f"Cuenta {code}", code=code, account_type=kind)


@pytest.fixture
def declaration():
    settings = AccountingSettings.get_solo()
    settings.default_tax_payable_account = _account("2.1.03.901")
    settings.default_tax_receivable_account = _account("1.1.04.901", AccountType.ASSET)
    settings.vat_payable_account = _account("2.1.03.902")
    settings.save()
    return F29Declaration.objects.create(tax_period=TaxPeriod.objects.create(year=2026, month=3))


def test_registering_without_amounts_creates_no_entry(declaration):
    entries = JournalEntry.objects.count()

    registered = F29CalculationService.register_declaration(declaration.id, folio_number="123")

    assert JournalEntry.objects.count() == entries
    assert registered.journal_entry is None
    assert registered.no_movement is True
    assert registered.is_registered is True
    assert registered.folio_number == "123"


def test_a_declaration_registered_without_movement_is_locked(declaration):
    registered = F29CalculationService.register_declaration(declaration.id)

    with pytest.raises(DocumentLockedError):
        assert_editable(registered, {"ppm_amount"})
    with pytest.raises(ValidationError, match="ya fue registrada"):
        F29CalculationService.register_declaration(declaration.id)
