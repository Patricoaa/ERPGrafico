"""ADR-0108, enmienda 1: el crédito directo en caja depende de la regla de Aprobaciones."""

# ruff: noqa: F811 (pytest fixture imported from a sibling module)

import pytest

from billing.services import BillingService
from billing.tests.test_note_invoice_lines import env  # noqa: F401
from core.tests.rbac_factories import make_user
from inventory.models import Warehouse
from sales.models import SaleOrder
from treasury.tests.helpers import make_pos_session
from workflow.models import TaskAssignmentRule


def _sell_on_credit(env, user):
    product = env["service"]
    return BillingService.pos_checkout(
        order_data={
            "customer": env["invoice"].contact_id,
            "lines": [
                {
                    "product": product.id,
                    "description": "Servicio",
                    "quantity": "1",
                    "uom": product.uom_id,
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
        pos_session_id=make_pos_session(user).id,
        direct_credit_approval=True,
        user=user,
    )


@pytest.mark.django_db
def test_cashier_outside_the_rule_cannot_approve_their_own_credit(env):
    before = SaleOrder.objects.count()
    with pytest.raises(Exception) as error:
        _sell_on_credit(env, make_user("cashier"))
    assert "rédito" in str(error.value)
    assert SaleOrder.objects.count() == before


@pytest.mark.django_db
def test_person_in_the_rule_approves_at_the_register(env):
    approver = make_user("approver")
    Warehouse.objects.create(name="Bodega", code="BAP")
    TaskAssignmentRule.objects.create(task_type="CREDIT_POS_REQUEST", assigned_user=approver)
    _sell_on_credit(env, approver)
    order = SaleOrder.objects.latest("id")
    assert order.credit_assignment_origin == SaleOrder.CreditOrigin.MANUAL
