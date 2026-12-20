"""#402 / ADR-0204: the cart's own draft must not reserve stock against its own checkout."""

# ruff: noqa: F811 (pytest fixture imported from a sibling module)

from decimal import Decimal

import pytest

from billing.services import BillingService
from billing.tests.test_note_invoice_lines import env  # noqa: F401
from inventory.models import Location, Product, StockMove, Warehouse
from production.models import WorkOrder
from sales.models import DraftCart
from treasury.tests.helpers import make_pos_session


@pytest.mark.django_db
def test_own_draft_does_not_create_a_replenishment_order(env, django_user_model):
    user = django_user_model.objects.create_superuser(username="cajero", password="x")
    warehouse = Warehouse.objects.create(name="Bodega", code="B402")
    base = env["service"]
    product = Product.objects.create(
        name="Calendario",
        internal_code="CAL-DR",
        product_type=Product.Type.MANUFACTURABLE,
        allows_immediate_delivery=False,
        track_inventory=True,
        uom=base.uom,
        category=base.category,
        cost_price=Decimal("10"),
    )
    supplier, _ = Location.objects.get_or_create(
        location_type="SUPPLIER", defaults={"name": "Prov"}
    )
    shelf, _ = Location.objects.get_or_create(
        location_type="INTERNAL", warehouse=warehouse, defaults={"name": "Interno"}
    )
    StockMove.objects.create(
        product=product,
        source_location=supplier,
        destination_location=shelf,
        quantity=Decimal("20"),
    )
    session = make_pos_session(user)
    draft = DraftCart.objects.create(
        pos_session=session, created_by=user, items=[{"id": product.id, "quantity": 15}]
    )

    BillingService.pos_checkout(
        order_data={
            "customer": env["invoice"].contact_id,
            "lines": [
                {
                    "product": product.id,
                    "description": "Calendario",
                    "quantity": "15",
                    "uom": base.uom.id,
                    "unit_price": "1000",
                    "tax_rate": "19",
                }
            ],
        },
        dte_type="BOLETA",
        payment_method="CREDIT",
        is_pending_registration=True,
        delivery_type="SCHEDULED",
        delivery_date="2027-01-10",
        pos_session_id=session.id,
        draft_id=str(draft.id),
        direct_credit_approval=True,
        user=user,
    )

    assert not DraftCart.objects.filter(id=draft.id).exists()
    assert not WorkOrder.objects.exists()
