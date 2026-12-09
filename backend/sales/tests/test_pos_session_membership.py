"""#578: solo quien abrió o se unió a una caja, y puede operarla, cobra en ella."""

import pytest
from django.core.exceptions import ValidationError
from rest_framework.exceptions import PermissionDenied

from billing.services import BillingService
from sales.services import SalesService
from treasury.pos_service import POSService
from treasury.tests.helpers import grant_cash_permission, make_pos_session


@pytest.fixture
def users(django_user_model):
    make = lambda name: django_user_model.objects.create_user(username=name, password="x")  # noqa: E731
    return {"opener": make("opener"), "joined": make("joined"), "stranger": make("stranger"), "root": django_user_model.objects.create_superuser(username="root", password="x")}


@pytest.fixture
def session(users):
    session = make_pos_session(users["opener"])
    session.set_device_mode(users["joined"], "SINGLE")
    return session


def test_opener_and_joined_with_permission_can_operate(users, session):
    grant_cash_permission(users["joined"])
    assert POSService.user_can_operate(session, users["opener"])
    assert POSService.user_can_operate(session, users["joined"])


def test_member_without_permission_cannot_operate(users, session):
    assert not POSService.user_can_operate(session, users["joined"])


def test_stranger_with_permission_cannot_operate(users, session):
    grant_cash_permission(users["stranger"])
    assert not POSService.user_can_operate(session, users["stranger"])
    with pytest.raises(PermissionDenied):
        POSService.assert_can_operate(session, users["stranger"])


def test_superuser_can_operate(users, session):
    assert POSService.user_can_operate(session, users["root"])


def test_sale_resolution_rejects_foreign_session(users, session):
    grant_cash_permission(users["stranger"])
    with pytest.raises(PermissionDenied):
        SalesService._resolve_pos_session(users["stranger"], session.id)
    assert SalesService._resolve_pos_session(users["opener"], session.id) == session


def test_sale_resolution_still_rejects_closed_session(users, session):
    session.status = "CLOSED"
    session.save()
    with pytest.raises(ValidationError):
        SalesService._resolve_pos_session(users["opener"], session.id)


def test_invoice_checkout_rejects_foreign_session(users, session):
    grant_cash_permission(users["stranger"])
    with pytest.raises(PermissionDenied):
        BillingService.pos_checkout(
            order_data={}, dte_type="BOLETA", payment_method="CASH",
            pos_session_id=session.id, user=users["stranger"],
        )
