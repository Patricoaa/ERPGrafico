"""#402 / ADR-0204: a manufacturable on a debit note follows the same rules as on a sale line."""
# ruff: noqa: F811 (pytest fixture imported from a sibling module)

from datetime import date
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from billing.note_checkout_service import NoteCheckoutService
from billing.tests.test_note_invoice_lines import ND, env  # noqa: F401
from inventory.models import Product, Warehouse
from production.models import WorkOrder
from sales.models import SaleLine

SPECS = {"phases": {"prepress": True}, "description": "Con logo"}


def _product(env, *, tracked):
    base = env["service"]
    return Product.objects.create(
        name="Calendario",
        internal_code="CAL-402",
        product_type=Product.Type.MANUFACTURABLE,
        allows_immediate_delivery=False,
        track_inventory=tracked,
        uom=base.uom,
        category=base.category,
        cost_price=Decimal("10"),
    )


def _debit_note(env, product, *, manufacturing_data=None, warehouse=None, warehouse_id=None):
    logistics = None
    if warehouse or warehouse_id is not None:
        logistics = {
            "warehouse_id": warehouse.id if warehouse else warehouse_id,
            "delivery_type": "IMMEDIATE",
            "date": date.today().isoformat(),
        }
    return NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=env["invoice"].id,
        note_type=ND,
        selected_items=[
            {
                "product_id": product.id,
                "quantity": 3,
                "unit_price": 1000,
                "tax_amount": 190,
                "manufacturing_data": manufacturing_data,
            }
        ],
        registration_data={"document_number": "ND-402", "is_pending": True},
        logistics_data=logistics,
        reason="test",
    )


@pytest.fixture
def warehouse(db):
    return Warehouse.objects.create(name="Bodega ND", code="BND")


@pytest.mark.django_db
@pytest.mark.parametrize("tracked", [False, True])
def test_specs_reach_the_work_order_and_the_line_is_workshop(env, warehouse, tracked):
    workflow = _debit_note(env, _product(env, tracked=tracked), manufacturing_data=SPECS)

    work_order = WorkOrder.objects.get()
    line = work_order.sale_line
    assert line.manufacturing_data == SPECS
    assert line.fulfillment_mode == SaleLine.FulfillmentMode.WORKSHOP
    assert work_order.stage_data["phases"] == {"prepress": True}
    assert work_order.related_note_id == workflow.invoice_id


@pytest.mark.django_db
def test_workshop_line_waits_for_its_work_order_to_ship(env, warehouse):
    product = _product(env, tracked=False)

    workflow = _debit_note(env, product, manufacturing_data=SPECS, warehouse=warehouse)

    assert not workflow.invoice.sale_order.deliveries.exists()
    with pytest.raises(ValidationError, match="Orden de Trabajo"):
        NoteCheckoutService.process_logistics_from_invoice(
            invoice_id=workflow.invoice_id,
            warehouse_id=warehouse.id,
            date=date.today(),
            line_data=[{"product_id": product.id, "quantity": 3}],
        )


@pytest.mark.django_db
def test_stock_line_manufactures_only_the_shortfall(env, warehouse):
    product = _product(env, tracked=True)

    workflow = _debit_note(env, product, warehouse=warehouse)

    work_order = WorkOrder.objects.get()
    assert work_order.is_manual and work_order.sale_line is None
    assert Decimal(str(work_order.stage_data["quantity"])) == Decimal("3")
    assert work_order.related_note_id == workflow.invoice_id
    assert not workflow.invoice.sale_order.deliveries.exists()


@pytest.mark.django_db
def test_design_files_of_the_note_reach_the_work_order(env, warehouse):
    from django.core.files.uploadedfile import SimpleUploadedFile

    from billing.note_checkout_service import parse_line_files

    logo = SimpleUploadedFile("logo.png", b"png", content_type="image/png")
    files = parse_line_files({"line_0_design_0": logo, "document_attachment": logo})
    assert list(files) == [0] and files[0]["design"] == [logo]

    product = _product(env, tracked=False)
    NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=env["invoice"].id,
        note_type=ND,
        selected_items=[
            {
                "product_id": product.id,
                "quantity": 3,
                "unit_price": 1000,
                "tax_amount": 190,
                "manufacturing_data": {**SPECS, "design_filenames": ["logo.png"]},
            }
        ],
        registration_data={"document_number": "ND-F", "is_pending": True},
        reason="test",
        line_files=files,
    )

    work_order = WorkOrder.objects.get()
    assert [a.original_filename for a in work_order.attachments.all()] == ["logo.png"]


@pytest.mark.django_db
@pytest.mark.parametrize("tracked", [False, True])
def test_wizard_without_warehouse_uses_the_default_one(env, warehouse, tracked):
    """The note wizard sends ``warehouse_id: ""``: the default warehouse (lowest id) is used."""
    workflow = _debit_note(
        env, _product(env, tracked=tracked), manufacturing_data=SPECS, warehouse_id=""
    )

    assert workflow.invoice_id
    assert WorkOrder.objects.count() == 1


@pytest.mark.django_db
def test_unknown_warehouse_is_a_validation_error_not_a_crash(env, warehouse):
    with pytest.raises(ValidationError, match="bodega"):
        _debit_note(env, _product(env, tracked=True), warehouse_id=999999)
