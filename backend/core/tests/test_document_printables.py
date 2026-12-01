"""Documentos imprimibles de la fase 3 (ADR-0169 §3, §6).

Cada documento se arma con su builder, renderiza en el marco común y no consulta por línea
(ADR-0118): el número de consultas con 1 línea es el mismo que con 4.
"""

from datetime import date
from decimal import Decimal

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.documents.output import build_document
from core.documents.output.renderer import render_html
from core.models import CompanySettings, DocumentSettings


def _render(label: str, pk: int) -> str:
    doc = build_document(label, pk)
    assert doc is not None
    return render_html(doc, company=CompanySettings.get_solo(), settings=DocumentSettings.get_solo())


def _queries(label: str, pk: int) -> int:
    with CaptureQueriesContext(connection) as ctx:
        build_document(label, pk)
    return len(ctx.captured_queries)


@pytest.fixture
def location_pair(db, warehouse):
    from inventory.models import Location

    source = Location.objects.create(name="Bodega A", location_type="INTERNAL", warehouse=warehouse)
    destination = Location.objects.create(name="Bodega B", location_type="INTERNAL", warehouse=warehouse)
    return source, destination


@pytest.fixture
def documents(db, sale_order_with_lines, purchase_order, invoice, work_order, product, uom, warehouse, location_pair):
    """label → (pk, add_line): un documento de cada tipo y cómo sumarle una línea."""
    from billing.models import InvoiceLine
    from inventory.models import InventoryDocument, InventoryDocumentDetail
    from production.models import BillOfMaterials, BillOfMaterialsLine, WorkOrderMaterial
    from purchasing.models import (
        PurchaseLine,
        PurchaseReceipt,
        PurchaseReceiptLine,
        PurchaseReturn,
        PurchaseReturnLine,
    )
    from sales.models import SaleDelivery, SaleDeliveryLine, SaleReturn, SaleReturnLine

    order = sale_order_with_lines
    sale_line = order.lines.first()
    components = iter(range(1, 100))

    def component():
        from inventory.models import Product

        n = next(components)
        return Product.objects.create(
            name=f"Componente {n}", code=f"CMP-{n}", category=product.category, product_type="STORABLE",
            uom=uom, sale_uom=uom, purchase_uom=uom,
        )

    source, destination = location_pair

    def purchase_line():
        return PurchaseLine.objects.create(
            order=purchase_order, product=product, quantity=Decimal("2"), uom=uom, unit_cost=Decimal("500")
        )

    po_line = purchase_line()
    delivery = SaleDelivery.objects.create(sale_order=order, warehouse=warehouse, delivery_date=date(2026, 11, 30))
    sale_return = SaleReturn.objects.create(sale_order=order, warehouse=warehouse, date=date(2026, 11, 30))
    receipt = PurchaseReceipt.objects.create(purchase_order=purchase_order, warehouse=warehouse, receipt_date=date(2026, 11, 30))
    purchase_return = PurchaseReturn.objects.create(purchase_order=purchase_order, warehouse=warehouse, date=date(2026, 11, 30))
    inventory_doc = InventoryDocument.objects.create(document_type="TRANSFER", reference="Traspaso")
    bom = BillOfMaterials.objects.create(product=product, name="LdM test", yield_quantity=Decimal("1"), yield_uom=uom)

    adders = {
        "sales.saleorder": (order.pk, lambda: order.lines.create(
            product=product, description="Extra", quantity=Decimal("1"), unit_price=Decimal("100"), uom=uom)),
        "sales.saledelivery": (delivery.pk, lambda: SaleDeliveryLine.objects.create(
            delivery=delivery, sale_line=sale_line, product=product, uom=uom, quantity=Decimal("1"),
            unit_price=Decimal("100"))),
        "sales.salereturn": (sale_return.pk, lambda: SaleReturnLine.objects.create(
            return_doc=sale_return, product=product, uom=uom, quantity=Decimal("1"), unit_price=Decimal("100"),
            unit_cost=Decimal("50"))),
        "purchasing.purchaseorder": (purchase_order.pk, purchase_line),
        "purchasing.purchasereceipt": (receipt.pk, lambda: PurchaseReceiptLine.objects.create(
            receipt=receipt, purchase_line=po_line, product=product, quantity_received=Decimal("1"), uom=uom,
            unit_cost=Decimal("500"), total_cost=Decimal("500"))),
        "purchasing.purchasereturn": (purchase_return.pk, lambda: PurchaseReturnLine.objects.create(
            return_doc=purchase_return, product=product, uom=uom, quantity=Decimal("1"), unit_cost=Decimal("500"),
            total_cost=Decimal("500"))),
        "billing.invoice": (invoice.pk, lambda: InvoiceLine.objects.create(
            invoice=invoice, product=product, description="Línea", quantity=Decimal("1"), uom=uom,
            unit_price=Decimal("100"), subtotal=Decimal("100"))),
        "inventory.inventorydocument": (inventory_doc.pk, lambda: InventoryDocumentDetail.objects.create(
            document=inventory_doc, product=product, quantity=Decimal("3"), source_location=source,
            destination_location=destination)),
        "production.workorder": (work_order.pk, lambda: WorkOrderMaterial.objects.create(
            work_order=work_order, component=component(), quantity_planned=Decimal("2"), uom=uom)),  # material único por OT
        "production.bom": (bom.pk, lambda: BillOfMaterialsLine.objects.create(
            bom=bom, component=component(), quantity=Decimal("1"), uom=uom)),  # un componente no se repite
    }
    for _pk, add in adders.values():
        if add is not adders["sales.saleorder"][1]:
            add()
    return adders


LABELS = [
    "sales.saleorder",
    "sales.saledelivery",
    "sales.salereturn",
    "purchasing.purchaseorder",
    "purchasing.purchasereceipt",
    "purchasing.purchasereturn",
    "billing.invoice",
    "inventory.inventorydocument",
    "production.workorder",
    "production.bom",
]


@pytest.mark.django_db
@pytest.mark.parametrize("label", LABELS)
def test_document_renders_in_common_frame(documents, label):
    pk, _ = documents[label]

    html = _render(label, pk)

    assert 'class="doc-head"' in html
    assert "block-table" in html


@pytest.mark.django_db
@pytest.mark.parametrize("label", LABELS)
def test_document_query_count_does_not_grow_with_lines(documents, label):
    pk, add_line = documents[label]
    build_document(label, pk)  # la primera lectura crea y cachea los singletons de configuración
    baseline = _queries(label, pk)

    for _ in range(3):
        add_line()

    assert _queries(label, pk) == baseline


@pytest.mark.django_db
def test_stock_move_renders(product, uom, location_pair):
    from inventory.models import StockMove

    source, destination = location_pair
    move = StockMove.objects.create(
        date=date(2026, 11, 30), product=product, uom=uom, quantity=Decimal("-4"),
        source_location=source, destination_location=destination, description="Traspaso interno",
    )

    html = _render("inventory.stockmove", move.pk)

    assert "Transferencia" in html
    assert "Traspaso interno" in html


@pytest.mark.django_db
def test_invoice_is_marked_as_internal_copy(documents):
    html = _render("billing.invoice", documents["billing.invoice"][0])

    assert "Copia interna — no válida como documento tributario" in html


@pytest.mark.django_db
def test_work_order_prints_specifications_and_plant_instructions(documents, work_order):
    work_order.stage_data = {
        "_version": 1,
        "print_type": "offset",
        "phases": {"prepress": True, "press": True, "postpress": False},
        "specifications": {"prepress": "Pliego 70×100", "press": "4/0 couché 130 g", "postpress": "Corte"},
        "folio_enabled": True,
        "folio_start": "1001",
    }
    work_order.save(update_fields=["stage_data"])
    settings = DocumentSettings.get_solo()
    settings.work_order_terms = "Revisar registro antes de tirar."
    settings.save()

    html = _render("production.workorder", work_order.pk)

    assert "Especificaciones" in html
    assert "Offset" in html
    assert "Pliego 70×100" in html
    assert "Corte" not in html  # fase de postimpresión inactiva
    assert "Desde 1001" in html
    assert "Instrucciones de planta" in html
    assert "Revisar registro antes de tirar." in html


# ── textos fijos (ADR-0169 §6) ───────────────────────────────────────────────

@pytest.mark.django_db
def test_draft_order_prints_current_terms_and_confirmed_prints_snapshot(sale_order_with_lines):
    settings = DocumentSettings.get_solo()
    settings.sale_order_terms = "Validez 15 días."
    settings.save()
    order = sale_order_with_lines
    order.status = "DRAFT"
    order.save(update_fields=["status"])

    assert "Validez 15 días." in _render("sales.saleorder", order.pk)

    order.status = "CONFIRMED"
    order.terms_snapshot = "Texto acordado."
    order.save(update_fields=["status", "terms_snapshot"])
    html = _render("sales.saleorder", order.pk)

    assert "Texto acordado." in html
    assert "Validez 15 días." not in html


@pytest.mark.django_db
def test_confirming_sale_order_snapshots_terms(contact, product, uom):
    from sales.models import SaleOrder
    from sales.services import SaleOrderService

    settings = DocumentSettings.get_solo()
    settings.sale_order_terms = "Despacho en 48 h."
    settings.save()
    order = SaleOrder.objects.create(customer=contact, status="DRAFT", notes="Entregar en recepción")
    order.lines.create(product=product, description="Item", quantity=Decimal("1"), unit_price=Decimal("1190"), uom=uom)

    SaleOrderService().confirm(order, user=None)
    order.refresh_from_db()
    settings.sale_order_terms = "Otro texto."
    settings.save()

    assert order.terms_snapshot == "Despacho en 48 h."
    html = _render("sales.saleorder", order.pk)
    assert "Despacho en 48 h." in html
    assert "Entregar en recepción" in html


@pytest.mark.django_db
def test_confirming_purchase_order_snapshots_terms(supplier_contact):
    from purchasing.models import PurchaseOrder
    from purchasing.services import PurchaseOrderService

    settings = DocumentSettings.get_solo()
    settings.purchase_order_terms = "Facturar a 30 días."
    settings.save()
    order = PurchaseOrder.objects.create(supplier=supplier_contact, status="DRAFT")

    PurchaseOrderService().confirm(order, user=None)
    order.refresh_from_db()

    assert order.terms_snapshot == "Facturar a 30 días."


@pytest.mark.django_db
def test_terms_are_limited_to_600_characters(api_client):
    response = api_client.patch(
        "/api/core/document-settings/current/", {"sale_order_terms": "x" * 601}, format="json"
    )

    assert response.status_code == 400
