"""#974: costo, reserva y contadores de órdenes en otra unidad que la base (cajas de 10)."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError

from accounting.models import Account, AccountingSettings, AccountType, JournalItem
from billing.models import Invoice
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
from inventory.services import ProductService, StockService
from inventory.stock_analysis_selector import _reserved
from purchasing.models import PurchaseLine, PurchaseOrder
from purchasing.services import PurchasingService
from sales.models import DraftCart, SaleLine, SaleOrder
from sales.return_services import ReturnService
from sales.services import SalesService
from treasury.models import POSSession


@pytest.fixture
def shop(db):
    """50 unidades en stock a $500; ventas y compras se hacen en cajas de 10."""

    def account(code, name, kind):
        return Account.objects.create(code=code, name=name, account_type=kind)

    settings = AccountingSettings.get_solo()
    settings.default_receivable_account = account("1.1.01.974", "Clientes", AccountType.ASSET)
    settings.default_revenue_account = account("4.1.01.974", "Ventas", AccountType.INCOME)
    settings.default_expense_account = account("5.1.01.974", "Costo", AccountType.EXPENSE)
    settings.storable_inventory_account = account("1.2.01.974", "Inventario", AccountType.ASSET)
    settings.stock_input_account = account("2.1.09.974", "Puente", AccountType.LIABILITY)
    settings.save()

    category = UoMCategory.objects.create(name="Unidades 974")
    unit = UoM.objects.create(name="Unidad 974", ratio=1, category=category)
    box = UoM.objects.create(name="Caja 10", ratio=10, category=category, uom_type=UoM.Type.BIGGER)
    warehouse = Warehouse.objects.create(name="Bodega 974", code="B-974")
    internal, _ = Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interno"}
    )
    vendor, _ = Location.objects.get_or_create(
        location_type="VENDOR", defaults={"name": "Proveedores"}
    )
    product = Product.objects.create(
        name="Lápiz",
        internal_code="LAP-974",
        product_type=Product.Type.STORABLE,
        uom=unit,
        category=ProductCategory.objects.create(name="Insumos 974"),
        track_inventory=True,
    )
    Product.objects.filter(pk=product.pk).update(cost_price=500)
    product.refresh_from_db()
    StockService.create_move(
        product=product,
        quantity=Decimal("50"),
        source_location=vendor,
        destination_location=internal,
        unit_cost=Decimal("500"),
        description="Stock inicial",
    )
    contact = Contact.objects.create(name="Contacto 974", tax_id="76111974-3")
    return {
        "unit": unit,
        "box": box,
        "warehouse": warehouse,
        "product": product,
        "contact": contact,
    }


def _sale(shop, boxes):
    order = SaleOrder.objects.create(
        customer=shop["contact"], status=SaleOrder.Status.CONFIRMED, date=date(2026, 12, 1)
    )
    return SaleLine.objects.create(
        order=order, product=shop["product"], quantity=boxes, unit_price=9000, uom=shop["box"]
    )


def _dispatch(shop, line, quantity, uom):
    delivery = SalesService.partial_dispatch(
        line.order,
        shop["warehouse"],
        [{"line_id": line.pk, "quantity": quantity, "uom_id": uom.pk}],
    )
    line.refresh_from_db()
    return delivery


@pytest.mark.django_db
def test_dispatch_entry_matches_the_value_of_its_stock_moves(shop):
    line = _sale(shop, 2)

    delivery = _dispatch(shop, line, 2, shop["box"])

    moved = sum(m.quantity * m.unit_cost for m in StockMove.for_document(delivery))
    delivery.refresh_from_db()
    assert moved == 10000
    assert delivery.total_cost == moved
    assert sum(item.debit for item in delivery.journal_entry.items.all()) == moved


@pytest.mark.django_db
def test_reservation_counts_boxes_in_base_units_everywhere(shop):
    _sale(shop, 2)
    session = POSSession.objects.create(
        user=get_user_model().objects.create_user(username="caja974"), status="OPEN"
    )
    DraftCart.objects.create(
        pos_session=session,
        items=[
            {"product_id": shop["product"].pk, "quantity": 1, "uom_id": shop["box"].pk},
            {"product_id": shop["product"].pk, "quantity": 3},
        ],
    )
    product = Product.objects.get(pk=shop["product"].pk)

    assert product.get_qty_reserved() == 33
    assert product.qty_available == 17
    assert _reserved([product.pk])[product.pk] == 33
    ProductService.bulk_annotate_reserved_qty([product])
    assert product.annotated_qty_reserved == 33


@pytest.mark.django_db
def test_dispatch_in_loose_units_counts_a_share_of_the_box(shop):
    line = _sale(shop, 2)

    delivery = _dispatch(shop, line, 5, shop["unit"])

    assert line.quantity_delivered == Decimal("0.5")
    assert delivery.lines.get().unit_price == 900
    assert line.order.delivery_status == SaleOrder.DeliveryStatus.PARTIAL

    SalesService.annul_delivery(delivery, reason="Prueba")
    line.refresh_from_db()
    assert line.quantity_delivered == 0


@pytest.mark.django_db
def test_dispatch_needs_the_stock_of_the_boxes(shop):
    with pytest.raises(ValidationError, match="Stock insuficiente"):
        _dispatch(shop, _sale(shop, 6), 6, shop["box"])
    line = _sale(shop, 5)
    SaleOrder.objects.exclude(pk=line.order_id).update(status=SaleOrder.Status.CANCELLED)
    _dispatch(shop, line, 5, shop["box"])
    assert line.quantity_delivered == 5


@pytest.mark.django_db
@pytest.mark.parametrize(("quantity", "unit"), [(3, "box"), (21, "unit")])
def test_a_dispatch_cannot_exceed_the_order(shop, quantity, unit):
    line = _sale(shop, 2)

    with pytest.raises(ValidationError, match="más de lo pedido.*quedan 2 por despachar"):
        _dispatch(shop, line, quantity, shop[unit])

    line.refresh_from_db()
    assert line.quantity_delivered == 0
    assert not line.order.deliveries.exists()


@pytest.mark.django_db
def test_successive_dispatches_cannot_exceed_the_order(shop):
    line = _sale(shop, 2)
    delivery = _dispatch(shop, line, 15, shop["unit"])

    with pytest.raises(ValidationError, match="quedan 0.5 por despachar"):
        _dispatch(shop, line, 6, shop["unit"])
    _dispatch(shop, line, 5, shop["unit"])
    assert line.quantity_delivered == 2

    # Lo anulado se puede volver a despachar.
    SalesService.annul_delivery(delivery, reason="Prueba")
    _dispatch(shop, line, 15, shop["unit"])
    assert line.quantity_delivered == 2


@pytest.mark.django_db
def test_the_same_line_twice_in_a_dispatch_adds_up(shop):
    line = _sale(shop, 2)
    item = {"line_id": line.pk, "quantity": 2, "uom_id": shop["box"].pk}

    with pytest.raises(ValidationError, match="se indicaron 4"):
        SalesService.partial_dispatch(line.order, shop["warehouse"], [item, item])


@pytest.mark.django_db
def test_a_debit_note_dispatches_beyond_the_order(shop):
    """El extra lo cobra la nota."""
    line = _sale(shop, 2)
    _dispatch(shop, line, 2, shop["box"])
    note = Invoice.objects.create(
        dte_type=Invoice.DTEType.NOTA_DEBITO,
        sale_order=line.order,
        contact=shop["contact"],
        date=date(2026, 12, 2),
    )
    item = {"line_id": line.pk, "quantity": 1, "uom_id": shop["box"].pk}

    SalesService.create_delivery_from_note(line.order, shop["warehouse"], [item], related_note=note)

    line.refresh_from_db()
    assert line.quantity_delivered == 3


@pytest.mark.django_db
def test_annulling_a_dispatch_and_a_return_reverses_their_cost_entry(shop):
    """El asiento de costo es automático: la anulación de su documento sí puede revertirlo."""
    line = _sale(shop, 2)
    delivery = _dispatch(shop, line, 2, shop["box"])
    row = {"product_id": shop["product"].pk, "quantity": 1, "uom_id": shop["box"].pk}
    returned = ReturnService.create_return_from_note_request(
        line.order, [{**row, "unit_price": 9000}], shop["warehouse"].pk
    )
    ReturnService.confirm_return(returned)
    assert returned.lines.get().total_cost == 5000

    ReturnService.annul_return(returned.pk)
    SalesService.annul_delivery(delivery, reason="Prueba")

    assert shop["product"].qty_on_hand == 50
    inventory = AccountingSettings.get_solo().storable_inventory_account
    items = JournalItem.objects.filter(account=inventory)
    assert sum(i.debit - i.credit for i in items) == 0


def _purchase(shop, boxes):
    order = PurchaseOrder.objects.create(
        supplier=shop["contact"],
        warehouse=shop["warehouse"],
        status=PurchaseOrder.Status.CONFIRMED,
    )
    return PurchaseLine.objects.create(
        order=order, product=shop["product"], quantity=boxes, unit_cost=6000, uom=shop["box"]
    )


def _receive(shop, line, quantity, uom):
    receipt = PurchasingService.partial_receive(
        line.order,
        shop["warehouse"],
        [{"line_id": line.pk, "quantity": quantity, "uom": uom.pk}],
    )
    line.refresh_from_db()
    return receipt


@pytest.mark.django_db
def test_receipt_in_loose_units_keeps_the_unit_cost_and_the_pending_boxes(shop):
    line = _purchase(shop, 2)

    receipt = _receive(shop, line, 15, shop["unit"])

    assert [(m.quantity, m.unit_cost) for m in StockMove.for_document(receipt)] == [(15, 600)]
    assert line.quantity_received == Decimal("1.5")
    with pytest.raises(ValidationError, match="excede la pendiente"):
        _receive(shop, line, 6, shop["unit"])
    PurchasingService.annul_receipt(receipt, reason="Prueba")
    line.refresh_from_db()
    assert line.quantity_received == 0
