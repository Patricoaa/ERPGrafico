"""Comprobantes, informes y liquidación (ADR-0169 fase 4).

Cada documento se arma con su builder y renderiza en el marco común; los que tienen líneas no
consultan por línea (ADR-0118): el número de consultas con 1 línea es el mismo que con 4.
"""

from datetime import date
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from core.documents.output import PrintableParamsError, build_document
from core.documents.output.formatting import amount_in_words
from core.documents.output.renderer import render_html
from core.models import CompanySettings, DocumentSettings


def _render(label: str, pk: int, query=None) -> str:
    doc = build_document(label, pk, query)
    assert doc is not None
    return render_html(doc, company=CompanySettings.get_solo(), settings=DocumentSettings.get_solo())


def _queries(label: str, pk: int, query=None) -> int:
    with CaptureQueriesContext(connection) as ctx:
        build_document(label, pk, query)
    return len(ctx.captured_queries)


# ── fixtures ─────────────────────────────────────────────────────────────────

@pytest.fixture
def movement(db, contact, treasury_account, invoice):
    from treasury.models import TreasuryMovement

    return TreasuryMovement.objects.create(
        movement_type="INBOUND", payment_method="TRANSFER", to_account=treasury_account, amount=Decimal("491470"),
        date=date(2026, 11, 30), contact=contact, invoice=invoice, transaction_number="TRX-77", status="POSTED",
    )


@pytest.fixture
def check(db, bank, contact, treasury_account):
    from treasury.models import Check

    return Check.objects.create(
        direction="RECEIVED", status="IN_PORTFOLIO", bank=bank, check_number="000123", amount=Decimal("150000"),
        issue_date=date(2026, 11, 30), due_date=date(2026, 12, 30), counterparty=contact,
        portfolio_account=treasury_account,
    )


@pytest.fixture
def terminal_batch(db, supplier_contact, account_asset, treasury_account):
    from treasury.models import (
        PaymentMethod,
        PaymentTerminalDevice,
        PaymentTerminalProvider,
        TerminalBatch,
    )

    provider = PaymentTerminalProvider.objects.create(
        name="Proveedor POS", supplier=supplier_contact, receivable_account=account_asset,
        commission_expense_account=account_asset, commission_iva_account=account_asset,
    )
    device = PaymentTerminalDevice.objects.create(name="Terminal 1", serial_number="SN-001", provider=provider)
    method = PaymentMethod.objects.create(
        name="TC", method_type="CARD_TERMINAL", treasury_account=treasury_account, linked_terminal_device=device
    )
    return TerminalBatch.objects.create(
        provider=provider, payment_method=method, sales_date=date(2026, 11, 29), settlement_date=date(2026, 11, 30),
        gross_amount=Decimal("100000"),
        commission_base=Decimal("2000"), commission_tax=Decimal("380"), commission_total=Decimal("2380"),
        net_amount=Decimal("97620"),
    )


@pytest.fixture
def bank_statement(db, treasury_account, django_user_model):
    from treasury.models import BankStatement

    return BankStatement.objects.create(
        imported_by=django_user_model.objects.create_user("importador", password="x"),
        treasury_account=treasury_account, statement_date=date(2026, 11, 30), period_start=date(2026, 11, 1),
        period_end=date(2026, 11, 30), opening_balance=Decimal("1000000"), closing_balance=Decimal("1200000"),
    )


@pytest.fixture
def pos_session(db, cash_account, django_user_model):
    from treasury.models import POSSession, POSSessionAudit

    user = django_user_model.objects.create_user("cajero", password="x", first_name="Ana", last_name="Caja")
    session = POSSession.objects.create(
        user=user, treasury_account=cash_account, status="CLOSED", opening_balance=Decimal("50000"),
        closed_at=timezone.now(),
    )
    POSSessionAudit.objects.create(
        session=session, expected_amount=Decimal("50000"), actual_amount=Decimal("49000"), difference=Decimal("-1000"),
    )
    return session


@pytest.fixture
def payroll(db, employee, payroll_concept):
    from hr.models import Payroll, PayrollItem

    payroll = Payroll.objects.create(
        employee=employee, period_year=2026, period_month=11, base_salary=Decimal("800000"), agreed_days=30,
        worked_days=30, total_haberes=Decimal("800000"), total_descuentos=Decimal("150000"),
        net_salary=Decimal("650000"),
    )
    PayrollItem.objects.create(payroll=payroll, concept=payroll_concept, amount=Decimal("800000"))
    return payroll


@pytest.fixture
def employee_movement(db, employee):
    from hr.models import EmployeeMovement

    return EmployeeMovement.objects.create(employee=employee, kind="ADVANCE", date=date(2026, 11, 15), amount=Decimal("100000"))


@pytest.fixture
def distribution(db, contact):
    from contacts.partner_models import ProfitDistributionResolution

    return ProfitDistributionResolution.objects.create(
        fiscal_year=2025, resolution_date=date(2026, 4, 30), net_result=Decimal("40000000"), status="DRAFT",
    )


@pytest.fixture
def journal_entry(db, account_asset, account_income):
    from accounting.models import JournalEntry
    from accounting.services import JournalEntryService

    entry = JournalEntry.objects.create(date=date(2026, 11, 30), description="Venta de prueba", reference="FAC-1", status="DRAFT")
    entry.items.create(account=account_asset, debit=Decimal("1190"), credit=Decimal("0"))
    entry.items.create(account=account_income, debit=Decimal("0"), credit=Decimal("1190"))
    JournalEntryService.post_entry(entry)
    return entry


@pytest.fixture
def accounting_period(db, journal_entry):
    from tax.models import AccountingPeriod

    period = AccountingPeriod.objects.filter(year=2026, month=11).first() or AccountingPeriod.objects.create(year=2026, month=11)
    journal_entry.accounting_period = period
    journal_entry.save(update_fields=["accounting_period"])
    return period


@pytest.fixture
def f29(db):
    from tax.models import F29Declaration, TaxPeriod

    period = TaxPeriod.objects.filter(year=2026, month=10).first() or TaxPeriod.objects.create(year=2026, month=10)
    return F29Declaration.objects.create(
        tax_period=period, sales_taxed=Decimal("1000000"), purchases_taxed=Decimal("400000"), ppm_amount=Decimal("10000"),
    )


# ── render ───────────────────────────────────────────────────────────────────

@pytest.mark.django_db
@pytest.mark.parametrize(
    ("label", "fixture", "expected"),
    [
        ("treasury.treasurymovement", "movement", "Comprobante de cobro"),
        ("treasury.check", "check", "Comprobante de cheque recibido"),
        ("treasury.terminalbatch", "terminal_batch", "Neto liquidado"),
        ("treasury.bankstatement", "bank_statement", "Cartola bancaria"),
        ("treasury.possession", "pos_session", "Informe de cierre (Z)"),
        ("hr.payroll", "payroll", "Líquido a percibir"),
        ("hr.employeemovement", "employee_movement", "Comprobante de anticipo"),
        ("contacts.profitdistributionresolution", "distribution", "Distribución por socio"),
        ("accounting.journalentry", "journal_entry", "Partidas"),
        ("tax.accountingperiod", "accounting_period", "Asientos del período"),
        ("tax.f29declaration", "f29", "Total a pagar"),
    ],
)
def test_document_renders_in_common_frame(request, label, fixture, expected):
    obj = request.getfixturevalue(fixture)

    html = _render(label, obj.pk)

    assert 'class="doc-head"' in html
    assert expected in html


@pytest.mark.django_db
def test_voucher_shows_amount_in_words(movement):
    html = _render("treasury.treasurymovement", movement.pk)

    assert "$491.470" in html
    assert "Cuatrocientos noventa y un mil cuatrocientos setenta pesos" in html
    assert movement.invoice.display_id in html


@pytest.mark.parametrize(
    ("amount", "words"),
    [
        (0, "Cero pesos"),
        (1, "Un peso"),
        (21, "Veintiún pesos"),
        (100, "Cien pesos"),
        (101, "Ciento un pesos"),
        (1000, "Mil pesos"),
        (21000, "Veintiún mil pesos"),
        (1_000_000, "Un millón de pesos"),
        (2_500_000, "Dos millones quinientos mil pesos"),
        (31_031_031, "Treinta y un millones treinta y un mil treinta y un pesos"),
    ],
)
def test_amount_in_words(amount, words):
    assert amount_in_words(amount) == words


@pytest.mark.django_db
def test_pos_report_open_session_is_partial_without_signatures(pos_session):
    pos_session.status = "OPEN"
    pos_session.closed_at = None
    pos_session.save(update_fields=["status", "closed_at"])

    html = _render("treasury.possession", pos_session.pk)

    assert "Informe parcial (X)" in html
    assert "Arqueo" not in html
    assert 'class="block block-signatures"' not in html


@pytest.mark.django_db
def test_payroll_groups_earnings_and_deductions(payroll, account_income):
    from hr.models import PayrollConcept, PayrollItem

    afp = PayrollConcept.objects.create(name="AFP", category="DESCUENTO_LEGAL_TRABAJADOR", account=account_income)
    PayrollItem.objects.create(payroll=payroll, concept=afp, amount=Decimal("150000"))

    html = _render("hr.payroll", payroll.pk)

    assert "Haberes" in html and "Descuentos" in html
    assert "Subtotal descuentos" in html
    assert "$650.000" in html


# ── libro mayor con rango ────────────────────────────────────────────────────

@pytest.mark.django_db
def test_ledger_prints_requested_period(journal_entry, account_asset):
    html = _render("accounting.account", account_asset.pk, {"start_date": "2026-11-01", "end_date": "2026-11-30"})

    assert "Libro mayor" in html
    assert "01/11/2026 al 30/11/2026" in html
    assert "Venta de prueba" in html


@pytest.mark.django_db
def test_ledger_rejects_invalid_range(account_asset):
    with pytest.raises(PrintableParamsError):
        build_document("accounting.account", account_asset.pk, {"start_date": "2026-12-01", "end_date": "2026-11-01"})
    with pytest.raises(PrintableParamsError):
        build_document("accounting.account", account_asset.pk, {"start_date": "ayer"})


@pytest.mark.django_db
def test_pdf_endpoint_returns_400_for_invalid_params(api_client, account_asset):
    response = api_client.get(f"/api/core/documents/accounting.account/{account_asset.pk}/pdf/?start_date=ayer")

    assert response.status_code == 400


# ── consultas constantes (ADR-0118) ──────────────────────────────────────────

@pytest.mark.django_db
def test_query_count_does_not_grow_with_lines(
    journal_entry, account_asset, account_income, payroll, payroll_concept, bank_statement, accounting_period, terminal_batch, cash_account
):
    from accounting.models import JournalEntry
    from accounting.services import JournalEntryService
    from hr.models import PayrollItem
    from treasury.models import BankStatementLine, TreasuryMovement

    counter = iter(range(100))

    def add_lines(n: int) -> None:
        for _ in range(n):
            i = next(counter)
            PayrollItem.objects.create(payroll=payroll, concept=payroll_concept, amount=Decimal("1000"))
            BankStatementLine.objects.create(
                statement=bank_statement, line_number=i + 10, transaction_date=date(2026, 11, 3), description="Abono",
                credit=Decimal("100"), balance=Decimal("100"),
            )
            entry = JournalEntry.objects.create(date=date(2026, 11, 2), description="Otro", status="DRAFT", accounting_period=accounting_period)
            entry.items.create(account=account_asset, debit=Decimal("10"), credit=0)
            entry.items.create(account=account_income, debit=0, credit=Decimal("10"))
            JournalEntryService.post_entry(entry)
            TreasuryMovement.objects.create(
                movement_type="INBOUND", payment_method="CARD_TERMINAL", to_account=cash_account, amount=Decimal("100"),
                date=date(2026, 11, 29), terminal_batch=terminal_batch, status="POSTED",
            )

    documents = [
        ("accounting.journalentry", journal_entry.pk, None),
        ("accounting.account", account_asset.pk, {"start_date": "2026-11-01", "end_date": "2026-11-30"}),
        ("hr.payroll", payroll.pk, None),
        ("treasury.bankstatement", bank_statement.pk, None),
        ("tax.accountingperiod", accounting_period.pk, None),
        ("treasury.terminalbatch", terminal_batch.pk, None),
    ]
    add_lines(1)
    for label, pk, query in documents:
        build_document(label, pk, query)  # la primera lectura cachea los singletons de configuración
    baseline = {label: _queries(label, pk, query) for label, pk, query in documents}

    add_lines(3)

    assert {label: _queries(label, pk, query) for label, pk, query in documents} == baseline
