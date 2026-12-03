"""Contrato ADR-0112: master data con paginación opt-in.

- Sin `page`/`page_size`: lista plana `T[]` (compatibilidad).
- Con `page_size` o `page`: envoltorio `{count, next, previous, results}`.
"""

import pytest

from accounting.models import Account, AccountType
from django.contrib.auth import get_user_model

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
    # Ensure deterministic ordering by code (fixes DRF unordered warning)
    assert [a["code"] for a in page["results"]] == sorted(
        [a["code"] for a in full[2:4]], key=lambda c: int(c.replace("9", ""))
    )
    assert [a["id"] for a in page["results"]] == [a["id"] for a in full[2:4]]


@pytest.mark.django_db
def test_users_paginated_ordering(api_client):
    """Ensure /api/users/ returns results with deterministic ordering."""
    User = get_user_model()
    for i in range(5):
        User.objects.create_user(
            username=f"user{i:02d}",
            email=f"user{i}@example.com",
            password="testpass123",
        )
    url = "/api/users/"
    full = api_client.get(url).json()
    page = api_client.get(url, {"page_size": 2, "page": 2}).json()

    assert page["count"] == len(full)
    assert len(page["results"]) == 2
    # Deterministic ordering: username then id
    usernames_full = [u["username"] for u in full["results"]]
    usernames_page = [u["username"] for u in page["results"]]
    assert usernames_page == sorted(usernames_full)[:2]


@pytest.mark.django_db
def test_inventory_counts_paginated_ordering(api_client, warehouse):
    """Ensure /api/inventory/counts/ returns results with deterministic ordering."""
    from inventory.models import InventoryCount
    for i in range(5):
        InventoryCount.objects.create(
            warehouse=warehouse, status="DRAFT"
        )
    url = "/api/inventory/counts/"
    full = api_client.get(url).json()
    page = api_client.get(url, {"page_size": 2, "page": 2}).json()

    assert page["count"] == len(full)
    assert len(page["results"]) == 2
    # Deterministic ordering: -id (newest first)
    ids_full = [c["id"] for c in full["results"]]
    ids_page = [c["id"] for c in page["results"]]
    assert ids_page == sorted(ids_full, reverse=True)[:2]


@pytest.mark.django_db
def test_accounts_paginated_slice_matches_full_list(api_client):