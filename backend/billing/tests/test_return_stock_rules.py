"""Regression tests for issue #423: sales returns must apply only to stock-tracked products."""

from datetime import date
from decimal import Decimal
from types import SimpleNamespace

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.utils import timezone
from rest_framework.test import APIClient

from accounting.models import Account, AccountingSettings, AccountType, JournalEntry, JournalItem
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
from inventory.services import StockService
from production.models import BillOfMaterials, BillOfMaterialsLine
from purchasing.models import PurchaseLine, PurchaseOrder, PurchaseReturn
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


# ── El mismo producto en dos líneas (#968) ───────────────────────────────────


@pytest.fixture
def repeated(env):
    """Factura con el mismo producto en dos líneas: 3 a $1.000 y 10 a $700, todo entregado."""
    product = env["storable"]
    order, invoice = _make_posted_invoice(env, [(product, 3), (product, 10)], number="F-968")
    first, second = order.lines.order_by("pk")
    SaleLine.objects.filter(pk=first.pk).update(quantity_delivered=3)
    SaleLine.objects.filter(pk=second.pk).update(quantity_delivered=10, unit_price=700)
    vendor, _ = Location.objects.get_or_create(
        location_type="VENDOR", defaults={"name": "Proveedores"}
    )
    StockService.create_move(
        product=product,
        quantity=Decimal("50"),
        source_location=vendor,
        destination_location=Location.objects.get(location_type="INTERNAL", warehouse=env["wh"]),
        unit_cost=Decimal("500"),
        description="Stock inicial",
    )
    return {
        "product": product,
        "invoice": invoice,
        "first": first,
        "second": second,
        "wh": env["wh"],
    }


def _repeated_note(repeated, note_type, items, moved, delivery_type="PARTIAL", folio="N-968"):
    def row(line, quantity, **extra):
        return {
            "product_id": repeated["product"].id,
            "line_id": line.id,
            "quantity": quantity,
            **extra,
        }

    prices = {repeated["first"].id: 1000, repeated["second"].id: 700}
    return NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=repeated["invoice"].id,
        note_type=note_type,
        selected_items=[row(line, qty, unit_price=prices[line.id]) for line, qty in items],
        logistics_data={
            "warehouse_id": repeated["wh"].id,
            "date": "2026-12-01",
            "delivery_type": delivery_type,
            "line_data": [row(line, qty) for line, qty in moved],
            "notes": "",
        },
        registration_data={"document_number": folio, "is_pending": True},
        reason="Producto repetido",
    )


@pytest.mark.django_db
def test_partial_return_keeps_each_line_price(repeated):
    first, second = repeated["first"], repeated["second"]

    workflow = _repeated_note(
        repeated, Invoice.DTEType.NOTA_CREDITO, [(first, 2), (second, 2)], [(first, 1), (second, 2)]
    )

    lines = SaleReturn.objects.get(credit_note=workflow.invoice).lines.order_by("pk")
    assert [(line.quantity, line.unit_price) for line in lines] == [(1, 1000), (2, 700)]


@pytest.mark.django_db
def test_partial_debit_delivery_ships_each_supplemental_line(repeated):
    first, second = repeated["first"], repeated["second"]

    workflow = _repeated_note(
        repeated, Invoice.DTEType.NOTA_DEBITO, [(first, 2), (second, 5)], [(first, 1), (second, 4)]
    )

    lines = SaleLine.objects.filter(related_note=workflow.invoice).order_by("pk")
    assert [(line.unit_price, line.quantity_delivered) for line in lines] == [(1000, 1), (700, 4)]


@pytest.mark.django_db
def test_partial_move_without_line_id_only_when_the_product_is_unique(repeated):
    first, second = repeated["first"], repeated["second"]
    without_id = SimpleNamespace(id=None)

    workflow = _repeated_note(
        repeated, Invoice.DTEType.NOTA_CREDITO, [(second, 2)], [(without_id, 1)]
    )
    line = SaleReturn.objects.get(credit_note=workflow.invoice).lines.get()
    assert (line.quantity, line.unit_price) == (1, 700)

    with pytest.raises(ValidationError, match="más de una línea"):
        _repeated_note(
            repeated,
            Invoice.DTEType.NOTA_CREDITO,
            [(first, 1), (second, 1)],
            [(without_id, 1)],
            folio="N-968-2",
        )


@pytest.mark.django_db
def test_partial_move_cannot_exceed_its_own_line(repeated):
    first, second = repeated["first"], repeated["second"]

    with pytest.raises(ValidationError, match="supera"):
        _repeated_note(
            repeated, Invoice.DTEType.NOTA_CREDITO, [(first, 1), (second, 5)], [(first, 2)]
        )


@pytest.mark.django_db
def test_delivered_limit_reads_the_credited_line(repeated):
    first, second = repeated["first"], repeated["second"]

    _repeated_note(
        repeated, Invoice.DTEType.NOTA_CREDITO, [(second, 8)], [], delivery_type="IMMEDIATE"
    )
    with pytest.raises(ValidationError, match="excede lo entregado"):
        _repeated_note(
            repeated,
            Invoice.DTEType.NOTA_CREDITO,
            [(first, 4)],
            [],
            delivery_type="IMMEDIATE",
            folio="N-968-2",
        )


def _move_from_hub(repeated, note, moves):
    return NoteCheckoutService.process_logistics_from_invoice(
        invoice_id=note.id,
        warehouse_id=repeated["wh"].id,
        date="2026-12-02",
        line_data=[
            {"product_id": repeated["product"].id, "line_id": line_id, "quantity": quantity}
            for line_id, quantity in moves
        ],
    )


@pytest.mark.django_db
def test_hub_dispatch_of_a_debit_note_ships_the_chosen_line(repeated):
    first, second = repeated["first"], repeated["second"]
    note = _repeated_note(
        repeated, Invoice.DTEType.NOTA_DEBITO, [(first, 2), (second, 5)], [], "SCHEDULED"
    ).invoice
    own_first, own_second = SaleLine.objects.filter(related_note=note).order_by("pk")
    rows = InvoiceSelectorExt.get_lines(note)
    assert [row["id"] for row in rows] == [own_first.pk, own_second.pk]

    _move_from_hub(repeated, note, [(own_first.pk, 1), (own_second.pk, 4)])

    own_first.refresh_from_db()
    own_second.refresh_from_db()
    assert (own_first.quantity_delivered, own_second.quantity_delivered) == (1, 4)
    with pytest.raises(ValidationError, match="más de una línea"):
        _move_from_hub(repeated, note, [(None, 1)])


@pytest.mark.django_db
def test_hub_return_of_a_credit_note_uses_the_note_price_and_splits_the_returned(repeated):
    first, second = repeated["first"], repeated["second"]
    note = _repeated_note(
        repeated, Invoice.DTEType.NOTA_CREDITO, [(first, 2), (second, 5)], [], "SCHEDULED"
    ).invoice

    doc = _move_from_hub(repeated, note, [(first.pk, 1), (second.pk, 3)])

    lines = doc.lines.order_by("pk")
    assert [(line.quantity, line.unit_price) for line in lines] == [(1, 1000), (3, 700)]
    rows = InvoiceSelectorExt.get_lines(note)
    assert [row["quantity_delivered"] for row in rows] == [2, 2], "4 devueltas en total, no 4 y 4"


# ── Notas sobre líneas en otra unidad que la base (#972) ─────────────────────


@pytest.fixture
def boxed(repeated):
    """La primera línea vende 3 cajas de 10 a $10.000 la caja (costo base $500 la unidad)."""
    product, line = repeated["product"], repeated["first"]
    box = UoM.objects.create(
        name="Caja 10", ratio=10, category=product.uom.category, uom_type=UoM.Type.BIGGER
    )
    SaleLine.objects.filter(pk=line.pk).update(uom=box)
    line.refresh_from_db()
    return {**repeated, "box": box, "unit": product.uom}


def _boxed_note(boxed, note_type, quantity, *, moved=None, uom=None, folio="N-972"):
    line = boxed["first"]
    row = {"product_id": boxed["product"].id, "line_id": line.id}
    return NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=boxed["invoice"].id,
        note_type=note_type,
        selected_items=[{**row, "quantity": quantity, "unit_price": 10000}],
        logistics_data={
            "warehouse_id": boxed["wh"].id,
            "date": "2026-12-01",
            "delivery_type": "IMMEDIATE" if moved is None else "PARTIAL",
            "line_data": [{**row, "quantity": moved, "uom_id": uom and uom.pk}] if moved else [],
        },
        registration_data={"document_number": folio, "is_pending": True},
        reason="En cajas",
    )


def _moved(document):
    return [(move.quantity, move.unit_cost) for move in StockMove.for_document(document)]


@pytest.mark.django_db
@pytest.mark.parametrize("moved", [None, 2])
def test_credit_note_returns_the_boxes_in_base_units(boxed, moved):
    note = _boxed_note(boxed, Invoice.DTEType.NOTA_CREDITO, 2, moved=moved).invoice

    doc = SaleReturn.objects.get(credit_note=note)
    assert _moved(doc) == [(20, 500)]
    assert sum(item.debit for item in doc.journal_entry.items.all()) == 10000
    line = doc.lines.get()
    assert (line.quantity, line.uom, line.unit_price) == (2, boxed["box"], 10000)
    assert InvoiceSelectorExt.get_lines(note)[0]["quantity_delivered"] == 2


@pytest.mark.django_db
def test_credit_note_returns_loose_units_of_a_box_with_the_unit_price(boxed):
    note = _boxed_note(boxed, Invoice.DTEType.NOTA_CREDITO, 2, moved=5, uom=boxed["unit"]).invoice

    line = SaleReturn.objects.get(credit_note=note).lines.get()
    assert (line.quantity, line.uom, line.unit_price) == (5, boxed["unit"], 1000)
    assert line.stock_move.quantity == 5
    assert InvoiceSelectorExt.get_lines(note)[0]["quantity_delivered"] == Decimal("0.5")

    # Desde el Hub se mueve en la unidad de la línea; quedan 15 unidades.
    row = {"product_id": boxed["product"].id, "line_id": boxed["first"].id}

    def move_from_hub(quantity):
        return NoteCheckoutService.process_logistics_from_invoice(
            note.id, boxed["wh"].id, "2026-12-02", [{**row, "quantity": quantity}]
        )

    with pytest.raises(ValidationError, match="excede la cantidad autorizada"):
        move_from_hub(2)
    assert _moved(move_from_hub("1.5")) == [(15, 500)]


@pytest.mark.django_db
def test_partial_move_compares_units_and_boxes(boxed):
    with pytest.raises(ValidationError, match="supera"):
        _boxed_note(boxed, Invoice.DTEType.NOTA_CREDITO, 2, moved=21, uom=boxed["unit"])
    kilos = UoM.objects.create(
        name="Kilo", ratio=1, category=UoMCategory.objects.create(name="Peso 972")
    )
    with pytest.raises(ValidationError, match="no corresponde"):
        _boxed_note(boxed, Invoice.DTEType.NOTA_CREDITO, 2, moved=1, uom=kilos)


@pytest.mark.django_db
def test_debit_note_dispatches_boxes_and_counts_them_in_the_line_unit(boxed):
    note = _boxed_note(boxed, Invoice.DTEType.NOTA_DEBITO, 2, moved=15, uom=boxed["unit"]).invoice

    own = SaleLine.objects.get(related_note=note)
    assert (own.uom, own.quantity_delivered) == (boxed["box"], Decimal("1.5"))
    assert [quantity for quantity, _ in _moved(own.delivery_lines.get().delivery)] == [15]


@pytest.mark.django_db
def test_debit_note_needs_the_stock_of_the_boxes(boxed):
    with pytest.raises(ValidationError, match="Stock insuficiente"):
        _boxed_note(boxed, Invoice.DTEType.NOTA_DEBITO, 6)


@pytest.mark.django_db
def test_debit_note_rejects_units_that_are_not_an_exact_share_of_the_box(boxed):
    dozen = UoM.objects.create(
        name="Docena", ratio=12, category=boxed["unit"].category, uom_type=UoM.Type.BIGGER
    )
    SaleLine.objects.filter(pk=boxed["first"].pk).update(uom=dozen)
    with pytest.raises(ValidationError, match="no equivale a una cantidad exacta"):
        _boxed_note(boxed, Invoice.DTEType.NOTA_DEBITO, 1, moved=5, uom=boxed["unit"])


@pytest.mark.django_db
def test_purchase_credit_note_reverses_the_cost_of_the_boxes_once(boxed):
    """La nota trae el costo por caja: 1 caja de $6.000 son 10 unidades de $600, no de $6.000."""
    settings = AccountingSettings.get_solo()
    settings.stock_input_account = Account.objects.create(
        code="2.1.09.972", name="Puente", account_type=AccountType.LIABILITY
    )
    settings.save()
    supplier = Contact.objects.create(name="Proveedor 972", tax_id="76111333-4")
    order = PurchaseOrder.objects.create(supplier=supplier, warehouse=boxed["wh"])
    line = PurchaseLine.objects.create(
        order=order, product=boxed["product"], quantity=3, unit_cost=6000, uom=boxed["box"]
    )
    note = Invoice.objects.create(
        dte_type=Invoice.DTEType.NOTA_CREDITO, purchase_order=order, status=Invoice.Status.POSTED
    )
    note.lines.create(
        purchase_line=line, product=line.product, quantity=1, uom=line.uom, unit_price=6000
    )

    doc = NoteCheckoutService.process_logistics_from_invoice(
        note.id,
        boxed["wh"].id,
        "2026-12-02",
        [{"product_id": line.product_id, "line_id": line.id, "quantity": 1}],
    )

    assert isinstance(doc, PurchaseReturn)
    assert _moved(doc) == [(10, 600)]
    entry = doc.journal_entry.items.all()
    assert (sum(i.debit for i in entry), sum(i.credit for i in entry)) == (6000, 6000)


@pytest.mark.django_db
def test_credit_note_reverses_cost_of_every_returned_product(env):
    """#992: la ruta retirada devolvía el stock sin revertir el costo de venta."""
    Location.objects.get_or_create(location_type="VENDOR", defaults={"name": "Proveedor"})
    second = Product.objects.create(
        name="Cartulina",
        internal_code="ST-992",
        product_type=Product.Type.STORABLE,
        uom=env["uom"],
        category=env["storable"].category,
        track_inventory=True,
        cost_price=Decimal("800"),
    )
    products = [env["storable"], second]  # costo 500 y 800
    order, invoice = _make_posted_invoice(env, [(p, 4) for p in products], number="F-992")
    previous = set(JournalEntry.objects.values_list("id", flat=True))

    NoteCheckoutService._process_full_checkout_internal(
        original_invoice_id=invoice.id,
        note_type=Invoice.DTEType.NOTA_CREDITO,
        selected_items=[
            {
                "product_id": p.id,
                "line_id": order.lines.get(product=p).id,
                "quantity": 2,
                "unit_price": 1000,
            }
            for p in products
        ],
        logistics_data={"warehouse_id": env["wh"].id, "delivery_type": "IMMEDIATE"},
        registration_data={"document_number": "NC-992"},
        reason="Devolución",
    )

    items = JournalItem.objects.exclude(entry_id__in=previous)
    balance = {
        name: sum(i.debit - i.credit for i in items.filter(account__name=name))
        for name in ("Inventario", "Costo de Ventas")
    }
    assert balance == {
        "Inventario": Decimal("2600"),
        "Costo de Ventas": Decimal("-2600"),
    }
