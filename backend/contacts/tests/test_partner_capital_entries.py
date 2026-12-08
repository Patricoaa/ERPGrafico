"""El asiento que deja cada operación de capital de socios, publicado con post_entry (#487)."""

from datetime import date
from decimal import Decimal

import pytest

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry
from contacts.models import Contact
from contacts.partner_models import PartnerTransaction
from contacts.partner_service import PartnerService
from core.tests.posting_spy import posted_by_service  # noqa: F401
from treasury.models import TreasuryAccount

pytestmark = pytest.mark.django_db

WHEN = date(2026, 6, 1)


def _account(code, kind=AccountType.EQUITY):
    return Account.objects.create(name=f"Cuenta {code}", code=code, account_type=kind)


@pytest.fixture
def accounts():
    settings = AccountingSettings.get_solo()
    settings.partner_capital_social_account = _account("3.1.01.950")
    settings.partner_capital_receivable_account = _account("1.1.09.950", AccountType.ASSET)
    settings.partner_capital_contribution_account = _account("3.1.02.950")
    settings.partner_retained_earnings_account = _account("3.1.03.950")
    settings.partner_dividends_payable_account = _account("2.1.09.950", AccountType.LIABILITY)
    settings.save()
    return settings


def _partner(name="Socia", tax_id="22222222-2", **history):
    partner = Contact.objects.create(name=name, tax_id=tax_id, is_partner=True)
    for kind, amount in history.items():
        PartnerTransaction.objects.create(
            partner=partner,
            transaction_type=PartnerTransaction.Type[kind],
            amount=Decimal(amount),
            date=date(2026, 1, 1),
        )
    return partner


def _lines(entry):
    """(cuenta, socio, debe, haber); las líneas de un socio usan su subcuenta: cuenta el padre."""
    return {
        (i.account.parent_id if i.partner_id else i.account_id, i.partner_id, i.debit, i.credit)
        for i in entry.items.all()
    }


def _assert_posted(entry, ptx, posted):
    entry.refresh_from_db()
    assert posted == [entry.pk]
    assert entry.status == JournalEntry.Status.POSTED
    assert entry.source_document == ptx


def test_cash_contribution_pays_the_pending_capital_first(accounts, posted_by_service):  # noqa: F811
    Account.objects.get_or_create(
        code=Account.CASH_GROUP_CODE,
        defaults={"name": "Efectivo y Equivalentes", "account_type": AccountType.ASSET},
    )
    cash = _account("1.1.01.950", AccountType.ASSET)
    treasury = TreasuryAccount.objects.create(name="Caja", account=cash, account_type=TreasuryAccount.Type.CASH)
    partner = _partner(EQUITY_SUBSCRIPTION="600")

    ptx = PartnerService.record_capital_contribution(
        partner=partner, amount=Decimal("1000"), date=WHEN, treasury_account_id=treasury.pk
    )

    assert _lines(ptx.journal_entry) == {
        (cash.id, None, Decimal("1000"), 0),
        (accounts.partner_capital_receivable_account_id, partner.id, 0, Decimal("600")),
        (accounts.partner_capital_contribution_account_id, partner.id, 0, Decimal("400")),
    }
    assert ptx.treasury_movement.journal_entry == ptx.journal_entry
    _assert_posted(ptx.journal_entry, ptx, posted_by_service)


def test_subscription(accounts, posted_by_service):  # noqa: F811
    partner = _partner()

    ptx = PartnerService.record_equity_subscription(partner=partner, amount=Decimal("1000"), date=WHEN)

    assert _lines(ptx.journal_entry) == {
        (accounts.partner_capital_receivable_account_id, partner.id, Decimal("1000"), 0),
        (accounts.partner_capital_social_account_id, partner.id, 0, Decimal("1000")),
    }
    _assert_posted(ptx.journal_entry, ptx, posted_by_service)


def test_reduction(accounts, posted_by_service):  # noqa: F811
    partner = _partner(EQUITY_SUBSCRIPTION="1000")

    ptx = PartnerService.record_equity_reduction(partner=partner, amount=Decimal("400"), date=WHEN)

    assert _lines(ptx.journal_entry) == {
        (accounts.partner_capital_social_account_id, partner.id, Decimal("400"), 0),
        (accounts.partner_capital_receivable_account_id, partner.id, 0, Decimal("400")),
    }
    _assert_posted(ptx.journal_entry, ptx, posted_by_service)


def test_transfer_between_partners(accounts, posted_by_service):  # noqa: F811
    seller = _partner(EQUITY_SUBSCRIPTION="1000")
    buyer = _partner("Comprador", "11111111-1")

    seller_tx, buyer_tx = PartnerService.record_equity_transfer(
        seller=seller, buyer=buyer, amount=Decimal("400"), date=WHEN
    )

    assert buyer_tx.journal_entry == seller_tx.journal_entry
    assert _lines(seller_tx.journal_entry) == {
        (accounts.partner_capital_social_account_id, seller.id, Decimal("400"), 0),
        (accounts.partner_capital_social_account_id, buyer.id, 0, Decimal("400")),
    }
    _assert_posted(seller_tx.journal_entry, seller_tx, posted_by_service)


def test_mobilizing_retained_earnings(accounts, posted_by_service):  # noqa: F811
    partner = _partner(RETAINED="1000")

    movements = PartnerService.mobilize_retained_earnings(
        partner=partner, amount_dividend=Decimal("300"), amount_reinvest=Decimal("200"), date=WHEN
    )

    entry = movements[0].journal_entry
    assert _lines(entry) == {
        (accounts.partner_retained_earnings_account_id, partner.id, Decimal("500"), 0),
        (accounts.partner_dividends_payable_account_id, partner.id, 0, Decimal("300")),
        (accounts.partner_capital_contribution_account_id, partner.id, 0, Decimal("200")),
    }
    _assert_posted(entry, movements[0], posted_by_service)
