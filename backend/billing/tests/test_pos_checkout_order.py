"""Pedido del checkout POS: se crea o se reutiliza con el IVA del documento elegido (#994)."""

import json
from datetime import date
from decimal import Decimal

import pytest
from django.core.exceptions import ValidationError

from billing.services import BillingService
from billing.tests.test_pos_checkout_documents import _order, pos  # noqa: F401
from sales.models import DraftCart, SaleOrder
from sales.services import SalesService
from tax.services import AccountingPeriodService, TaxPeriodService

D = Decimal
pytestmark = pytest.mark.django_db


@pytest.fixture
def order_data(env):
    line = {
        "product": env["service"].id,
        "description": "Diseño",
        "quantity": "4",
        "uom": env["uom"].id,
        "unit_price": "2101",
        "unit_price_gross": "2500",
    }
    # El IVA que manda la pantalla no cuenta: decide el tipo de documento.
    return {"customer": env["customer"].id, "lines": [{**line, "tax_rate": "7"}]}


@pytest.fixture
def checkout(pos):  # noqa: F811
    def _checkout(order_data, dte_type="BOLETA", **kwargs):
        params = {
            "payment_method": "CASH",
            "payment_method_id": pos["cash"].id,
            "delivery_type": "PICKUP",
            "pos_session_id": pos["session"].id,
            "user": pos["user"],
            **kwargs,
        }
        invoice = BillingService._pos_checkout_internal(
            order_data=order_data, dte_type=dte_type, **params
        )
        return SaleOrder.objects.get(pk=invoice.sale_order_id)

    return _checkout


def _amounts(order):
    return order.lines.get().tax_rate, order.total_net, order.total_tax, order.total


TAXED = (D("19"), D("8403"), D("1597"), D("10000"))


# ── Pedido nuevo ────────────────────────────────────────────────────


def test_new_order_is_taxed_by_its_document(checkout, order_data):
    assert _amounts(checkout(order_data)) == TAXED


@pytest.mark.parametrize("dte_type", ["BOLETA_EXENTA", "FACTURA_EXENTA"])
def test_new_exempt_order_has_no_tax(checkout, order_data, dte_type):
    rate, net, tax, total = _amounts(checkout(order_data, dte_type))

    assert (rate, tax) == (0, 0)
    assert net == total


def test_new_order_defaults(checkout, order_data, pos):  # noqa: F811
    order = checkout(order_data)

    assert (order.channel, order.pos_session) == ("POS", pos["session"])
    assert (order.payment_method, order.status) == ("CASH", SaleOrder.Status.CONFIRMED)


def test_new_order_keeps_its_own_data(checkout, order_data):
    order = checkout({**order_data, "channel": "SALE", "payment_method": "TRANSFER"})

    assert (order.channel, order.payment_method) == ("SALE", "TRANSFER")


def test_terminal_is_saved_as_card(checkout, order_data):
    order = checkout({**order_data, "payment_method": "CARD_TERMINAL"})

    assert order.payment_method == "CARD"


def test_without_session_the_order_has_none(checkout, order_data):
    assert checkout(order_data, pos_session_id=None).pos_session is None


@pytest.mark.parametrize("wrap", [json.dumps, lambda data: [data], lambda data: [json.dumps(data)]])
def test_order_data_formats(checkout, order_data, wrap):
    assert checkout(wrap(order_data)).total == D("10000")


def test_invalid_order_says_why(checkout, order_data):
    del order_data["lines"][0]["description"]
    order_data["customer"] = 999999

    with pytest.raises(ValidationError, match="999999"):
        checkout(order_data)
    assert not SaleOrder.objects.exists()


# ── Pedido existente ────────────────────────────────────────────────


def test_saved_order_takes_the_tax_of_its_document(env, checkout):
    order = _order(env)

    rate, _, tax, _ = _amounts(checkout({"id": order.id}, "BOLETA_EXENTA"))
    assert (rate, tax) == (0, 0)

    exempt = _order(env)
    exempt.lines.update(tax_rate=0)
    exempt.recalculate_totals()
    assert _amounts(checkout({"id": exempt.id})) == TAXED


def test_saved_order_applies_the_line_edits(env, checkout, monkeypatch):
    order = _order(env)
    line = order.lines.get()
    received = {}
    confirm = SalesService.confirm_sale

    def spy(order, line_files=None):
        received.update(line_files)
        confirm(order, line_files=line_files)

    monkeypatch.setattr(SalesService, "confirm_sale", staticmethod(spy))

    checkout(
        {"id": order.id, "line_edits": [{"line_id": line.id, "manufacturing_data": {"a": 1}}]},
        line_files={0: "archivo"},
    )

    line.refresh_from_db()
    assert line.manufacturing_data == {"a": 1}
    assert received == {0: "archivo"}


# ── Períodos cerrados y borrador ────────────────────────────────────


@pytest.mark.parametrize(
    ("service", "message"),
    [(TaxPeriodService, r"\(F29\)"), (AccountingPeriodService, "CONTABLE")],
)
def test_closed_period_blocks_the_sale(checkout, order_data, monkeypatch, service, message):
    day = date(2026, 11, 3)
    monkeypatch.setattr(service, "is_period_closed", staticmethod(lambda when: when == day))

    with pytest.raises(ValidationError, match=f"fecha {day}.*{message}"):
        checkout(order_data, document_date=day)
    assert not SaleOrder.objects.exists()


def test_pending_document_skips_the_period(checkout, order_data, monkeypatch):
    calls = []
    monkeypatch.setattr(
        TaxPeriodService, "is_period_closed", staticmethod(lambda when: calls.append(when))
    )

    order = checkout(
        order_data, payment_method="CREDIT", is_pending_registration=True, amount="10000"
    )

    assert order.invoices.get().status == "DRAFT"
    assert calls == []


@pytest.mark.parametrize("fails", [False, True])
def test_the_sale_consumes_its_draft(checkout, order_data, pos, fails):  # noqa: F811
    draft = DraftCart.objects.create(
        pos_session=pos["session"], created_by=pos["user"], items=[], has_pending_approval=True
    )

    if fails:
        with pytest.raises(ValidationError, match="al menos una cuenta"):
            checkout(
                order_data,
                draft_id=str(draft.id),
                payment_method="TRANSFER",
                payment_method_id=None,
            )
    else:
        checkout(order_data, draft_id=str(draft.id))

    assert DraftCart.objects.filter(id=draft.id).exists() is fails


def test_unusable_draft_id_is_ignored(checkout, order_data):
    assert checkout(order_data, draft_id="undefined").total == D("10000")
