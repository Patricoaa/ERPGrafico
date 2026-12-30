"""Contrato de fechas (ADR-0272): los instantes viajan con desfase y los días son los de Chile."""

from datetime import UTC, date, datetime

import pytest
import time_machine
from rest_framework import serializers

from tax.models import F29Payment

NIGHT = datetime(2027, 1, 1, 2, 30, tzinfo=UTC)  # 31/12/2026 23:30 en Chile


def test_datetime_field_keeps_the_instant_and_an_explicit_offset():
    text = serializers.DateTimeField().to_representation(NIGHT)
    parsed = datetime.fromisoformat(text)
    assert parsed.utcoffset() is not None
    assert parsed == NIGHT


@pytest.mark.parametrize("model", [F29Payment])
def test_date_defaults_are_the_local_day(model):
    with time_machine.travel(NIGHT, tick=False):
        default = model._meta.get_field("payment_date").get_default()
    assert type(default) is date
    assert default == date(2026, 12, 31)
