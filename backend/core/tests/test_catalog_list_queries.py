"""#583: listados de maestros y documentos que consultaban fila por fila. Cada fábrica puebla lo que lee la fila."""

import re
from collections import Counter
from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Group
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from accounting.models import Account, AccountType
from contacts.models import Contact
from core.models import Attachment
from hr.models import Employee, EmployeeConceptAmount, PayrollConcept
from inventory.models import (
    InventoryDocument,
    InventoryDocumentDetail,
    Location,
    Product,
    ProductAttribute,
    ProductAttributeValue,
    ProductCategory,
    Stock,
    UoM,
    UoMCategory,
    Warehouse,
)
from production.models import BillOfMaterials, BillOfMaterialsLine, WorkOrder
from sales.models import SaleLine, SaleOrder
from tax.models import F29Declaration, F29Payment, TaxPeriod
from treasury.models import PaymentMethod, POSTerminal, TreasuryAccount
from workflow.models import NotificationRule

pytestmark = pytest.mark.ci_gate

User = get_user_model()


@pytest.fixture
def api(db, settings, tmp_path):
    settings.MEDIA_ROOT = tmp_path
    client = APIClient()
    client.force_authenticate(user=User.objects.create_superuser(username="viewer", password="x"))
    return client


def _unit(n: int) -> UoM:
    return UoM.objects.create(name=f"u{n}", ratio=Decimal("1"), category=UoMCategory.objects.create(name=f"Cat {n}"))


def _product(n: int, suffix: str, unit: UoM, **extra) -> Product:
    category = ProductCategory.objects.create(name=f"Familia {n}{suffix}", prefix=f"F{n}{suffix}")
    return Product.objects.create(
        name=f"Producto {n}{suffix}", internal_code=f"P-{n}{suffix}", product_type=Product.Type.STORABLE,
        uom=unit, category=category, **extra,
    )


def _grouped_user(n: int, prefix: str):
    user = User.objects.create_user(username=f"{prefix}{n}", password="x")
    user.groups.add(Group.objects.create(name=f"{prefix} {n}"))
    return user


def _treasury_account(n: int) -> TreasuryAccount:
    ledger = Account.objects.create(name=f"Caja {n}", code=f"1.1.01.{600 + n}", account_type=AccountType.ASSET)
    return TreasuryAccount.objects.create(name=f"Caja {n}", account_type="CASH", account=ledger)


def make_user(n: int) -> None:
    _grouped_user(n, "usuario")


def make_concept_amount(n: int) -> None:
    employee = Employee.objects.create(
        contact=Contact.objects.create(name=f"Trabajador {n}", tax_id=f"5555555{n}-{n}"),
        base_salary=1, dias_pactados=30,
    )
    ledger = Account.objects.create(name=f"Gasto {n}", code=f"5.1.01.{600 + n}", account_type=AccountType.EXPENSE)
    concept = PayrollConcept.objects.create(
        name=f"Bono {n}", category=PayrollConcept.Category.HABER_IMPONIBLE, account=ledger
    )
    EmployeeConceptAmount.objects.create(employee=employee, concept=concept, amount=Decimal("100"))


def make_attribute_value(n: int) -> None:
    ProductAttributeValue.objects.create(attribute=ProductAttribute.objects.create(name=f"Color {n}"), value="Rojo")


def make_unit(n: int) -> None:
    _unit(n)


def make_notification_rule(n: int) -> None:
    NotificationRule.objects.create(notification_type=f"AVISO_{n}", assigned_user=_grouped_user(n, "aviso"))


def make_inventory_document(n: int) -> None:
    unit = _unit(n)
    partner = Contact.objects.create(name=f"Proveedor {n}", tax_id=f"6666666{n}-{n}")
    source = InventoryDocument.objects.create(document_type=InventoryDocument.Type.RECEIPT, partner=partner)
    document = InventoryDocument.objects.create(
        document_type=InventoryDocument.Type.RECEIPT, partner=partner,
        source_document_type="inventory.inventorydocument", source_document_id=source.pk,
    )
    vendor, _ = Location.objects.get_or_create(location_type="VENDOR", defaults={"name": "Proveedor"})
    warehouse = Warehouse.objects.create(name=f"Bodega {n}", code=f"B-{n}")
    internal, _ = Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interno"}
    )
    for target in (source, document):
        InventoryDocumentDetail.objects.create(
            document=target, product=_product(n, f"d{target.pk}", unit), quantity=Decimal("1"),
            source_location=vendor, destination_location=internal,
        )


def make_tax_period(n: int) -> None:
    declaration = F29Declaration.objects.create(tax_period=TaxPeriod.objects.create(year=2025, month=n + 1))
    F29Payment.objects.create(
        declaration=declaration, amount=Decimal("100"), payment_date=date.today(),
        treasury_account=_treasury_account(n), status=F29Payment.Status.POSTED,
    )


def make_bom(n: int) -> None:
    unit = _unit(n)
    component = _product(n, "c", unit)
    Stock.objects.create(
        product=component, warehouse=Warehouse.objects.create(name=f"Bodega {n}", code=f"B-{n}"), quantity=5
    )
    bom = BillOfMaterials.objects.create(
        product=_product(n, "m", unit), name=f"BOM {n}", yield_quantity=Decimal("1"), yield_uom=unit
    )
    BillOfMaterialsLine.objects.create(bom=bom, component=component, quantity=Decimal("2"), uom=unit)


def make_work_order(n: int) -> None:
    unit = _unit(n)
    customer = Contact.objects.create(name=f"Cliente {n}", tax_id=f"7777777{n}-{n}")
    order = SaleOrder.objects.create(customer=customer, status=SaleOrder.Status.CONFIRMED)
    line = SaleLine.objects.create(
        order=order, product=_product(n, "w", unit), uom=unit, quantity=Decimal("1"), unit_price=Decimal("10")
    )
    warehouse = Warehouse.objects.create(name=f"Bodega {n}", code=f"B-{n}")
    WorkOrder.objects.create(description=f"OT {n}", sale_order=order, sale_line=line, warehouse=warehouse)
    # A manual order names its unit only by id in the stage data.
    manual = WorkOrder.objects.create(description=f"OT manual {n}", warehouse=warehouse, stage_data={"uom_id": unit.pk})
    for target in (order, line, manual):
        Attachment.objects.create(
            content_object=target, file=SimpleUploadedFile("a.pdf", b"%PDF"), original_filename="a.pdf"
        )


def make_payment_method(n: int) -> None:
    PaymentMethod.objects.create(name=f"Efectivo {n}", method_type="CASH", treasury_account=_treasury_account(n))


def make_pos_terminal(n: int) -> None:
    account = _treasury_account(n)
    terminal = POSTerminal.objects.create(name=f"Caja {n}", code=f"C-{n}", default_treasury_account=account)
    terminal.allowed_treasury_accounts.add(account)
    terminal.allowed_payment_methods.add(
        PaymentMethod.objects.create(name=f"Efectivo {n}", method_type="CASH", treasury_account=account)
    )


LISTS = [
    ("/api/core/users/", make_user),
    ("/api/hr/employee-concept-amounts/", make_concept_amount),
    ("/api/inventory/attribute-values/", make_attribute_value),
    ("/api/inventory/uoms/", make_unit),
    ("/api/workflow/notification-rules/", make_notification_rule),
    ("/api/inventory/documents/", make_inventory_document),
    ("/api/tax/periods/", make_tax_period),
    ("/api/production/boms/", make_bom),
    ("/api/production/orders/", make_work_order),
    ("/api/treasury/payment-methods/", make_payment_method),
    ("/api/treasury/pos-terminals/", make_pos_terminal),
]


def _list(api, url: str) -> tuple[int, list]:
    with CaptureQueriesContext(connection) as captured:
        response = api.get(url, {"page_size": 50})
    assert response.status_code == 200
    data = response.data
    return len(captured), data["results"] if isinstance(data, dict) else data


def _repeated(api, url: str) -> str:
    with CaptureQueriesContext(connection) as captured:
        api.get(url, {"page_size": 50})
    shapes = Counter(re.sub(r"'[^']*'|\b\d+\b", "?", query["sql"]) for query in captured)
    return "\n".join(f"{count}x {sql[-220:]}" for sql, count in shapes.most_common(6) if count > 1)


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
