"""OT manual: obligatorios, planificación y cambio de volumen."""

import uuid
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError
from rest_framework.test import APIClient

from inventory.models import Product, ProductCategory, UoM, UoMCategory, Warehouse
from production.models import WorkOrder
from production.services import WorkOrderService

pytestmark = pytest.mark.django_db


@pytest.fixture
def shop(admin_user):
    category = UoMCategory.objects.create(name="Unidades")
    unit = UoM.objects.create(name="Un", category=category, ratio=1)
    hundred = UoM.objects.create(name="Ciento", category=category, ratio=100)
    warehouse = Warehouse.objects.create(name="Bodega", code="B1")
    product = Product.objects.create(
        name="Folleto",
        product_type="MANUFACTURABLE",
        category=ProductCategory.objects.create(name="Impresos", prefix="IMP"),
        uom=unit,
        track_inventory=True,
    )
    client = APIClient()
    client.force_authenticate(user=admin_user)

    def _post(description="Tríptico", quantity="10", **extra):
        payload = {
            "product_id": product.pk,
            "quantity": quantity,
            "uom_id": unit.pk,
            "warehouse_id": warehouse.pk,
            "stage_data": {"product_description": description},
            **extra,
        }
        return client.post(
            "/api/production/orders/",
            payload,
            format="json",
            HTTP_IDEMPOTENCY_KEY=str(uuid.uuid4()),
        )

    return {"post": _post, "product": product, "unit": unit, "hundred": hundred}


@pytest.mark.parametrize("overrides", [{"quantity": "0"}, {"description": "  "}])
def test_manual_order_requires_its_mandatory_data(shop, overrides):
    response = shop["post"](**overrides)

    assert response.status_code == 400, response.data
    assert not WorkOrder.objects.exists()


def test_a_product_with_bill_of_materials_needs_no_description(shop):
    Product.objects.filter(pk=shop["product"].pk).update(has_bom=True)

    assert shop["post"](description="").status_code == 201


def test_manual_order_keeps_its_planning(shop):
    response = shop["post"](start_date="2026-12-20", estimated_completion_date="2026-12-24")

    assert response.status_code == 201, response.data
    order = WorkOrder.objects.get(pk=response.data["id"])
    assert (str(order.start_date), str(order.estimated_completion_date)) == (
        "2026-12-20",
        "2026-12-24",
    )


def test_changing_the_volume_keeps_the_unit_name(shop):
    order = WorkOrder.objects.get(pk=shop["post"]().data["id"])

    WorkOrderService.update_volume(order, 3, shop["hundred"].pk)

    order.refresh_from_db()
    assert (order.stage_data["quantity"], order.stage_data["uom_name"]) == (3, "Ciento")
    with pytest.raises(ValidationError, match="mayor que cero"):
        WorkOrderService.update_volume(order, Decimal("0"), shop["hundred"].pk)
