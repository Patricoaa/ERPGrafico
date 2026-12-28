"""Descuentos del borrador del POS (ADR-0260)."""

import pytest
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient

from treasury.tests.helpers import make_pos_session

URL = "/api/sales/pos-drafts/"
ITEM = {
    "product_id": 1,
    "quantity": 2,
    "unit_price_net": 840,
    "unit_price_gross": 1000,
    "discount_percentage": 10,
    "discount_amount": 200,
}


@pytest.fixture
def cashier(db):
    return get_user_model().objects.create_superuser(username="cashier", password="x")


@pytest.fixture
def api(cashier):
    client = APIClient()
    client.force_authenticate(user=cashier)
    return client


@pytest.fixture
def body(cashier):
    return {
        "pos_session_id": make_pos_session(cashier, "SINGLE").id,
        "items": [ITEM],
        "session_key": "tab1",
    }


def test_draft_keeps_its_discounts(api, body):
    created = api.post(URL, {**body, "total_discount_amount": 500}, format="json")
    assert created.status_code == 201, created.content

    url = f"{URL}{created.json()['id']}/"
    draft = api.get(url, {"pos_session_id": body["pos_session_id"]}).json()
    assert draft["total_discount_amount"] == "500.00"
    assert draft["items"][0]["discount_amount"] == 200

    updated = api.put(url, {**body, "total_discount_amount": 0}, format="json")
    assert updated.status_code == 200, updated.content
    assert updated.json()["total_discount_amount"] == "0.00"


def test_missing_discount_is_zero(api, body):
    created = api.post(URL, body, format="json")
    assert created.status_code == 201, created.content
    assert float(created.json()["total_discount_amount"]) == 0


@pytest.mark.parametrize("value", [-1, "abc", "NaN"])
def test_invalid_discount_is_rejected(api, body, value):
    response = api.post(URL, {**body, "total_discount_amount": value}, format="json")
    assert response.status_code == 400
