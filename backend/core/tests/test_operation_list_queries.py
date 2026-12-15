"""#583, tanda 2: listados de documentos que crecen con la operación. Cada fábrica puebla lo que lee la fila."""

import re
from collections import Counter
from datetime import date, datetime
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountType, RCVDocument, RCVImport
from billing.models import Invoice, InvoiceLine
from contacts.models import Contact
from inventory.models import Product, ProductCategory, UoM, UoMCategory, Warehouse
from purchasing.models import PurchaseOrder
from sales.models import SaleDelivery, SaleDeliveryLine, SaleLine, SaleOrder
from treasury.models import (
    Bank,
    BankStatement,
    BankStatementLine,
    Check,
    TerminalSale,
    TerminalSalePayout,
    TerminalSettlement,
    TerminalSettlementAdjustment,
    TreasuryAccount,
    TreasuryMovement,
)
from treasury.tests.helpers import make_terminal_provider
from workflow.models import Notification

pytestmark = pytest.mark.ci_gate

User = get_user_model()


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(user=User.objects.create_superuser(username="viewer", password="x"))
    return client


def _contact(n: int) -> Contact:
    return Contact.objects.create(name=f"Contraparte {n}", tax_id=f"8888888{n}-{n}")


def _order(n: int) -> tuple[SaleOrder, SaleLine]:
    unit = UoM.objects.create(
        name=f"u{n}", ratio=Decimal("1"), category=UoMCategory.objects.create(name=f"C{n}")
    )
    product = Product.objects.create(
        name=f"Producto {n}",
        internal_code=f"P-{n}",
        product_type=Product.Type.STORABLE,
        uom=unit,
        category=ProductCategory.objects.create(name=f"Familia {n}", prefix=f"F{n}"),
    )
    order = SaleOrder.objects.create(customer=_contact(n), status=SaleOrder.Status.CONFIRMED)
    line = SaleLine.objects.create(
        order=order, product=product, uom=unit, quantity=2, unit_price=Decimal("100")
    )
    return order, line


def _account(n: int) -> TreasuryAccount:
    bank = Bank.objects.create(name=f"Banco {n}", code=f"B{n}")
    ledger = Account.objects.create(
        name=f"Banco {n}", code=f"1.1.01.{700 + n}", account_type=AccountType.ASSET
    )
    return TreasuryAccount.objects.create(
        name=f"Cuenta {n}",
        account_type="CHECKING",
        account=ledger,
        bank=bank,
        account_number=str(n),
    )


def make_invoice(n: int) -> None:
    order, line = _order(n)
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA,
        number=f"F-{n}",
        status=Invoice.Status.POSTED,
        sale_order=order,
        contact=order.customer,
        total=Decimal("200"),
    )
    InvoiceLine.objects.create(
        invoice=invoice,
        sale_line=line,
        product=line.product,
        quantity=2,
        uom=line.uom,
        unit_price=100,
    )
    TreasuryMovement.objects.create(
        movement_type="INBOUND", amount=50, invoice=invoice, sale_order=order
    )
    purchase = PurchaseOrder.objects.create(supplier=_contact(n + 20))
    Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA, number=f"C-{n}", purchase_order=purchase, total=100
    )


def make_movement(n: int) -> None:
    order, _ = _order(n)
    account = _account(n)
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA, number=f"F-{n}", sale_order=order, contact=order.customer
    )
    statement = BankStatement.objects.create(
        treasury_account=account,
        statement_date=date.today(),
        opening_balance=0,
        closing_balance=0,
        imported_by=User.objects.get(username="viewer"),
        status="DRAFT",
    )
    movement = TreasuryMovement.objects.create(
        movement_type="INBOUND",
        amount=100,
        to_account=account,
        invoice=invoice,
        sale_order=order,
        contact=order.customer,
        created_by=User.objects.get(username="viewer"),
    )
    movement.bank_statement_line = BankStatementLine.objects.create(
        statement=statement,
        line_number=1,
        transaction_date=date.today(),
        description="Abono",
        debit=0,
        credit=100,
        balance=0,
    )
    movement.save()


def make_delivery(n: int) -> None:
    order, line = _order(n)
    delivery = SaleDelivery.objects.create(
        sale_order=order,
        warehouse=Warehouse.objects.create(name=f"Bodega {n}", code=f"W{n}"),
        delivery_date=date.today(),
    )
    SaleDeliveryLine.objects.create(
        delivery=delivery,
        sale_line=line,
        product=line.product,
        uom=line.uom,
        quantity=1,
        unit_price=100,
    )


def make_statement(n: int) -> None:
    make_movement(n)


def make_check(n: int) -> None:
    order, _ = _order(n)
    account = _account(n)
    Check.objects.create(
        direction=Check.Direction.RECEIVED,
        bank=account.bank,
        check_number=str(n),
        amount=100,
        issue_date=date.today(),
        due_date=date.today(),
        counterparty=order.customer,
        sale_order=order,
        portfolio_account=account,
        deposit_account=account,
    )


def make_terminal_sale(n: int) -> None:
    TerminalSale.objects.create(
        provider=make_terminal_provider(name=f"Proveedor {n}"),
        natural_key=str(n),
        serial_number="S",
        sale_id=str(n),
        sequence_number=str(n),
        payment_type=TerminalSale.PaymentType.DEBIT,
        transaction_at=timezone.make_aware(datetime(2026, 3, 2, 12)),
    )


def make_terminal_settlement(n: int) -> None:
    TerminalSettlement.objects.create(
        provider=make_terminal_provider(name=f"Proveedor abono {n}"),
        external_id=str(n),
        source=TerminalSettlement.Source.AUTO,
        settlement_date=date(2026, 3, 2),
    )


def make_terminal_settlement_adjustment(n: int) -> None:
    provider = make_terminal_provider(name=f"Proveedor ajuste {n}")
    settlement = TerminalSettlement.objects.create(
        provider=provider,
        external_id=str(n),
        source=TerminalSettlement.Source.AUTO,
        status=TerminalSettlement.Status.CONFIRMED,
        settlement_date=date(2026, 3, 2),
    )
    sale = TerminalSale.objects.create(
        provider=provider,
        natural_key=f"aj{n}",
        serial_number="S",
        sale_id=f"aj{n}",
        sequence_number=str(n),
        payment_type=TerminalSale.PaymentType.DEBIT,
        status=TerminalSale.Status.REVERSED,
        transaction_at=timezone.make_aware(datetime(2026, 3, 2, 12)),
    )
    payout = TerminalSalePayout.objects.create(
        sale=sale, settlement=settlement, external_id=str(n), amount=1000
    )
    TerminalSettlementAdjustment.objects.create(
        provider=provider,
        settlement=settlement,
        payout=payout,
        kind=TerminalSettlementAdjustment.Kind.REVERSED_SALE,
        amount=1000,
    )


def make_rcv_document(n: int) -> None:
    rcv_import = RCVImport.objects.create(
        direction=RCVDocument._meta.get_field("direction").choices[0][0],
        year=2026,
        month=n,
        trigger=RCVImport.Trigger.MANUAL,
        status=RCVImport.Status.SUCCESS,
    )
    RCVDocument.objects.create(
        direction=rcv_import.direction,
        company_rut="11111111-1",
        period=rcv_import.period,
        dte_type=33,
        folio=n,
        counterparty_rut="8973356-1",
        counterparty_name="Proveedor",
        issue_date=date(2026, n, 5),
        total_amount=11900,
        raw={},
        first_import=rcv_import,
        last_import=rcv_import,
    )


def make_notification(n: int) -> None:
    Notification.objects.create(
        user=User.objects.get(username="viewer"), title=f"Aviso {n}", message="Texto"
    )


LISTS = [
    ("/api/billing/invoices/", make_invoice),
    ("/api/treasury/movements/", make_movement),
    ("/api/sales/deliveries/", make_delivery),
    ("/api/treasury/statements/", make_statement),
    ("/api/treasury/statement-lines/", make_statement),
    ("/api/treasury/checks/", make_check),
    ("/api/treasury/terminal-sales/", make_terminal_sale),
    ("/api/treasury/terminal-settlements/", make_terminal_settlement),
    ("/api/treasury/terminal-settlement-adjustments/", make_terminal_settlement_adjustment),
    ("/api/accounting/rcv-documents/", make_rcv_document),
    ("/api/workflow/notifications/", make_notification),
]


def _list(api, url: str) -> tuple[int, list]:
    with CaptureQueriesContext(connection) as captured:
        response = api.get(url, {"page_size": 50})
    assert response.status_code == 200, response.content[:300]
    data = response.data
    return len(captured), data["results"] if isinstance(data, dict) else data


def _repeated(api, url: str) -> str:
    with CaptureQueriesContext(connection) as captured:
        api.get(url, {"page_size": 50})
    shapes = Counter(re.sub(r"'[^']*'|\b\d+\b", "?", query["sql"]) for query in captured)
    return "\n".join(f"{count}x {sql[-200:]}" for sql, count in shapes.most_common(6) if count > 1)


@pytest.mark.parametrize(("url", "make"), LISTS, ids=[url for url, _ in LISTS])
def test_list_query_count_does_not_grow_with_rows(api, url, make):
    make(1)
    _list(api, url)  # first-request-only queries
    one, rows = _list(api, url)
    before = len(rows)

    for n in range(2, 6):
        make(n)
    many, rows = _list(api, url)

    assert len(rows) >= before + 4
    assert many <= one, _repeated(api, url)


def test_statement_list_counts_match_the_model(api):
    make_statement(1)
    statement = BankStatement.objects.get()
    for number, state in (
        (2, "RECONCILED"),
        (3, "EXCLUDED"),
        (4, "RECONCILED"),
        (5, "UNRECONCILED"),
    ):
        BankStatementLine.objects.create(
            statement=statement,
            line_number=number,
            transaction_date=date.today(),
            description="Mov",
            debit=0,
            credit=1,
            balance=0,
            reconciliation_status=state,
        )
    BankStatement.objects.filter(pk=statement.pk).update(total_lines=5)
    statement.refresh_from_db()

    (row,) = _list(api, "/api/treasury/statements/")[1]

    assert (row["reconciled_lines"], row["excluded_lines"]) == (
        statement.reconciled_lines,
        statement.excluded_lines,
    )
    assert row["reconciled_lines"] == 2
    assert row["reconciliation_progress"] == statement.reconciliation_progress
