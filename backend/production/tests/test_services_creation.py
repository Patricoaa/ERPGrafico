from decimal import Decimal

import pytest

from production.models import WorkOrder
from production.services import WorkOrderService


@pytest.fixture
def manufacturable_product(db):
    from inventory.models import Product, ProductCategory, UoM, UoMCategory

    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    prod_cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    return Product.objects.create(
        name="Tarjeta Test",
        internal_code="TARJ-TEST-001",
        product_type=Product.Type.MANUFACTURABLE,
        uom=uom,
        category=prod_cat,
    )


@pytest.fixture
def sale_line_factory(db, manufacturable_product, sale_order_factory):
    def make(order=None, **kwargs):
        from inventory.models import UoM
        from sales.models import SaleLine

        uom = UoM.objects.get(name="unidad")
        order = order or sale_order_factory()
        return SaleLine.objects.create(
            order=order,
            product=manufacturable_product,
            quantity=Decimal("100"),
            unit_price=Decimal("1000"),
            uom=uom,
            **kwargs,
        )

    return make


@pytest.fixture
def delivery_factory(db):
    def make(order, warehouse, **kwargs):
        from datetime import date

        from sales.models import SaleDelivery

        return SaleDelivery.objects.create(
            sale_order=order,
            warehouse=warehouse,
            delivery_date=kwargs.pop("delivery_date", date.today()),
            **kwargs,
        )

    return make


@pytest.mark.django_db
def test_create_from_sale_line_uses_delivery_warehouse(
    sale_line_factory, warehouse_factory, delivery_factory
):
    """When a delivery with warehouse exists, uses that warehouse."""
    wh = warehouse_factory(name="Bodega Principal", code="WH-MAIN")
    sale_line = sale_line_factory()
    delivery_factory(order=sale_line.order, warehouse=wh)

    ot = WorkOrderService.create_from_sale_line(sale_line)

    assert ot.warehouse == wh


@pytest.mark.django_db
def test_create_from_sale_line_no_deliveries_does_not_crash(sale_line_factory, warehouse_factory):
    """When sale order has no deliveries at all, must not raise AttributeError."""
    warehouse_factory(name="Default", code="WH-DEF2")
    sale_line = sale_line_factory()

    # Before fix: sale_line.order.deliveries.first().warehouse → AttributeError
    ot = WorkOrderService.create_from_sale_line(sale_line)

    assert isinstance(ot, WorkOrder)
    assert ot.pk is not None


@pytest.fixture
def component_product(db):
    from inventory.models import Product, ProductCategory, UoM, UoMCategory

    uom_cat, _ = UoMCategory.objects.get_or_create(name="Unidades")
    uom, _ = UoM.objects.get_or_create(name="unidad", defaults={"ratio": 1, "category": uom_cat})
    prod_cat, _ = ProductCategory.objects.get_or_create(name="Test", defaults={"prefix": "TST"})
    return Product.objects.create(
        name="Componente Test",
        internal_code="COMP-TEST-001",
        product_type=Product.Type.STORABLE,
        uom=uom,
        category=prod_cat,
    )


@pytest.mark.django_db
def test_create_from_request_payload_with_initial_materials(
    manufacturable_product, component_product, warehouse_factory
):
    from inventory.models import UoM

    uom = UoM.objects.get(name="unidad")
    wh = warehouse_factory()

    payload = {
        "product_id": manufacturable_product.id,
        "quantity": 10,
        "uom_id": uom.id,
        "warehouse_id": wh.id,
        "description": "Manual with materials",
        "stage_data": {"product_description": "Trabajo"},
        "initial_materials": [
            {
                "component_id": component_product.id,
                "quantity_planned": "5.00",
                "is_outsourced": False,
            }
        ],
    }

    ot = WorkOrderService.create_from_request_payload(payload, files=None, user=None)

    assert ot is not None
    assert ot.description == "Manual with materials"
    assert ot.materials.count() == 1
    material = ot.materials.first()
    assert material.component_id == component_product.id
    assert float(material.quantity_planned) == 5.0
    assert material.is_outsourced is False


@pytest.mark.django_db
def test_create_from_request_payload_rolls_back_on_invalid_material(
    manufacturable_product, component_product, warehouse_factory
):
    from rest_framework.exceptions import ValidationError

    from inventory.models import UoM

    uom = UoM.objects.get(name="unidad")
    wh = warehouse_factory()

    payload = {
        "product_id": manufacturable_product.id,
        "quantity": 10,
        "uom_id": uom.id,
        "warehouse_id": wh.id,
        "description": "Manual fail rollback",
        "stage_data": {"product_description": "Trabajo"},
        "initial_materials": [
            {
                "component_id": component_product.id,
                "quantity_planned": "5.00",
                "is_outsourced": True,  # true without supplier_id -> invalid
            }
        ],
    }

    initial_count = WorkOrder.objects.count()

    with pytest.raises(ValidationError):
        WorkOrderService.create_from_request_payload(payload, files=None, user=None)

    assert WorkOrder.objects.count() == initial_count


@pytest.mark.django_db
def test_create_from_sale_line_applies_pos_planning_drafts(
    sale_line_factory, warehouse_factory, component_product
):
    """Materials / outsourced drafts from the POS drawer become OT materials."""
    from contacts.models import Contact
    from inventory.models import Product

    warehouse_factory(name="Default", code="WH-DEF3")
    supplier = Contact.objects.create(name="Imprenta Externa", tax_id="76.111.111-1")
    service = Product.objects.create(
        name="Servicio Troquelado",
        internal_code="SRV-TEST-001",
        product_type=Product.Type.SERVICE,
        uom=component_product.uom,
        category=component_product.category,
    )
    sale_line = sale_line_factory(
        manufacturing_data={
            "phases": {"press": True},
            "materials_draft": [{"product_id": component_product.id, "quantity": "5"}],
            "outsourced_draft": [
                {
                    "product_id": service.id,
                    "supplier_id": supplier.id,
                    "quantity": "2",
                    "unit_price": "1500",
                    "document_type": "FACTURA",
                },
                # Stale draft entry: product no longer exists, must be skipped.
                {"product_id": 999999, "supplier_id": supplier.id, "quantity": "1"},
            ],
        }
    )

    ot = WorkOrderService.create_from_sale_line(sale_line)

    stock = ot.materials.get(is_outsourced=False)
    assert (stock.component_id, stock.quantity_planned) == (component_product.id, Decimal("5"))
    outsourced = ot.materials.get(is_outsourced=True)
    assert outsourced.component_id == service.id
    assert outsourced.supplier_id == supplier.id
    assert outsourced.unit_price == Decimal("1500")
    assert ot.materials.count() == 2
