from datetime import timedelta

import pytest
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APIClient

from production.models import WorkOrder


@pytest.fixture
def admin_client():
    user, _ = get_user_model().objects.get_or_create(
        username="today-admin", defaults={"is_superuser": True}
    )
    client = APIClient()
    client.force_authenticate(user=user)
    return client


def _wo(factory, days, status=WorkOrder.Status.IN_PROGRESS, stage=WorkOrder.Stage.PRESS):
    return factory(
        status=status,
        current_stage=stage,
        estimated_completion_date=timezone.localdate() + timedelta(days=days),
    )


@pytest.mark.django_db
def test_today_counts_only_open_orders(admin_client, work_order_factory):
    _wo(work_order_factory, -2)
    _wo(work_order_factory, 0, stage=WorkOrder.Stage.PREPRESS)
    _wo(work_order_factory, 3)
    # A finished or draft order is never late or due today.
    _wo(work_order_factory, -5, status=WorkOrder.Status.FINISHED, stage=WorkOrder.Stage.FINISHED)
    _wo(work_order_factory, 0, status=WorkOrder.Status.DRAFT)

    data = admin_client.get("/api/production/orders/today/").json()

    assert data["overdue"] == 1
    assert data["due_today"] == 1
    assert data["by_stage"] == {"PRESS": 2, "PREPRESS": 1}
    assert data["mine"] == 0


@pytest.mark.django_db
def test_list_filters_overdue_and_due_today(admin_client, work_order_factory):
    late = _wo(work_order_factory, -1)
    today = _wo(work_order_factory, 0)
    _wo(work_order_factory, 2)
    _wo(work_order_factory, -3, status=WorkOrder.Status.FINISHED, stage=WorkOrder.Stage.FINISHED)

    def ids(query):
        body = admin_client.get(f"/api/production/orders/?{query}").json()
        return {row["id"] for row in body["results"]}

    assert ids("overdue=true") == {late.id}
    assert ids("due_today=true") == {today.id}
