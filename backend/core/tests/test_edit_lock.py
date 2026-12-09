"""ADR-0170 — edit_lock: the record's edit/delete lock, exposed on detail endpoints."""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.edit_policy import DRAFT_ONLY_DOCUMENT, edit_lock
from inventory.models import Warehouse
from inventory.serializers import UoMSerializer

UNLOCKED = {
    "locked": False,
    "code": None,
    "reason": None,
    "mutable_fields": [],
    "deletable": True,
    "delete_reason": None,
}


class _Doc:
    """Stand-in with the shape of a TransactionalDocument."""

    edit_policy = DRAFT_ONLY_DOCUMENT

    def __init__(self, status, journal_entry_id=None):
        self.pk = 1
        self.status = status
        self.journal_entry_id = journal_entry_id


def test_posted_document_is_locked_with_notes_mutable():
    lock = edit_lock(_Doc("CONFIRMED"))
    assert lock["locked"] is True
    assert lock["code"] == "posted"
    assert lock["reason"] == DRAFT_ONLY_DOCUMENT.locked_message
    assert lock["mutable_fields"] == ["notes"]
    assert lock["deletable"] is False
    assert lock["delete_reason"] == "Este registro no se puede eliminar; utilice la anulación."


def test_draft_document_is_unlocked():
    lock = edit_lock(_Doc("DRAFT"))
    assert lock["locked"] is False
    assert lock["mutable_fields"] == []


@pytest.mark.django_db
def test_model_without_policy_is_unlocked():
    wh = Warehouse.objects.create(name="Central", code="BOD-01")
    assert edit_lock(wh) == UNLOCKED


@pytest.mark.django_db
def test_detail_exposes_edit_lock_and_list_does_not(api_client):
    wh = Warehouse.objects.create(name="Central", code="BOD-01")
    detail = api_client.get(f"/api/inventory/warehouses/{wh.pk}/").data
    assert detail["edit_lock"] == UNLOCKED
    listing = api_client.get("/api/inventory/warehouses/").data
    rows = listing["results"] if isinstance(listing, dict) else listing
    assert rows
    assert all("edit_lock" not in row for row in rows)


@pytest.mark.django_db
def test_uom_detail_exposes_edit_lock(api_client, uom):
    assert api_client.get(f"/api/inventory/uoms/{uom.pk}/").data["edit_lock"]["locked"] is False


def _count_queries(client, url):
    client.get(url)  # warm permission caches
    with CaptureQueriesContext(connection) as ctx:
        client.get(url)
    return len(ctx)


@pytest.mark.django_db
def test_uom_detail_edit_lock_adds_no_queries(api_client, uom, monkeypatch):
    url = f"/api/inventory/uoms/{uom.pk}/"
    with_lock = _count_queries(api_client, url)
    monkeypatch.setattr(UoMSerializer, "edit_lock_enabled", False)
    without_lock = _count_queries(api_client, url)
    assert with_lock == without_lock


@pytest.mark.django_db
def test_nested_serializer_without_view_has_no_edit_lock(uom):
    """Nested use (e.g. ProductSerializer.available_uoms) never pays for edit_lock (ADR-0170)."""
    assert "edit_lock" not in UoMSerializer(uom).data


@pytest.mark.django_db
def test_custom_collection_action_has_no_edit_lock(uom):
    class _View:
        action = "allowed"

    assert "edit_lock" not in UoMSerializer(uom, context={"view": _View()}).data


@pytest.mark.django_db
@pytest.mark.parametrize("action", ["retrieve", "create", "update", "partial_update"])
def test_detail_and_write_actions_have_edit_lock(uom, action):
    class _View:
        pass

    view = _View()
    view.action = action
    assert UoMSerializer(uom, context={"view": view}).data["edit_lock"] == UNLOCKED


@pytest.mark.django_db
@pytest.mark.parametrize(
    "url",
    ["/api/inventory/uom-categories/{pk}/", "/api/inventory/categories/{pk}/", "/api/inventory/attributes/{pk}/"],
)
def test_catalog_details_expose_edit_lock(api_client, url):
    """ADR-0170 fase 4: los catálogos migrados traen edit_lock en el detalle."""
    from inventory.models import ProductAttribute, ProductCategory, UoMCategory

    obj = {
        "uom-categories": lambda: UoMCategory.objects.create(name="Masa"),
        "categories": lambda: ProductCategory.objects.create(name="Insumos"),
        "attributes": lambda: ProductAttribute.objects.create(name="Color"),
    }[url.split("/")[3]]()
    assert api_client.get(url.format(pk=obj.pk)).data["edit_lock"] == UNLOCKED


@pytest.mark.django_db
def test_group_and_payroll_concept_details_expose_edit_lock(api_client):
    """ADR-0170 fase 4: grupos y conceptos de nómina traen edit_lock en el detalle."""
    from django.contrib.auth.models import Group

    from accounting.models import Account
    from hr.models import PayrollConcept

    group = Group.objects.create(name="Bodega")
    assert api_client.get(f"/api/core/groups/{group.pk}/").data["edit_lock"] == UNLOCKED
    account = Account.objects.create(code="9.9.99", name="Gasto bono", account_type="EXPENSE")
    concept = PayrollConcept.objects.create(name="Bono", category="HABER_NO_IMPONIBLE", account=account, formula_type="FIXED")
    assert api_client.get(f"/api/hr/concepts/{concept.pk}/").data["edit_lock"] == UNLOCKED


@pytest.mark.django_db
def test_terminal_provider_and_device_details_expose_edit_lock(api_client):
    """ADR-0170 fase 4: proveedores y terminales de cobro traen edit_lock en el detalle."""
    from treasury.models import PaymentTerminalDevice
    from treasury.tests.helpers import make_terminal_provider

    provider = make_terminal_provider()
    device = PaymentTerminalDevice.objects.create(name="Caja 1", serial_number="SN-EL-1", provider=provider)
    assert api_client.get(f"/api/treasury/terminal-providers/{provider.pk}/").data["edit_lock"] == UNLOCKED
    assert api_client.get(f"/api/treasury/terminal-devices/{device.pk}/").data["edit_lock"] == UNLOCKED


@pytest.mark.django_db
def test_absence_detail_exposes_edit_lock(api_client):
    """ADR-0170 fase 4: las inasistencias traen edit_lock en el detalle."""
    from contacts.models import Contact
    from hr.models import Absence, Employee

    employee = Employee.objects.create(contact=Contact.objects.create(name="Ana Pérez", tax_id="11111111-1"), base_salary=500000)
    absence = Absence.objects.create(employee=employee, absence_type="AUSENTISMO", start_date="2026-09-02", end_date="2026-09-03", days=2)
    assert api_client.get(f"/api/hr/absences/{absence.pk}/").data["edit_lock"] == UNLOCKED


@pytest.mark.django_db
def test_employee_movement_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170: el movimiento con empleado trae edit_lock en el detalle (bloqueado fuera de borrador); la lista no."""
    from contacts.models import Contact
    from hr.models import Employee, EmployeeMovement

    employee = Employee.objects.create(contact=Contact.objects.create(name="Ana Pérez", tax_id="11111111-1"), base_salary=500000)
    draft = EmployeeMovement.objects.create(employee=employee, kind="ADVANCE", date="2026-09-10", amount=50000, status="DRAFT")
    posted = EmployeeMovement.objects.create(employee=employee, kind="ADVANCE", date="2026-09-11", amount=60000, status="POSTED")
    assert api_client.get(f"/api/hr/employee-movements/{draft.pk}/").data["edit_lock"]["locked"] is False
    lock = api_client.get(f"/api/hr/employee-movements/{posted.pk}/").data["edit_lock"]
    assert lock["locked"] is True
    assert lock["mutable_fields"] == ["notes"]
    listing = api_client.get("/api/hr/employee-movements/").data
    rows = listing["results"] if isinstance(listing, dict) else listing
    assert rows and all("edit_lock" not in row for row in rows)


@pytest.mark.django_db
def test_contact_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha del contacto trae edit_lock; la lista no."""
    from contacts.models import Contact

    contact = Contact.objects.create(name="Ana Pérez", tax_id="11111111-1")
    assert api_client.get(f"/api/contacts/{contact.pk}/").data["edit_lock"] == UNLOCKED
    listing = api_client.get("/api/contacts/").data
    rows = listing["results"] if isinstance(listing, dict) else listing
    assert "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_account_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha de la cuenta contable trae edit_lock; la lista no."""
    from accounting.models import Account

    account = Account.objects.create(code="9.9.9", name="Caja de prueba", account_type="ASSET")
    assert "edit_lock" in api_client.get(f"/api/accounting/accounts/{account.pk}/").data
    listing = api_client.get("/api/accounting/accounts/").data
    rows = listing["results"] if isinstance(listing, dict) else listing
    assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_pos_terminal_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha de la caja POS trae edit_lock; la lista no."""
    from treasury.models import POSTerminal

    terminal = POSTerminal.objects.create(name="Caja 1", code="T-1")
    assert "edit_lock" in api_client.get(f"/api/treasury/pos-terminals/{terminal.pk}/").data
    rows = api_client.get("/api/treasury/pos-terminals/").data
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_inactive_pos_terminal_detail_and_patch_stay_reachable(api_client):
    """Una caja archivada se puede abrir y reactivar (el filtro is_active es solo de la lista)."""
    from treasury.models import POSTerminal

    terminal = POSTerminal.objects.create(name="Caja 2", code="T-2", is_active=False)
    assert api_client.get(f"/api/treasury/pos-terminals/{terminal.pk}/").status_code == 200
    assert api_client.patch(f"/api/treasury/pos-terminals/{terminal.pk}/", {"is_active": True}, format="json").status_code == 200
    rows = api_client.get("/api/treasury/pos-terminals/").data
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert all(r["is_active"] for r in rows)


@pytest.mark.django_db
def test_employee_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha del empleado trae edit_lock; la lista no."""
    from contacts.models import Contact
    from hr.models import Employee

    employee = Employee.objects.create(contact=Contact.objects.create(name="Ana Pérez", tax_id="11111111-1"), base_salary=500000)
    assert "edit_lock" in api_client.get(f"/api/hr/employees/{employee.pk}/").data
    rows = api_client.get("/api/hr/employees/").data
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_user_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha del usuario trae edit_lock; la lista no."""
    from django.contrib.auth import get_user_model

    user = get_user_model().objects.create(username="ana")
    assert "edit_lock" in api_client.get(f"/api/core/users/{user.pk}/").data
    rows = api_client.get("/api/core/users/").data
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_treasury_account_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha de la cuenta de tesorería trae edit_lock; la lista no."""
    from accounting.models import Account
    from treasury.models import TreasuryAccount

    acc = Account.objects.create(code="1.1.99", name="Caja test", account_type="ASSET")
    ta = TreasuryAccount.objects.create(name="Caja 1", account=acc, account_type=TreasuryAccount.Type.CASH)
    assert "edit_lock" in api_client.get(f"/api/treasury/accounts/{ta.pk}/").data
    rows = api_client.get("/api/treasury/accounts/").data
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_product_detail_exposes_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha del producto trae edit_lock; la lista no."""
    from inventory.models import Product, ProductCategory, UoM, UoMCategory

    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    product = Product.objects.create(
        name="Tarjeta", category=ProductCategory.objects.create(name="Impresos"), uom=uom, sale_uom=uom,
        purchase_uom=uom, product_type="STORABLE",
    )
    assert "edit_lock" in api_client.get(f"/api/inventory/products/{product.pk}/").data
    rows = api_client.get("/api/inventory/products/").data
    rows = rows["results"] if isinstance(rows, dict) else rows
    assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_bom_detail_exposes_edit_lock(api_client):
    """ADR-0170 fase 5: la LdM trae edit_lock en su detalle."""
    from inventory.models import Product, ProductCategory, UoM, UoMCategory
    from production.models import BillOfMaterials

    uom = UoM.objects.create(name="Unidad", category=UoMCategory.objects.create(name="Unit"), uom_type="REFERENCE")
    product = Product.objects.create(
        name="Cuaderno", category=ProductCategory.objects.create(name="Impresos"), uom=uom, sale_uom=uom,
        purchase_uom=uom, product_type="MANUFACTURABLE",
    )
    bom = BillOfMaterials.objects.create(product=product, name="LdM base", yield_uom=uom)
    assert "edit_lock" in api_client.get(f"/api/production/boms/{bom.pk}/").data


@pytest.mark.django_db
def test_bank_and_payment_method_detail_expose_edit_lock_and_list_does_not(api_client):
    """ADR-0170 fase 5: la ficha del banco y del método de pago trae edit_lock; la lista no."""
    from accounting.models import Account
    from treasury.models import Bank, PaymentMethod, TreasuryAccount

    bank = Bank.objects.create(name="Banco Test")
    acc = Account.objects.create(code="1.1.98", name="Caja pm", account_type="ASSET")
    ta = TreasuryAccount.objects.create(name="Caja PM", account=acc, account_type=TreasuryAccount.Type.CASH)
    method = PaymentMethod.objects.create(name="Efectivo test", method_type="CASH", treasury_account=ta)
    for url, pk in (("/api/treasury/banks/", bank.pk), ("/api/treasury/payment-methods/", method.pk)):
        assert "edit_lock" in api_client.get(f"{url}{pk}/").data
        rows = api_client.get(url).data
        rows = rows["results"] if isinstance(rows, dict) else rows
        assert rows and "edit_lock" not in rows[0]


@pytest.mark.django_db
def test_journal_entry_detail_locks_once_posted(api_client):
    """Asiento contable: borrador editable; publicado es inmutable (se corrige con reversión)."""
    from datetime import date
    from decimal import Decimal

    from accounting.models import Account, JournalEntry, JournalItem
    from accounting.services import JournalEntryService

    account = Account.objects.create(name="Caja", code="1.1.01.001", account_type="ASSET")
    entry = JournalEntry.objects.create(date=date(2026, 1, 5), description="Manual", status="DRAFT")
    JournalItem.objects.create(entry=entry, account=account, debit=Decimal("100"), credit=0)
    JournalItem.objects.create(entry=entry, account=account, debit=0, credit=Decimal("100"))
    assert api_client.get(f"/api/accounting/entries/{entry.pk}/").data["edit_lock"]["locked"] is False
    JournalEntryService.post_entry(entry)
    lock = api_client.get(f"/api/accounting/entries/{entry.pk}/").data["edit_lock"]
    assert lock["locked"] is True
    assert lock["mutable_fields"] == []
    listing = api_client.get("/api/accounting/entries/").data
    rows = listing["results"] if isinstance(listing, dict) else listing
    assert all("edit_lock" not in row for row in rows)
