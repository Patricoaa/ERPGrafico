"""Contrato ADR-0112: master data con paginación opt-in.

- Sin `page`/`page_size`: lista plana `T[]` (compatibilidad).
- Con `page_size` o `page`: envoltorio `{count, next, previous, results}`.
"""

import warnings

import pytest
from django.core.paginator import UnorderedObjectListWarning

from accounting.models import Account, AccountType
from inventory.models import InventoryCount

MASTER_DATA_URLS = [
    "/api/accounting/accounts/",
    "/api/hr/employees/",
    "/api/treasury/accounts/",
]


@pytest.mark.django_db
@pytest.mark.parametrize("url", MASTER_DATA_URLS)
def test_flat_list_by_default(api_client, url):
    response = api_client.get(url)
    assert response.status_code == 200
    assert isinstance(response.json(), list)


@pytest.mark.django_db
@pytest.mark.parametrize("url", MASTER_DATA_URLS)
def test_paginated_envelope_when_requested(api_client, url):
    response = api_client.get(url, {"page_size": 1})
    assert response.status_code == 200
    body = response.json()
    assert set(body) >= {"count", "next", "previous", "results"}
    assert isinstance(body["results"], list)


@pytest.mark.django_db
def test_accounts_paginated_slice_matches_full_list(api_client):
    for i in range(5):
        Account.objects.create(
            code=f"9{i:03d}", name=f"Cuenta test {i}", account_type=AccountType.ASSET
        )
    url = "/api/accounting/accounts/"

    full = api_client.get(url).json()
    page = api_client.get(url, {"page_size": 2, "page": 2}).json()

    assert page["count"] == len(full)
    assert len(page["results"]) == 2
    assert [a["id"] for a in page["results"]] == [a["id"] for a in full[2:4]]


def _paginated(api_client, url, **params):
    """Primera página, fallando si el queryset llega sin orden al paginador."""
    with warnings.catch_warnings():
        warnings.simplefilter("error", UnorderedObjectListWarning)
        response = api_client.get(url, {"page_size": 50, **params})
    assert response.status_code == 200
    return response.json()["results"]


@pytest.mark.django_db
def test_accounts_are_ordered_by_code(api_client):
    for code in ("9002", "9000", "9001"):
        Account.objects.create(code=code, name=code, account_type=AccountType.ASSET)

    codes = [a["code"] for a in _paginated(api_client, "/api/accounting/accounts/")]

    assert [c for c in codes if c.startswith("900")] == ["9000", "9001", "9002"]


@pytest.mark.django_db
@pytest.mark.parametrize("params", [{}, {"is_active": "all"}, {"is_active": "false"}])
def test_users_are_ordered_by_username(api_client, django_user_model, params):
    for username in ("zeta", "alfa", "media"):
        django_user_model.objects.create_user(
            username=username, password="x", is_active=params.get("is_active") != "false"
        )

    usernames = [u["username"] for u in _paginated(api_client, "/api/core/users/", **params)]

    assert usernames == sorted(usernames)
    assert {"alfa", "media", "zeta"} <= set(usernames)


@pytest.mark.django_db
def test_inventory_counts_are_ordered_newest_first(api_client, warehouse):
    created = [InventoryCount.objects.create(warehouse=warehouse).id for _ in range(3)]

    ids = [c["id"] for c in _paginated(api_client, "/api/inventory/counts/")]

    assert ids == created[::-1]
