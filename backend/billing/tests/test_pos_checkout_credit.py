"""Crédito del checkout POS: cupo, preaprobado y aprobación por tarea (#994)."""

from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from accounting.models import AccountingSettings
from billing.services import BillingService, _compute_cart_snapshot_hash
from billing.tests.test_pos_checkout_documents import _alloc, _checkout, _order, pos  # noqa: F401
from sales.models import SaleOrder
from workflow.models import Task

D = Decimal
Origin = SaleOrder.CreditOrigin
pytestmark = pytest.mark.django_db


@pytest.fixture
def customer(env):
    return env["customer"]


def _set(obj, **values):
    for name, value in values.items():
        setattr(obj, name, value)
    obj.save()


def _preapprove(percentage):
    _set(AccountingSettings.get_solo(), pos_default_credit_percentage=D(percentage))


def _approval(customer, status=Task.Status.COMPLETED, **data):
    data = {"customer_id": customer.id, "required_credit": "10000", **data}
    return Task.objects.create(
        title="Crédito", task_type="CREDIT_POS_REQUEST", status=status, data=data
    )


def _sell(env, pos, **kwargs):  # noqa: F811
    """Vende 10.000, por defecto todo a crédito, y devuelve el pedido releído."""
    kwargs.setdefault("payment_method", "CREDIT")
    order = _order(env)
    _checkout(order, pos, **kwargs)
    return SaleOrder.objects.get(pk=order.pk)


# ── Cupo y preaprobado ──────────────────────────────────────────────


def test_within_the_credit_limit(env, pos, customer):  # noqa: F811
    _set(customer, credit_limit=D("10000"))

    assert _sell(env, pos).credit_assignment_origin == Origin.CREDIT_PORTFOLIO


def test_over_the_credit_limit(env, pos, customer):  # noqa: F811
    _set(customer, credit_limit=D("9999"))

    with pytest.raises(ValidationError, match=r"requerido: \$10,000, .*disponible: \$9,999"):
        _sell(env, pos)


def test_without_limit_the_preapproved_percentage_applies(env, pos):  # noqa: F811
    _preapprove(30)

    order = _sell(env, pos, payment_method="CASH", payment_method_id=pos["cash"].id, amount="7000")

    assert order.credit_assignment_origin == Origin.FALLBACK


def test_over_the_preapproved_percentage(env, pos):  # noqa: F811
    _preapprove(30)

    with pytest.raises(ValidationError, match=r"\$3,001\) excede el límite de fallback"):
        _sell(env, pos, payment_method="CASH", payment_method_id=pos["cash"].id, amount="6999")


@pytest.mark.parametrize("is_default", [False, True])
def test_debt_blocks_the_preapproved_percentage(env, pos, customer, is_default):  # noqa: F811
    _preapprove(100)
    _set(customer, is_default_customer=is_default)
    _sell(env, pos)

    if is_default:  # el cliente genérico acumula ventas de muchas personas
        assert _sell(env, pos).credit_assignment_origin == Origin.FALLBACK
    else:
        with pytest.raises(ValidationError, match="no tiene crédito asignado"):
            _sell(env, pos)


def test_credit_is_what_the_list_does_not_pay(env, pos, customer):  # noqa: F811
    _set(customer, credit_limit=D("3000"))
    cash = _alloc(pos["cash"], 7000)

    order = _sell(env, pos, payments=[cash, {"method": "CREDIT", "amount": "3000"}])

    assert order.credit_assignment_origin == Origin.CREDIT_PORTFOLIO


# ── Cliente bloqueado ───────────────────────────────────────────────


def test_blocked_customer_gets_no_credit(env, pos, customer):  # noqa: F811
    _set(customer, credit_limit=D("99999"), credit_blocked=True)

    with pytest.raises(ValidationError, match="bloqueado contractualmente"):
        _sell(env, pos)


@pytest.mark.parametrize("is_default", [False, True])
def test_automatic_block_spares_the_default_customer(env, pos, customer, is_default):  # noqa: F811
    _set(
        customer,
        credit_limit=D("99999"),
        credit_auto_blocked=True,
        is_default_customer=is_default,
    )

    if is_default:
        assert _sell(env, pos).credit_assignment_origin == Origin.CREDIT_PORTFOLIO
    else:
        with pytest.raises(ValidationError, match="Auto-Bloqueado"):
            _sell(env, pos)


def test_blocked_customer_can_pay_in_full(env, pos, customer):  # noqa: F811
    _set(customer, credit_blocked=True)

    order = _sell(env, pos, payment_method="CASH", payment_method_id=pos["cash"].id)

    assert order.credit_assignment_origin is None


# ── Aprobación por tarea ────────────────────────────────────────────


def test_approval_overrides_the_block_and_is_consumed(env, pos, customer):  # noqa: F811
    _set(customer, credit_blocked=True)
    task = _approval(customer)

    order = _sell(env, pos, credit_approval_task_id=task.id)

    assert (order.credit_assignment_origin, order.credit_approval_task) == (Origin.MANUAL, task)
    task.refresh_from_db()
    assert task.data["consumed_by_invoice_id"] == order.invoices.get().id
    assert task.data["consumed_at"]


def test_approval_cannot_be_reused(env, pos, customer):  # noqa: F811
    task = _approval(customer)
    _sell(env, pos, credit_approval_task_id=task.id)

    with pytest.raises(ValidationError, match="ya fue utilizada"):
        _sell(env, pos, credit_approval_task_id=task.id)


def test_failed_sale_does_not_consume_the_approval(env, pos, customer):  # noqa: F811
    task = _approval(customer)

    with pytest.raises(ValidationError, match="al menos una cuenta"):
        _sell(env, pos, payment_method="TRANSFER", credit_approval_task_id=task.id)

    task.refresh_from_db()
    assert "consumed_by_invoice_id" not in task.data


def test_approval_of_another_customer(env, pos):  # noqa: F811
    task = _approval(env["other"])

    with pytest.raises(ValidationError, match="emitida para otro cliente"):
        _sell(env, pos, credit_approval_task_id=task.id)


def test_approval_for_a_smaller_amount(env, pos, customer):  # noqa: F811
    task = _approval(customer, required_credit="9999")

    with pytest.raises(ValidationError, match=r"\$10,000\) excede el monto .*\$9,999"):
        _sell(env, pos, credit_approval_task_id=task.id)


def test_approval_not_completed(env, pos, customer):  # noqa: F811
    task = _approval(customer, status=Task.Status.PENDING)

    with pytest.raises(ValidationError, match="aún no está completada"):
        _sell(env, pos, credit_approval_task_id=task.id)


def test_approval_not_found(env, pos):  # noqa: F811
    with pytest.raises(ValidationError, match="no encontrada"):
        _sell(env, pos, credit_approval_task_id=999999)


@pytest.mark.parametrize("approved_quantity", ["1", "2"])
def test_approval_is_tied_to_the_cart(env, pos, customer, approved_quantity):  # noqa: F811
    line = {
        "product": env["service"].id,
        "description": "Diseño",
        "quantity": "1",
        "uom": env["uom"].id,
        "unit_price": "1000",
        "unit_price_gross": "1190",
    }
    approved = [{**line, "quantity": approved_quantity}]
    task = _approval(
        customer, cart_snapshot_hash=_compute_cart_snapshot_hash(customer.id, approved)
    )

    def sell():
        return BillingService._pos_checkout_internal(
            order_data={"customer": customer.id, "lines": [line]},
            dte_type="BOLETA",
            payment_method="CREDIT",
            delivery_type="PICKUP",
            pos_session_id=pos["session"].id,
            user=pos["user"],
            credit_approval_task_id=task.id,
        )

    if approved_quantity == "1":
        assert sell().sale_order.credit_approval_task == task
    else:
        with pytest.raises(ValidationError, match="El carrito ha cambiado"):
            sell()
