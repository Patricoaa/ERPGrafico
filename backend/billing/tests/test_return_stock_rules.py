"""Regression tests for issue #423: sales returns must apply only to stock-tracked products."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType
from billing.invoice_from_lines import InvoiceFromLinesService
from billing.models import Invoice
from billing.note_checkout_service import NoteCheckoutService
from billing.selectors import InvoiceSelectorExt
from contacts.models import Contact
from inventory.models import (
    Location,
    Product,
    ProductCategory,
    StockMove,
    UoM,
    UoMCategory,
    Warehouse,
)
from production.models import BillOfMaterials, BillOfMaterialsLine
from sales.models import SaleLine, SaleOrder, SaleReturn
from sales.return_services import ReturnService

User = get_user_model()


@pytest.fixture
def env(db):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = acc("1.1.01.423", "Clientes", AccountType.ASSET)
    settings.default_revenue_account = acc("4.1.01.423", "Ventas", AccountType.INCOME)
    settings.default_expense_account = acc("5.1.01.423", "Costo de Ventas", AccountType.EXPENSE)
    settings.storable_inventory_account = acc("1.2.01.423", "Inventario", AccountType.ASSET)
    settings.manufacturable_inventory_account = acc(
        "1.2.02.423", "Inv. Fabricables", AccountType.ASSET
    )
    settings.default_tax_payable_account = acc("2.1.02.423", "IVA Débito", AccountType.LIABILITY)
    settings.save()

    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="Unidad", defaults={"ratio": 1, "category": uom_cat})
    cat = ProductCategory.objects.create(name="Impresos")
    wh = Warehouse.objects.create(name="Bodega Principal", code="BP-423")
    Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=wh, defaults={"name": "Interno"}
    )
    Location.objects.get_or_create(location_type="CUSTOMER", defaults={"name": "Clientes"})
    customer = Contact.objects.create(name="Cliente Test", tax_id="76111222-3")

    storable = Product.objects.create(
        name="Resma Papel",
        internal_code="ST-423",
        product_type=Product.Type.STORABLE,
        uom=uom,
        category=cat,
        track_inventory=True,
        cost_price=Decimal("500"),
    )

    mfg_express = Product.objects.create(
        name="Volante Express",
        internal_code="MFX-423",
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        category=cat,
        allows_immediate_delivery=True,
        has_bom=True,
        cost_price=Decimal("400"),
    )
    bom = BillOfMaterials.objects.create(product=mfg_express, name="BOM Express", active=True)
    BillOfMaterialsLine.objects.create(bom=bom, component=storable, quantity=Decimal("1"), uom=uom)

    mfg_on_demand = Product.objects.create(
        name="Talonario Bajo Pedido",
        internal_code="MFO-423",
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        category=cat,
        track_inventory=False,
        cost_price=Decimal("600"),
    )

    mfg_advanced_no_stock = Product.objects.create(
        name="Revista Avanzada Sin Stock",
        internal_code="MFA-423",
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        category=cat,
        track_inventory=False,
        cost_price=Decimal("700"),
    )

    mfg_stocked = Product.objects.create(
        name="Agenda Stockeada",
        internal_code="MFS-423",
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        category=cat,
        track_inventory=True,
        cost_price=Decimal("800"),
    )

    mfg_advanced_stocked = Product.objects.create(
        name="Caja Avanzada Con Stock",
        internal_code="MFAS-423",
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        category=cat,
        track_inventory=True,
        cost_price=Decimal("900"),
    )

    service = Product.objects.create(
        name="Diseño Gráfico",
        internal_code="SRV-423",
        product_type=Product.Type.SERVICE,
        uom=uom,
        category=cat,
    )

    consumable = Product.objects.create(
        name="Embalaje",
        internal_code="CNS-423",
        product_type=Product.Type.STORABLE,
        track_inventory=False,
        uom=uom,
        category=cat,
    )

    return {
        "uom": uom,
        "wh": wh,
        "customer": customer,
        "storable": storable,
        "mfg_express": mfg_express,
        "mfg_on_demand": mfg_on_demand,
        "mfg_advanced_no_stock": mfg_advanced_no_stock,
        "mfg_stocked": mfg_stocked,
        "mfg_advanced_stocked": mfg_advanced_stocked,
        "service": service,
        "consumable": consumable,
    }


def _make_posted_invoice(env, product_quantities, number="F-423"):
    order = SaleOrder.objects.create(
        customer=env["customer"],
        date=date(2026, 12, 1),
        status=SaleOrder.Status.CONFIRMED,
    )
    items = []
    for product, qty in product_quantities:
        line = SaleLine.objects.create(
            order=order,
            product=product,
            quantity=Decimal(str(qty)),
            quantity_delivered=Decimal(str(qty)),
            unit_price=Decimal("1000"),
            unit_price_gross=Decimal("1190"),
            tax_rate=Decimal("19"),
            uom=env["uom"],
        )
        items.append({"order_line_id": line.id, "quantity": qty})
    order.recalculate_totals()
    invoice = InvoiceFromLinesService.create(
        side="sale",
        dte_type=Invoice.DTEType.FACTURA,
        items=items,
        status=Invoice.Status.POSTED,
        number=number,
    )
    return order, invoice


@pytest.mark.django_db
@pytest.mark.parametrize("product_key", ["mfg_express", "mfg_on_demand", "mfg_advanced_no_stock"])
def test_full_checkout_credit_note_skips_return_for_non_stock_manufacturable(env, product_key):
    product = env[product_key]
    order, invoice = _make_posted_invoice(env, [(product, 3)], number=f"F-{product.internal_code}")
    sale_line = order.lines.get()

    workflow = NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        selected_items=[
            {
                "product_id": product.id,
                "line_id": sale_line.id,
                "quantity": 2,
                "unit_price": 1000,
                "tax_amount": 190,
            }
        ],
        logistics_data={
            "warehouse_id": env["wh"].id,
            "date": "2026-12-01",
            "delivery_type": "IMMEDIATE",
            "line_data": [],
            "notes": "",
        },
        registration_data={"document_number": f"NC-{product.internal_code}", "is_pending": True},
        reason="Anulación parcial",
    )

    assert workflow.requires_logistics is False
    assert workflow.selected_items[0]["creates_stock_move"] is False
    assert not SaleReturn.objects.filter(sale_order=order).exists()
    assert not StockMove.objects.filter(product=product).exists()


@pytest.mark.django_db
@pytest.mark.parametrize("product_key", ["mfg_express", "mfg_on_demand", "mfg_advanced_no_stock"])
def test_select_items_excludes_non_stock_manufacturable_for_credit_note(env, product_key):
    product = env[product_key]
    order, invoice = _make_posted_invoice(env, [(product, 3)], number=f"FS-{product.internal_code}")
    sale_line = order.lines.get()

    workflow = NoteCheckoutService.init_note_workflow(
        corrected_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        reason="Test",
    )
    workflow = NoteCheckoutService.select_items(
        workflow_id=workflow.id,
        selected_items=[
            {
                "product_id": product.id,
                "line_id": sale_line.id,
                "quantity": 2,
                "unit_price": 1000,
                "tax_amount": 190,
            }
        ],
    )

    assert workflow.requires_logistics is False
    assert workflow.selected_items[0]["creates_stock_move"] is False


@pytest.mark.django_db
@pytest.mark.parametrize("product_key", ["mfg_stocked", "mfg_advanced_stocked"])
def test_credit_note_allows_return_and_stock_move_for_stocked_manufacturable(env, product_key):
    product = env[product_key]
    order, invoice = _make_posted_invoice(env, [(product, 4)], number=f"F-{product.internal_code}")
    sale_line = order.lines.get()

    workflow = NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        selected_items=[
            {
                "product_id": product.id,
                "line_id": sale_line.id,
                "quantity": 2,
                "unit_price": 1000,
                "tax_amount": 190,
            }
        ],
        logistics_data={
            "warehouse_id": env["wh"].id,
            "date": "2026-12-01",
            "delivery_type": "IMMEDIATE",
            "line_data": [],
            "notes": "",
        },
        registration_data={"document_number": f"NC-{product.internal_code}", "is_pending": True},
        reason="Devolución producto fabricado con stock",
    )

    assert workflow.requires_logistics is True
    assert workflow.selected_items[0]["creates_stock_move"] is True
    ret = SaleReturn.objects.get(sale_order=order)
    assert ret.status == SaleReturn.Status.CONFIRMED
    move = StockMove.objects.get(product=product)
    assert move.quantity == Decimal("2")
    assert move.destination_location.location_type == "INTERNAL"


@pytest.mark.django_db
@pytest.mark.parametrize("product_key", ["mfg_express", "mfg_on_demand", "service", "consumable"])
def test_return_service_rejects_non_stock_products(env, product_key):
    product = env[product_key]
    order, _ = _make_posted_invoice(env, [(product, 2)], number=f"FR-{product.internal_code}")

    with pytest.raises(ValidationError, match="no controla stock"):
        ReturnService.create_return_from_note_request(
            order=order,
            items=[{"product_id": product.id, "quantity": 1}],
            warehouse_id=env["wh"].id,
        )

    assert not SaleReturn.objects.filter(sale_order=order).exists()


@pytest.mark.django_db
def test_process_logistics_from_invoice_rejects_non_stock_manufacturable(env):
    product = env["mfg_express"]
    order, invoice = _make_posted_invoice(env, [(product, 2)], number="F-PROC-423")
    sale_line = order.lines.get()

    workflow = NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        selected_items=[
            {
                "product_id": product.id,
                "line_id": sale_line.id,
                "quantity": 1,
                "unit_price": 1000,
                "tax_amount": 190,
            }
        ],
        registration_data={"document_number": "NC-PROC-423", "is_pending": True},
        reason="Corrección",
    )

    with pytest.raises(ValidationError, match="no controla stock"):
        NoteCheckoutService.process_logistics_from_invoice(
            invoice_id=workflow.invoice_id,
            warehouse_id=env["wh"].id,
            date=str(timezone.localdate()),
            line_data=[{"product_id": product.id, "quantity": 1}],
        )

    assert not SaleReturn.objects.filter(sale_order=order).exists()


@pytest.mark.django_db
def test_mixed_credit_note_only_returns_stocked_line_and_scheduled_creates_no_empty_return(env):
    order, invoice = _make_posted_invoice(
        env,
        [(env["storable"], 3), (env["mfg_express"], 2)],
        number="F-MIX-423",
    )
    lines = {line.product_id: line for line in order.lines.all()}

    selected = [
        {
            "product_id": env["storable"].id,
            "line_id": lines[env["storable"].id].id,
            "quantity": 2,
            "unit_price": 1000,
            "tax_amount": 190,
        },
        {
            "product_id": env["mfg_express"].id,
            "line_id": lines[env["mfg_express"].id].id,
            "quantity": 1,
            "unit_price": 1000,
            "tax_amount": 190,
        },
    ]

    wf_sched = NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        selected_items=[{**selected[0], "quantity": 1}],
        logistics_data={
            "warehouse_id": env["wh"].id,
            "date": "2026-12-01",
            "delivery_type": "SCHEDULED",
            "line_data": [],
            "notes": "",
        },
        registration_data={"document_number": "NC-MIX-S", "is_pending": True},
        reason="Programada",
    )
    assert wf_sched.requires_logistics is True
    assert not SaleReturn.objects.filter(sale_order=order).exists()

    wf_imm = NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        selected_items=selected,
        logistics_data={
            "warehouse_id": env["wh"].id,
            "date": "2026-12-01",
            "delivery_type": "IMMEDIATE",
            "line_data": [],
            "notes": "",
        },
        registration_data={"document_number": "NC-MIX-I", "is_pending": True},
        reason="Mixta",
    )
    ret = SaleReturn.objects.get(credit_note=wf_imm.invoice)
    assert list(ret.lines.values_list("product_id", flat=True)) == [env["storable"].id]


@pytest.mark.django_db
def test_register_merchandise_return_endpoint_rejects_non_stock_and_serializes_stocked(env):
    order, _ = _make_posted_invoice(
        env,
        [(env["mfg_express"], 2), (env["storable"], 2)],
        number="F-END-423",
    )
    client = APIClient()
    client.force_authenticate(
        User.objects.create_superuser(username="ret423", password="x", email="r@x.cl")
    )

    bad = client.post(
        f"/api/sales/orders/{order.id}/register_merchandise_return/",
        {
            "warehouse_id": env["wh"].id,
            "return_items": [{"product_id": env["mfg_express"].id, "quantity": 1}],
        },
        format="json",
    )
    assert bad.status_code == 400

    good = client.post(
        f"/api/sales/orders/{order.id}/register_merchandise_return/",
        {
            "warehouse_id": env["wh"].id,
            "return_items": [
                {"product_id": env["storable"].id, "quantity": 1, "unit_price_gross": "1190"}
            ],
        },
        format="json",
    )
    assert good.status_code == 201, good.data
    assert good.data["return_delivery_id"]


@pytest.mark.django_db
def test_invoice_selector_includes_track_inventory_on_standalone_lines(env):
    from billing.models import InvoiceLine

    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.NOTA_CREDITO,
        contact=env["customer"],
        status=Invoice.Status.DRAFT,
        total=Decimal("1190"),
    )
    InvoiceLine.objects.create(
        invoice=invoice,
        product=env["mfg_express"],
        description=env["mfg_express"].name,
        quantity=Decimal("1"),
        unit_price=Decimal("1000"),
        subtotal=Decimal("1000"),
    )

    lines = InvoiceSelectorExt.get_lines(invoice)
    assert lines[0]["track_inventory"] is False
    assert lines[0]["product_type"] == Product.Type.MANUFACTURABLE
