"""#583, tanda 3: listados de documentos que los datos demo dejan vacíos. Cada fábrica puebla lo que lee la fila."""

import re
from collections import Counter
from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounting.models import Account, AccountType, JournalEntry, JournalItem
from billing.models import Invoice
from billing.note_workflow import NoteWorkflow
from contacts.models import Contact
from inventory.models import (
    InventoryCount,
    InventoryCountLine,
    Product,
    ProductCategory,
    UoM,
    UoMCategory,
    Warehouse,
)
from purchasing.models import (
    PurchaseLine,
    PurchaseOrder,
    PurchaseReceipt,
    PurchaseReceiptLine,
    PurchaseReturn,
    PurchaseReturnLine,
)
from sales.models import SaleOrder, SaleReturn, SaleReturnLine
from treasury.models import (
    Bank,
    BankLoan,
    CreditCardStatement,
    LoanInstallment,
    PaymentMethod,
    TerminalBatch,
    TreasuryAccount,
    TreasuryMovement,
)
from treasury.tests.helpers import make_terminal_provider

pytestmark = pytest.mark.ci_gate

User = get_user_model()
TODAY = date(2026, 3, 2)


@pytest.fixture
def api(db):
    client = APIClient()
    client.force_authenticate(user=User.objects.create_superuser(username="viewer", password="x"))
    return client


def _viewer():
    return User.objects.get(username="viewer")


def _contact(n: int) -> Contact:
    return Contact.objects.create(name=f"Contraparte {n}", tax_id=f"9999999{n}-{n}")


def _product(n: int) -> Product:
    unit = UoM.objects.create(name=f"u{n}", ratio=Decimal("1"), category=UoMCategory.objects.create(name=f"C{n}"))
    return Product.objects.create(
        name=f"Producto {n}", internal_code=f"P-{n}", product_type=Product.Type.STORABLE, uom=unit,
        category=ProductCategory.objects.create(name=f"Familia {n}", prefix=f"F{n}"),
    )


def _warehouse(n: int) -> Warehouse:
    return Warehouse.objects.create(name=f"Bodega {n}", code=f"W{n}")


def _account(n: int, kind: str, **extra) -> TreasuryAccount:
    liability = kind in ("CREDIT_CARD", "LOAN")
    ledger = Account.objects.create(
        name=f"Cuenta {n}", code=f"{'2' if liability else '1'}.1.01.{800 + n}",
        account_type=AccountType.LIABILITY if liability else AccountType.ASSET,
    )
    return TreasuryAccount.objects.create(name=f"Cuenta {kind} {n}", account_type=kind, account=ledger, **extra)


def make_loan(n: int) -> None:
    bank = Bank.objects.create(name=f"Banco {n}", code=f"B{n}")
    checking = _account(n * 2, "CHECKING", bank=bank, account_number=str(n))
    liability = _account(n * 2 + 1, "LOAN", bank=bank)
    loan = BankLoan.objects.create(
        lender=bank, loan_number=f"OP-{n}", currency=BankLoan.Currency.CLP, principal=Decimal("1000"),
        interest_rate=Decimal("1"), rate_basis=BankLoan.RateBasis.MONTHLY,
        amortization_system=BankLoan.AmortizationSystem.FRENCH, term_months=2, start_date=TODAY,
        first_due_date=TODAY, insurance_monthly=0, disbursement_account=checking, liability_account=liability,
        status=BankLoan.Status.ACTIVE, created_by=_viewer(),
    )
    for number in (1, 2):
        movement = None
        if number == 1:
            movement = TreasuryMovement.objects.create(movement_type="OUTBOUND", amount=500, from_account=checking)
        LoanInstallment.objects.create(
            loan=loan, number=number, due_date=TODAY, principal_amount=500, interest_amount=0,
            insurance_amount=0, total_amount=500, outstanding_balance=500 * (2 - number), payment_movement=movement,
        )


def make_card_statement(n: int) -> None:
    bank = Bank.objects.create(name=f"Banco {n}", code=f"B{n}")
    card = _account(n * 2, "CREDIT_CARD", bank=bank, account_number=str(n), card_number=f"40000000000{n}",
                    credit_limit=Decimal("5000"))
    checking = _account(n * 2 + 1, "CHECKING", bank=bank, account_number=f"C{n}")
    movement = TreasuryMovement.objects.create(movement_type="OUTBOUND", amount=100, from_account=checking)
    CreditCardStatement.objects.create(
        card_account=card, period_year=2026, period_month=n, cut_off_date=TODAY, due_date=TODAY,
        billed_amount=Decimal("100"), payment_account=checking, payment_movement=movement,
        charges_movement=movement, created_by=_viewer(),
    )


def make_terminal_batch(n: int) -> None:
    bank = Bank.objects.create(name=f"Banco {n}", code=f"B{n}")
    account = _account(n, "CHECKING", bank=bank, account_number=str(n))
    method = PaymentMethod.objects.create(name=f"Terminal {n}", method_type="CREDIT_CARD", treasury_account=account)
    entry = JournalEntry.objects.create(description="Abono")
    partner = _contact(n + 30)
    for side in ("debit", "credit"):
        JournalItem.objects.create(entry=entry, account=account.account, partner=partner, **{side: 100})
    batch = TerminalBatch.objects.create(
        provider=make_terminal_provider(name=f"Proveedor {n}"), payment_method=method, sales_date=TODAY,
        settlement_date=TODAY, gross_amount=100, commission_base=0, commission_tax=0, commission_total=0,
        net_amount=100, settlement_journal_entry=entry,
        supplier_invoice=Invoice.objects.create(dte_type=Invoice.DTEType.FACTURA, number=f"T-{n}", contact=_contact(n)),
    )
    TreasuryMovement.objects.create(movement_type="INBOUND", amount=100, to_account=account, terminal_batch=batch)


def make_inventory_count(n: int) -> None:
    count = InventoryCount.objects.create(
        warehouse=_warehouse(n), status=InventoryCount.Status.IN_PROGRESS, created_by=_viewer()
    )
    InventoryCountLine.objects.create(
        count=count, product=_product(n), theoretical_qty=10, counted_qty=8, unit_cost=100
    )


def make_sale_return(n: int) -> None:
    product = _product(n)
    order = SaleOrder.objects.create(customer=_contact(n), status=SaleOrder.Status.CONFIRMED)
    document = SaleReturn.objects.create(sale_order=order, warehouse=_warehouse(n), date=TODAY)
    SaleReturnLine.objects.create(return_doc=document, product=product, uom=product.uom, quantity=1, unit_price=10)


def _purchase(n: int) -> tuple[PurchaseOrder, PurchaseLine]:
    product = _product(n)
    order = PurchaseOrder.objects.create(number=f"PO-{n}", supplier=_contact(n))
    line = PurchaseLine.objects.create(order=order, product=product, quantity=2, uom=product.uom, unit_cost=10)
    return order, line


def make_receipt(n: int) -> None:
    order, line = _purchase(n)
    receipt = PurchaseReceipt.objects.create(purchase_order=order, warehouse=_warehouse(n), receipt_date=TODAY)
    PurchaseReceiptLine.objects.create(
        receipt=receipt, purchase_line=line, product=line.product, uom=line.uom, quantity_received=1, unit_cost=10
    )


def make_purchase_return(n: int) -> None:
    order, line = _purchase(n)
    document = PurchaseReturn.objects.create(
        purchase_order=order, warehouse=_warehouse(n), date=TODAY, number=f"DV-{n}"
    )
    PurchaseReturnLine.objects.create(return_doc=document, product=line.product, uom=line.uom, quantity=1)


def make_purchase_fulfillment(n: int) -> None:
    make_receipt(n)
    make_purchase_return(n + 10)


def make_note_workflow(n: int) -> None:
    contact = _contact(n)
    order = SaleOrder.objects.create(customer=contact)
    original = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA, number=f"F-{n}", sale_order=order, contact=contact, total=100,
        status=Invoice.Status.POSTED,
    )
    note = Invoice.objects.create(
        dte_type=Invoice.DTEType.NOTA_CREDITO, number=f"NC-{n}", sale_order=order, contact=contact, total=50
    )
    NoteWorkflow.objects.create(invoice=note, corrected_invoice=original, sale_order=order, created_by=_viewer())


LISTS = [
    ("/api/treasury/loans/", make_loan),
    ("/api/treasury/loan-installments/", make_loan),
    ("/api/treasury/card-statements/", make_card_statement),
    ("/api/treasury/terminal-batches/", make_terminal_batch),
    ("/api/inventory/counts/", make_inventory_count),
    ("/api/sales/returns/", make_sale_return),
    ("/api/purchasing/receipts/", make_receipt),
    ("/api/purchasing/returns/", make_purchase_return),
    ("/api/purchasing/fulfillment/", make_purchase_fulfillment),
    ("/api/billing/note-workflows/", make_note_workflow),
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
