"""
M4a (ADR-0081): la factura tiene líneas propias, la orden lleva quantity_invoiced e
invoicing_status, y factura ↔ orden se deriva de las líneas (N:M, decisión D1).
"""

from datetime import date
from decimal import Decimal
from io import StringIO

import pytest
from django.core.management import call_command
from django.db import connection

from accounting.models import Account, AccountingSettings, AccountType
from billing.invoicing import InvoicingService
from billing.models import Invoice, InvoiceLine
from billing.selectors import InvoiceSelectorExt
from billing.services import BillingService
from contacts.models import Contact
from core.documents.output import build_document
from inventory.models import Product, ProductCategory, UoM, UoMCategory, Warehouse
from purchasing.models import PurchaseLine, PurchaseOrder
from sales.models import SaleLine, SaleOrder


@pytest.fixture
def env(db):
    def acc(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = acc("1.1.03.081", "Clientes", AccountType.ASSET)
    settings.default_revenue_account = acc("4.1.01.081", "Ventas", AccountType.INCOME)
    settings.default_tax_payable_account = acc("2.1.05.081", "IVA Débito", AccountType.LIABILITY)
    settings.default_payable_account = acc("2.1.01.081", "Proveedores", AccountType.LIABILITY)
    settings.default_tax_receivable_account = acc("1.1.06.081", "IVA Crédito", AccountType.ASSET)
    settings.stock_input_account = acc(
        "2.1.09.081", "Mercadería por recibir", AccountType.LIABILITY
    )
    settings.save()

    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    products = [
        Product.objects.create(
            name=f"Servicio {i}",
            internal_code=f"SRV-81{i}",
            product_type=Product.Type.SERVICE,
            uom=uom,
            category=cat,
            cost_price=Decimal("0"),
        )
        for i in range(2)
    ]
    customer = Contact.objects.create(name="Imprenta Norte", tax_id="12345678-9")
    supplier = Contact.objects.create(name="Papelera Sur", tax_id="22222222-2")
    return {"uom": uom, "products": products, "customer": customer, "supplier": supplier}


def _sale_order(env, quantities=(2, 3)):
    order = SaleOrder.objects.create(
        customer=env["customer"], date=date(2026, 10, 1), status=SaleOrder.Status.CONFIRMED
    )
    for product, qty in zip(env["products"], quantities, strict=True):
        SaleLine.objects.create(
            order=order,
            product=product,
            quantity=Decimal(qty),
            unit_price=Decimal("1000"),
            tax_rate=Decimal("19"),
            uom=env["uom"],
        )
    order.recalculate_totals() if hasattr(order, "recalculate_totals") else None
    order.refresh_from_db()
    return order


@pytest.mark.django_db
def test_sale_invoice_gets_own_lines_and_order_counters(env):
    order = _sale_order(env)

    invoice = BillingService.create_sale_invoice(
        order, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
    )

    lines = list(invoice.lines.order_by("id"))
    assert [(il.sale_line.product_id, il.quantity) for il in lines] == [
        (env["products"][0].id, Decimal("2")),
        (env["products"][1].id, Decimal("3")),
    ]
    order.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.INVOICED
    assert [sl.quantity_invoiced for sl in order.lines.order_by("id")] == [
        Decimal("2"),
        Decimal("3"),
    ]

    # Contrato de lectura compatible: id = línea de OV, + invoice_line_id
    data = InvoiceSelectorExt.get_lines(invoice)
    assert [item["id"] for item in data] == [il.sale_line_id for il in lines]
    assert [item["invoice_line_id"] for item in data] == [il.id for il in lines]


@pytest.mark.django_db
def test_cancelling_invoice_resets_order_counters(env):
    order = _sale_order(env)
    invoice = BillingService.create_sale_invoice(
        order, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
    )

    BillingService.cancel_invoice(invoice)

    order.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.PENDING
    assert all(sl.quantity_invoiced == 0 for sl in order.lines.all())


@pytest.mark.django_db
def test_partial_status_when_some_quantity_is_invoiced(env):
    order = _sale_order(env)
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA, sale_order=order, contact=env["customer"]
    )
    first = order.lines.order_by("id").first()
    InvoiceLine.objects.create(
        invoice=invoice, sale_line=first, product=first.product, quantity=Decimal("1")
    )

    InvoicingService.recompute_order(order)

    order.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.PARTIAL


@pytest.mark.django_db
def test_purchase_bill_gets_own_lines(env):
    warehouse = Warehouse.objects.create(name="Bodega", code="WH-81")
    po = PurchaseOrder.objects.create(
        number="PO-81",
        supplier=env["supplier"],
        warehouse=warehouse,
        total=0,
        total_net=0,
        total_tax=0,
        status=PurchaseOrder.Status.CONFIRMED,
    )
    PurchaseLine.objects.create(
        order=po,
        product=env["products"][0],
        quantity=Decimal("4"),
        unit_cost=Decimal("500"),
        uom=env["uom"],
    )

    invoice = BillingService.create_purchase_bill(
        po, dte_type=Invoice.DTEType.PURCHASE_INV, status=Invoice.Status.DRAFT
    )

    assert invoice.lines.get().purchase_line.order == po
    po.refresh_from_db()
    assert po.invoicing_status == PurchaseOrder.InvoicingStatus.INVOICED


@pytest.mark.django_db
def test_legacy_note_lines_are_the_notes_own_lines(env):
    order = _sale_order(env)
    note = Invoice.objects.create(
        dte_type=Invoice.DTEType.NOTA_DEBITO, sale_order=order, contact=env["customer"]
    )
    note_line = SaleLine.objects.create(
        order=order,
        product=env["products"][0],
        quantity=Decimal("1"),
        unit_price=Decimal("50"),
        uom=env["uom"],
        related_note=note,
    )

    assert [item["id"] for item in InvoiceSelectorExt.get_lines(note)] == [note_line.id]


@pytest.mark.django_db
def test_multi_order_invoice_relations_come_from_lines(env):
    order_a, order_b = _sale_order(env), _sale_order(env)
    invoice = BillingService.create_sale_invoice(
        order_a, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
    )
    line_b = order_b.lines.first()
    InvoiceLine.objects.create(
        invoice=invoice, sale_line=line_b, product=line_b.product, quantity=line_b.quantity
    )

    assert {o.pk for o in InvoicingService.orders_of(invoice)} == {order_a.pk, order_b.pk}
    assert list(InvoicingService.invoices_of(order_b)) == [invoice]


@pytest.mark.django_db
def test_backfill_command_dry_run_and_apply(env):
    order = _sale_order(env)
    legacy = Invoice.objects.create(
        dte_type=Invoice.DTEType.FACTURA,
        sale_order=order,
        contact=env["customer"],
        status=Invoice.Status.POSTED,
    )

    out = StringIO()
    call_command("backfill_invoice_lines", stdout=out)
    assert "facturas con líneas espejo: 1" in out.getvalue()
    assert not legacy.lines.exists()

    call_command("backfill_invoice_lines", "--apply", stdout=StringIO())
    assert legacy.lines.count() == 2
    order.refresh_from_db()
    assert order.invoicing_status == SaleOrder.InvoicingStatus.INVOICED


@pytest.mark.django_db
def test_sale_invoice_lines_expose_net_amounts(env):
    """ADR-0083/0084: la ficha muestra netos; venta gross-first → reparto exacto de total_net."""
    order = _sale_order(env)
    invoice = BillingService.create_sale_invoice(
        order, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
    )
    invoice.refresh_from_db()

    data = InvoiceSelectorExt.get_lines(invoice)
    nets = [Decimal(item["subtotal_net"]) for item in data]
    assert sum(nets) == invoice.total_net
    assert all(Decimal(item["subtotal_net"]) <= Decimal(str(item["subtotal"])) for item in data)
    for item in data:
        assert Decimal(item["unit_price_net"]) == (
            Decimal(item["subtotal_net"]) / Decimal(str(item["quantity"]))
        ).quantize(Decimal("0.01"))


@pytest.mark.django_db
def test_sale_invoice_without_folio_is_born_draft(env):
    """ADR-0084: emitida exige folio; sin número la factura nace en borrador."""
    order = _sale_order(env)
    invoice = BillingService.create_sale_invoice(order, Invoice.DTEType.FACTURA)
    assert invoice.status == Invoice.Status.DRAFT
    assert invoice.journal_entry is None or invoice.journal_entry.status != "POSTED"


def _read_lines(kind, order):
    """Líneas tal como las entrega el detalle de la orden."""
    from purchasing.selectors import PurchaseOrderSelector
    from purchasing.serializers import PurchaseOrderSerializer
    from sales.selectors import SaleOrderSelector
    from sales.serializers import SaleOrderSerializer

    if kind == "sale":
        loaded = SaleOrderSelector.get_read_queryset().get(pk=order.pk)
        SaleOrderSelector.preload_reserved_stock([loaded])
        return SaleOrderSerializer(loaded).data["lines"]
    loaded = PurchaseOrderSelector.get_base_queryset().get(pk=order.pk)
    return PurchaseOrderSerializer(loaded).data["lines"]


def _quantities(lines):
    return [
        (Decimal(line["quantity_invoiced"]), Decimal(line["quantity_issued"])) for line in lines
    ]


@pytest.mark.django_db
def test_a_draft_reserves_the_quantity_but_does_not_issue_it(env):
    """P1-6 / ADR-0253: el borrador bloquea volver a facturar; emitido solo cuenta con folio."""
    order = _sale_order(env)
    invoice = BillingService.create_sale_invoice(
        order, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
    )
    assert _quantities(_read_lines("sale", order)) == [(2, 0), (3, 0)]

    # Emitida pero sin folio: sigue pendiente (misma regla que la cabecera de la orden).
    Invoice.objects.filter(pk=invoice.pk).update(status=Invoice.Status.POSTED, number="")
    assert _quantities(_read_lines("sale", order)) == [(2, 0), (3, 0)]

    Invoice.objects.filter(pk=invoice.pk).update(number="9101")
    assert _quantities(_read_lines("sale", order)) == [(2, 2), (3, 3)]

    Invoice.objects.filter(pk=invoice.pk).update(status=Invoice.Status.CANCELLED)
    assert [issued for _, issued in _quantities(_read_lines("sale", order))] == [0, 0]


@pytest.mark.django_db
def test_issued_adds_up_invoices_and_ignores_notes(env):
    order = _sale_order(env)
    first = order.lines.order_by("id").first()
    for dte, number, qty in (("FACTURA", "1", 1), ("BOLETA", "2", 1), ("NOTA_CREDITO", "3", 1)):
        invoice = Invoice.objects.create(
            dte_type=dte, number=number, status=Invoice.Status.POSTED, contact=env["customer"]
        )
        InvoiceLine.objects.create(
            invoice=invoice, sale_line=first, product=first.product, quantity=Decimal(qty)
        )
    InvoicingService.recompute_order(order)

    assert _quantities(_read_lines("sale", order)) == [(2, 2), (0, 0)]


@pytest.mark.django_db
def test_purchase_lines_expose_the_issued_quantity(env):
    po = PurchaseOrder.objects.create(
        supplier=env["supplier"],
        warehouse=Warehouse.objects.create(name="Bodega 252", code="B252"),
        date=date(2026, 10, 1),
    )
    PurchaseLine.objects.create(
        order=po,
        product=env["products"][0],
        quantity=Decimal("4"),
        unit_cost=Decimal("500"),
        uom=env["uom"],
    )
    invoice = BillingService.create_purchase_bill(
        po, dte_type=Invoice.DTEType.PURCHASE_INV, status=Invoice.Status.DRAFT
    )
    assert _quantities(_read_lines("purchase", po)) == [(4, 0)]
    Invoice.objects.filter(pk=invoice.pk).update(status=Invoice.Status.POSTED, number="77")
    assert _quantities(_read_lines("purchase", po)) == [(4, 4)]


@pytest.mark.django_db
def test_issued_quantity_is_null_when_the_response_did_not_load_it(env):
    """`null` se distingue de 0: el cliente no debe leer «nada emitido»."""
    from sales.serializers import SaleLineSerializer

    line = _sale_order(env).lines.first()
    assert SaleLineSerializer(line).data["quantity_issued"] is None


def _discounted_order(env):
    """2 × $1.190 con 10 % en la línea y $142 de descuento global: total $2.000."""
    order = SaleOrder.objects.create(
        customer=env["customer"],
        date=date(2026, 10, 1),
        status=SaleOrder.Status.CONFIRMED,
        total_discount_amount=Decimal("142"),
    )
    SaleLine.objects.create(
        order=order,
        product=env["products"][0],
        quantity=Decimal("2"),
        uom=env["uom"],
        unit_price=Decimal("1000"),
        unit_price_gross=Decimal("1190"),
        tax_rate=Decimal("19"),
        discount_percentage=Decimal("10"),
        discount_amount=Decimal("238"),
    )
    order.recalculate_totals()
    order.refresh_from_db()
    return order


@pytest.mark.django_db
@pytest.mark.parametrize("document", ["order", "invoice"])
def test_printed_sale_shows_its_discounts_and_net_lines(env, document):
    """ADR-0261: descuento de línea en el detalle y global en los totales; las líneas suman neto."""
    order = _discounted_order(env)
    if document == "order":
        source, label = order, "sales.saleorder"
    else:
        source = BillingService.create_sale_invoice(
            order, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
        )
        label = "billing.invoice"

    doc = build_document(label, source.pk)

    table = next(block for block in doc.blocks if block.kind == "table")
    assert "Dto. 10 %: −$238 (IVA incl.)" in table.rows[0][0].detail
    assert sum(row[3] for row in table.rows) == Decimal("1681")
    totals = next(block for block in doc.blocks if block.kind == "totals")
    assert [(row.label, row.amount) for row in totals.rows][:2] == [
        ("Descuento global (IVA incl.)", Decimal("-142")),
        ("Neto", Decimal("1681")),
    ]


@pytest.mark.django_db
def test_partial_invoice_line_exposes_its_own_discount(env):
    """La ficha muestra el descuento de lo facturado, no el de toda la línea de la orden."""
    order = _discounted_order(env)
    invoice = BillingService.create_sale_invoice(
        order, Invoice.DTEType.FACTURA, status=Invoice.Status.DRAFT
    )
    invoice.lines.update(quantity=Decimal("1"), discount_amount=Decimal("119"))

    assert Decimal(str(InvoiceSelectorExt.get_lines(invoice)[0]["discount_amount"])) == Decimal(
        "119"
    )


@pytest.mark.django_db
def test_printed_purchase_invoice_keeps_its_net_lines(env):
    """Las líneas de compra ya son netas: no se reparte el total del documento."""
    invoice = Invoice.objects.create(
        dte_type=Invoice.DTEType.PURCHASE_INV,
        contact=env["supplier"],
        total_net=Decimal("999"),
    )
    InvoiceLine.objects.create(
        invoice=invoice,
        product=env["products"][0],
        description="Papel",
        uom=env["uom"],
        quantity=Decimal("2"),
        unit_price=Decimal("500.50"),
        subtotal=Decimal("1001"),
    )

    table = next(
        b for b in build_document("billing.invoice", invoice.pk).blocks if b.kind == "table"
    )

    assert table.rows[0][2:] == (Decimal("500.50"), Decimal("1001"))


def _purchase_order(env):
    order = PurchaseOrder.objects.create(
        supplier=env["supplier"],
        date=date(2026, 10, 1),
        warehouse=Warehouse.objects.create(name="Bodega", code="BOD-ORD"),
    )
    for product in env["products"]:
        PurchaseLine.objects.create(
            order=order, product=product, uom=env["uom"], quantity=2, unit_cost=Decimal("500")
        )
    return order


@pytest.mark.django_db
@pytest.mark.parametrize("kind", ["sale", "purchase"])
def test_order_lines_keep_their_position(env, kind):
    """Sin un orden explícito, Postgres puede mover al final la línea que se modificó."""
    order = _sale_order(env) if kind == "sale" else _purchase_order(env)
    ids = list(order.lines.order_by("id").values_list("pk", flat=True))
    order.lines.filter(pk=ids[0]).update(quantity_invoiced=1)

    with connection.cursor() as cursor:
        if connection.vendor == "sqlite":  # Invierte toda consulta que no declare su orden.
            cursor.execute("PRAGMA reverse_unordered_selects = ON")
        try:
            lines = _read_lines(kind, order)
        finally:
            if connection.vendor == "sqlite":
                cursor.execute("PRAGMA reverse_unordered_selects = OFF")

    assert [line["id"] for line in lines] == ids
