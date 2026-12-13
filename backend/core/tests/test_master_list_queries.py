"""#583, tanda 4: maestros y listados de RR.HH., impuestos, inventario, tesorería y flujo de trabajo.

Cada fábrica puebla las relaciones que lee la fila. Las configuraciones de una sola fila están
exentas en ``test_list_query_coverage.py``.
"""

import re
from collections import Counter
from datetime import date, timedelta
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import (
    Account,
    AccountType,
    Budget,
    BudgetItem,
    FiscalYear,
    JournalEntry,
    RCVApiKey,
    RCVImport,
)
from billing.models import Invoice
from contacts.models import Contact
from contacts.partner_models import ProfitDistributionResolution
from hr.models import (
    AFP,
    Absence,
    Employee,
    EmployeeMovement,
    Payroll,
    PayrollConcept,
    PayrollItem,
    PayrollPayment,
)
from inventory.models import (
    Location,
    PricingRule,
    Product,
    ProductAttribute,
    ProductCategory,
    StockMove,
    Subscription,
    UoM,
    UoMCategory,
    Warehouse,
)
from sales.models import DraftCart
from tax.models import AccountingPeriod, F29Declaration, F29Payment, FiscalMatch, TaxPeriod
from treasury.models import (
    Bank,
    PaymentTerminalDevice,
    POSSession,
    POSTerminal,
    ReconciliationSettings,
    TerminalSyncRun,
    TreasuryAccount,
    TreasuryMovement,
)
from treasury.tests.helpers import make_terminal_provider
from workflow.comments.services import CommentService
from workflow.models import ApprovalPolicy, TaskAssignmentRule

pytestmark = pytest.mark.ci_gate

User = get_user_model()
TODAY = date(2026, 3, 2)


@pytest.fixture
def api(db, settings, tmp_path):
    settings.MEDIA_ROOT = str(tmp_path)
    client = APIClient()
    client.force_authenticate(user=User.objects.create_superuser(username="viewer", password="x"))
    return client


def _user(n: int):
    user = User.objects.create_user(username=f"persona{n}", password="x")
    user.groups.add(Group.objects.create(name=f"Equipo {n}"))
    return user


def _viewer():
    return User.objects.get(username="viewer")


def _contact(n: int) -> Contact:
    return Contact.objects.create(name=f"Contraparte {n}", tax_id=f"8888888{n}-{n}")


def _ledger(n: int, kind=AccountType.ASSET, **extra) -> Account:
    prefix = {"ASSET": "1", "LIABILITY": "2", "EXPENSE": "5", "INCOME": "4"}[kind]
    return Account.objects.create(
        name=f"Cuenta {kind} {n}", code=f"{prefix}.7.{n:03d}.{n}", account_type=kind, **extra
    )


def _product(n: int, **extra) -> Product:
    unit = UoM.objects.create(
        name=f"u{n}", ratio=Decimal("1"), category=UoMCategory.objects.create(name=f"C{n}")
    )
    return Product.objects.create(
        name=f"Producto {n}",
        internal_code=f"M-{n}",
        uom=unit,
        category=ProductCategory.objects.create(name=f"Familia {n}", prefix=f"M{n}"),
        **{"product_type": Product.Type.STORABLE, **extra},
    )


def _entry(n: int) -> JournalEntry:
    return JournalEntry.objects.create(description=f"Asiento {n}")


def _cash(n: int) -> TreasuryAccount:
    return TreasuryAccount.objects.create(
        name=f"Caja {n}", account_type="CASH", account=_ledger(n + 100)
    )


def _employee(n: int) -> Employee:
    afp = AFP.objects.create(
        name=f"AFP {n}", slug=f"afp-{n}", percentage=10, account=_ledger(n, AccountType.LIABILITY)
    )
    return Employee.objects.create(contact=_contact(n), afp=afp, base_salary=1000, start_date=TODAY)


def _concept(n: int) -> PayrollConcept:
    return PayrollConcept.objects.create(
        name=f"Concepto {n}",
        category=PayrollConcept.Category.HABER_IMPONIBLE,
        account=_ledger(n + 300, AccountType.EXPENSE),
    )


def _payroll(n: int) -> Payroll:
    payroll = Payroll.objects.create(
        employee=_employee(n), period_year=2026, period_month=3, journal_entry=_entry(n)
    )
    PayrollItem.objects.create(payroll=payroll, concept=_concept(n), amount=1000)
    PayrollPayment.objects.create(
        payroll=payroll, amount=1000, date=TODAY, journal_entry=_entry(n + 50)
    )
    return payroll


def make_payroll_item(n: int) -> None:
    payroll = Payroll.objects.first() or _payroll(90)
    PayrollItem.objects.create(payroll=payroll, concept=_concept(n), amount=1000)


def _declaration(n: int) -> F29Declaration:
    period = TaxPeriod.objects.create(year=2026, month=n)
    declaration = F29Declaration.objects.create(tax_period=period, journal_entry=_entry(n))
    F29Payment.objects.create(
        declaration=declaration,
        amount=100,
        payment_date=TODAY,
        treasury_account=_cash(n),
        journal_entry=_entry(n + 50),
    )
    return declaration


def _session(n: int) -> POSSession:
    account = _cash(n)
    terminal = POSTerminal.objects.create(name=f"POS {n}", default_treasury_account=account)
    return POSSession.objects.create(
        terminal=terminal, treasury_account=account, user=_user(n), opening_balance=0
    )


def make_draft(n: int) -> None:
    session = POSSession.objects.first() or _session(90)
    DraftCart.objects.create(
        pos_session=session,
        created_by=_user(n),
        last_modified_by=_user(n + 40),
        customer=_contact(n),
        items=[],
        session_local_id=n,
        locked_by=_user(n + 60),
        locked_at=timezone.now(),
        lock_session_key=f"k{n}",
    )


def make_comment(n: int) -> None:
    target = Contact.objects.filter(name="Comentado").first() or Contact.objects.create(
        name="Comentado", tax_id="7777777-7"
    )
    author = _user(n)
    file = SimpleUploadedFile(f"nota{n}.pdf", b"%PDF-1.4", content_type="application/pdf")
    root = CommentService.create(
        target=_target(target), user=author, text=f"Hola {n}", files=[file]
    )
    CommentService.create(
        target=_target(target), user=_viewer(), text="Respuesta", parent=root, files=[]
    )


def _target(contact):
    from workflow.comments.targets import resolve_target

    return resolve_target("contacts.contact", contact.pk)


def make_stock_move(n: int) -> None:
    product = _product(n)
    source = Location.objects.create(
        name=f"Desde {n}", location_type="INTERNAL", warehouse=_warehouse(n)
    )
    destination = Location.objects.create(
        name=f"Hacia {n}", location_type="INTERNAL", warehouse=_warehouse(n + 40)
    )
    StockMove.objects.create(
        product=product,
        uom=product.uom,
        source_uom=product.uom,
        quantity=1,
        date=TODAY,
        source_location=source,
        destination_location=destination,
        journal_entry=_entry(n),
    )


def _warehouse(n: int) -> Warehouse:
    return Warehouse.objects.create(name=f"Bodega {n}", code=f"M{n}")


MAKERS = {
    "/api/accounting/rcv-api-keys/": lambda n: RCVApiKey.objects.create(key_encrypted=f"k{n}"),
    "/api/accounting/rcv-imports/": lambda n: RCVImport.objects.create(
        direction=RCVImport.Direction.SALES,
        year=2026,
        month=n,
        trigger=RCVImport.Trigger.MANUAL,
        triggered_by=_user(n),
        api_key=RCVApiKey.objects.create(key_encrypted=f"k{n}"),
    ),
    "/api/accounting/accounts/": lambda n: _ledger(n, parent=_ledger(n + 500)),
    "/api/accounting/budgets/": lambda n: BudgetItem.objects.create(
        budget=Budget.objects.create(name=f"P{n}", start_date=TODAY, end_date=TODAY),
        account=_ledger(n),
        amount=1,
    ),
    "/api/accounting/budget-items/": lambda n: BudgetItem.objects.create(
        budget=Budget.objects.create(name=f"P{n}", start_date=TODAY, end_date=TODAY),
        account=_ledger(n),
        amount=1,
    ),
    "/api/accounting/fiscal-years/": lambda n: FiscalYear.objects.create(
        year=2000 + n,
        start_date=date(2000 + n, 1, 1),
        end_date=date(2000 + n, 12, 31),
        closing_entry=_entry(n),
        opening_entry=_entry(n + 50),
        closed_by=_user(n),
    ),
    "/api/contacts/profit-distributions/": lambda n: ProfitDistributionResolution.objects.create(
        fiscal_year=2000 + n,
        resolution_date=TODAY,
        net_result=1,
        approved_by=_user(n),
        executed_by=_user(n + 40),
        created_by=_user(n + 60),
        journal_entry=_entry(n),
        fiscal_year_obj=FiscalYear.objects.create(
            year=2000 + n, start_date=date(2000 + n, 1, 1), end_date=date(2000 + n, 12, 31)
        ),
    ),
    "/api/core/groups/": _user,
    "/api/hr/afps/": _employee,
    "/api/hr/employees/": _employee,
    "/api/hr/absences/": lambda n: Absence.objects.create(
        employee=_employee(n),
        absence_type=Absence.AbsenceType.AUSENTISMO,
        start_date=TODAY,
        end_date=TODAY,
        days=1,
    ),
    "/api/hr/employee-movements/": lambda n: EmployeeMovement.objects.create(
        employee=_employee(n),
        kind=EmployeeMovement.Kind.values[0],
        date=TODAY,
        amount=1,
        journal_entry=_entry(n),
    ),
    "/api/hr/concepts/": _concept,
    "/api/hr/payrolls/": _payroll,
    "/api/hr/payrolls/1/items/": make_payroll_item,
    "/api/hr/payroll-payments/": _payroll,
    "/api/inventory/subscriptions/": lambda n: Subscription.objects.create(
        product=_product(n, product_type=Product.Type.SUBSCRIPTION),
        supplier=_contact(n),
        start_date=TODAY,
        next_payment_date=TODAY + timedelta(days=30),
        amount=1,
    ),
    "/api/inventory/categories/": lambda n: ProductCategory.objects.create(
        name=f"Sub {n}",
        prefix=f"S{n}",
        parent=ProductCategory.objects.create(name=f"Raíz {n}", prefix=f"R{n}"),
        asset_account=_ledger(n),
        income_account=_ledger(n, AccountType.INCOME),
        expense_account=_ledger(n, AccountType.EXPENSE),
    ),
    "/api/inventory/pricing-rules/": lambda n: PricingRule.objects.create(
        name=f"Regla {n}", product=(p := _product(n)), uom=p.uom, fixed_price=1
    ),
    "/api/inventory/attributes/": lambda n: ProductAttribute.objects.create(
        name=f"Atributo {n}"
    ).values.create(value="a"),
    "/api/inventory/moves/": make_stock_move,
    "/api/inventory/uom-categories/": _product,
    "/api/inventory/warehouses/": _warehouse,
    "/api/sales/pos-drafts/": make_draft,
    "/api/tax/fiscal-matches/": lambda n: FiscalMatch.objects.create(
        direction=FiscalMatch.Direction.SALE,
        issue_date=TODAY,
        invoice=Invoice.objects.create(
            dte_type=Invoice.DTEType.FACTURA, number=f"M-{n}", contact=_contact(n)
        ),
    ),
    "/api/tax/accounting-periods/": lambda n: AccountingPeriod.objects.create(
        year=2026,
        month=n,
        closed_by=_user(n),
        tax_period=TaxPeriod.objects.create(year=2026, month=n),
    ),
    "/api/tax/declarations/": _declaration,
    "/api/tax/payments/": _declaration,
    "/api/treasury/dashboard/": lambda n: TreasuryMovement.objects.create(
        movement_type="TRANSFER",
        amount=1,
        date=TODAY,
        from_account=_cash(n),
        to_account=_cash(n + 40),
        contact=_contact(n),
        journal_entry=_entry(n),
    ),
    "/api/treasury/reconciliation-settings/": lambda n: ReconciliationSettings.objects.create(
        treasury_account=_cash(n)
    ),
    "/api/treasury/banks/": lambda n: TreasuryAccount.objects.create(
        name=f"Cta {n}",
        account_type="CHECKING",
        account=_ledger(n),
        account_number=str(n),
        bank=Bank.objects.create(name=f"Banco {n}", code=f"M{n}"),
    ),
    "/api/treasury/terminal-providers/": lambda n: make_terminal_provider(),
    "/api/treasury/terminal-devices/": lambda n: PaymentTerminalDevice.objects.create(
        name=f"Equipo {n}", provider=make_terminal_provider(), serial_number=f"SN{n}"
    ),
    "/api/treasury/terminal-sync-runs/": lambda n: TerminalSyncRun.objects.create(
        provider=make_terminal_provider(),
        trigger=TerminalSyncRun.Trigger.values[0],
        start_date=TODAY,
        end_date=TODAY,
        started_at=timezone.now(),
        triggered_by=_user(n),
    ),
    "/api/workflow/comments/": make_comment,
    "/api/workflow/approval-policies/": lambda n: ApprovalPolicy.objects.create(
        document_type=f"tipo-{n}"
    ),
    "/api/workflow/assignment-rules/": lambda n: TaskAssignmentRule.objects.create(
        task_type=f"tarea-{n}",
        assigned_user=_user(n),
        assigned_group=Group.objects.create(name=f"Rol {n}"),
    ),
}


def _request(url: str) -> tuple[str, dict]:
    params: dict = {"page_size": 100}
    # The "1" of the nested route stands for the only payroll: sequences are not reset between tests.
    url = url.replace("/payrolls/1/", f"/payrolls/{getattr(Payroll.objects.first(), 'pk', 1)}/")
    if url.endswith("pos-drafts/"):
        params["pos_session_id"] = POSSession.objects.get().pk
    if url.endswith("comments/"):
        params["target"] = f"contacts.contact:{Contact.objects.get(name='Comentado').pk}"
    return url, params


def _list(api, url: str) -> tuple[list, list]:
    url, params = _request(url)
    with CaptureQueriesContext(connection) as captured:
        response = api.get(url, params)
    assert response.status_code == 200, response.content[:300]
    data = response.data
    return [query["sql"] for query in captured], data["results"] if isinstance(data, dict) else data


def _repeated(queries: list) -> str:
    shapes = Counter(re.sub(r"'[^']*'|\b\d+\b", "?", sql) for sql in queries)
    return "\n".join(f"{count}x {sql[-220:]}" for sql, count in shapes.most_common(5) if count > 1)


@pytest.mark.parametrize("url", list(MAKERS))
def test_list_query_count_does_not_grow_with_rows(api, url):
    make = MAKERS[url]
    make(1)
    _list(api, url)  # first-request-only queries
    one, rows = _list(api, url)
    before = len(rows)

    for n in range(2, 6):
        make(n)
    many, rows = _list(api, url)

    assert len(rows) >= before + 4, f"{before} -> {len(rows)} filas"
    assert len(many) <= len(one), f"{len(one)} -> {len(many)}\n{_repeated(many)}"
