"""``/api/core/server-time/`` entrega el día de Chile: con él se fechan ventas y documentos."""

from datetime import datetime
from zoneinfo import ZoneInfo

import pytest
import time_machine
from rest_framework.test import APIClient

from core.models import User

SANTIAGO = ZoneInfo("America/Santiago")


@pytest.mark.django_db
@pytest.mark.parametrize(
    ("local", "expected"),
    [
        (datetime(2026, 12, 31, 23, 30, tzinfo=SANTIAGO), ("2026-12-31", 2026, 12, 31)),
        (datetime(2027, 1, 1, 0, 5, tzinfo=SANTIAGO), ("2027-01-01", 2027, 1, 1)),
    ],
)
def test_server_time_uses_the_local_day(local, expected):
    client = APIClient()
    client.force_authenticate(User.objects.create_user(username="reloj", password="x"))

    with time_machine.travel(local, tick=False):
        data = client.get("/api/core/server-time/").json()

    assert (data["date"], data["year"], data["month"], data["day"]) == expected
    assert datetime.fromisoformat(data["datetime"]) == local
    assert data["datetime"].endswith("+00:00")  # los datetime viajan en UTC (G47)
