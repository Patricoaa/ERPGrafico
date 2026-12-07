"""El asiento del F29 cuadra, no tiene montos negativos y se publica con post_entry (#487)."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from accounting.models import AccountingSettings, AccountType, JournalEntry
from accounting.services import JournalEntryService
from tax.models import F29Declaration
from tax.services import F29CalculationService
from tax.tests.test_f29_no_movement import _account, declaration  # noqa: F401

pytestmark = pytest.mark.django_db

NON_NEGATIVE = [
    "ppm_amount",
    "withholding_tax",
    "second_category_tax",
    "loan_retention",
    "ila_tax",
    "vat_withholding",
    "vat_credit_carryforward",
    "vat_correction_amount",
    "tax_rate",
]


@pytest.fixture
def accounts(declaration):  # noqa: F811
    settings = AccountingSettings.get_solo()
    settings.vat_carryforward_account = _account("1.1.04.902", AccountType.ASSET)
    settings.ppm_account = _account("1.1.04.903", AccountType.ASSET)
    settings.save()
    return settings


def _lines(entry):
    return sorted((item.account.code, item.debit, item.credit) for item in entry.items.all())


def _register(declaration, **amounts):  # noqa: F811
    F29Declaration.objects.filter(pk=declaration.pk).update(**amounts)
    return F29CalculationService.register_declaration(declaration.id).journal_entry


def test_the_entry_is_posted_through_post_entry(accounts, declaration, monkeypatch):  # noqa: F811
    posted = []
    original = JournalEntryService.post_entry

    def spy(entry):
        posted.append(entry.pk)
        return original(entry)

    monkeypatch.setattr(JournalEntryService, "post_entry", spy)

    entry = _register(declaration, sales_taxed=100000, ppm_amount=1000)

    assert posted == [entry.pk]
    assert entry.status == JournalEntry.State.POSTED
    assert _lines(entry) == [
        ("1.1.04.903", Decimal("1000"), Decimal("0")),
        ("2.1.03.901", Decimal("19000"), Decimal("0")),
        ("2.1.03.902", Decimal("0"), Decimal("1000")),
        ("2.1.03.902", Decimal("0"), Decimal("19000")),
    ]


def test_sales_credit_notes_above_sales_reverse_the_vat_debit(accounts, declaration):  # noqa: F811
    entry = _register(declaration, credit_notes_taxed=100000)

    assert _lines(entry) == [
        ("1.1.04.902", Decimal("19000"), Decimal("0")),
        ("2.1.03.901", Decimal("0"), Decimal("19000")),
    ]


def test_purchase_credit_notes_above_purchases_reverse_the_vat_credit(accounts, declaration):  # noqa: F811
    entry = _register(declaration, purchase_credit_notes=100000)

    assert _lines(entry) == [
        ("1.1.04.901", Decimal("19000"), Decimal("0")),
        ("2.1.03.902", Decimal("0"), Decimal("19000")),
    ]


@pytest.mark.parametrize("field", NON_NEGATIVE)
def test_registering_rejects_a_negative_amount(accounts, declaration, field):  # noqa: F811
    entries = JournalEntry.objects.count()
    label = str(F29Declaration._meta.get_field(field).verbose_name)

    with pytest.raises(ValidationError, match=label):
        _register(declaration, **{"sales_taxed": 100000, field: -1})

    assert JournalEntry.objects.count() == entries


@pytest.mark.parametrize("field", NON_NEGATIVE)
def test_saving_a_declaration_rejects_a_negative_amount(field):
    label = str(F29Declaration._meta.get_field(field).verbose_name)

    # Los valores llegan del request sin convertir: pueden ser texto.
    with pytest.raises(ValidationError, match=label):
        F29CalculationService.create_or_update_declaration(2026, 4, manual_fields={field: "-1"})

    assert not F29Declaration.objects.filter(tax_period__month=4).exists()
