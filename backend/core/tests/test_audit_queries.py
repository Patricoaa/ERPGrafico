"""La bitácora y los historiales no hacen consultas por fila (I14, #581)."""

import re
from collections import Counter

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from core.models import ActionLog
from core.tests.rbac_factories import make_user
from inventory.models import Warehouse


@pytest.fixture
def api(db):
    user = make_user("lector")
    user.is_superuser = True
    user.save(update_fields=["is_superuser"])
    client = APIClient()
    client.force_authenticate(user)
    return client


def _queries(api, url) -> Counter:
    with CaptureQueriesContext(connection) as captured:
        assert api.get(url).status_code == 200
    return Counter(" ".join(re.findall(r'(?:FROM|JOIN) "(\w+)"', q["sql"])[:3]) for q in captured)


def _assert_flat(api, url, add_row):
    add_row(1)
    api.get(url)  # consultas que solo ocurren la primera vez
    one = _queries(api, url)
    add_row(2)
    add_row(3)
    extra = _queries(api, url) - one
    assert not extra, f"Consultas que crecen con las filas: {dict(extra)}"


def _log(number):
    ActionLog.objects.create(user=make_user(f"actor{number}"), action_type=ActionLog.Type.OTHER, description="x")


def _history_row(warehouse):
    def add(number):
        warehouse._history_user = make_user(f"editor{number}")
        warehouse.name = f"Bodega {number}"
        warehouse.save()

    return add


@pytest.mark.ci_gate
def test_action_log_list_queries_do_not_grow_with_rows(api):
    _assert_flat(api, "/api/core/action-logs/", _log)


@pytest.mark.ci_gate
def test_global_audit_action_logs_queries_do_not_grow_with_rows(api):
    _assert_flat(api, "/api/core/audit/global/", _log)


@pytest.mark.ci_gate
def test_global_audit_history_queries_do_not_grow_with_rows(api):
    warehouse = Warehouse.objects.create(name="Bodega", code="B-1")
    _assert_flat(api, "/api/core/audit/global/", _history_row(warehouse))


@pytest.mark.ci_gate
def test_entity_history_queries_do_not_grow_with_rows(api):
    warehouse = Warehouse.objects.create(name="Bodega", code="B-1")
    _assert_flat(api, f"/api/inventory/warehouses/{warehouse.id}/history/", _history_row(warehouse))
