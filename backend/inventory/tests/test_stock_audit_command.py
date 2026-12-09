"""audit_document_integrity informa el stock y avisa de cartolas (#488)."""

from io import StringIO

import pytest
from django.core.management import call_command
from django.core.management.base import CommandError

from inventory.models import Stock
from inventory.tests.test_stock_integrity import env, move  # noqa: F401

pytestmark = pytest.mark.django_db


def test_command_fails_strict_when_stock_differs_from_moves(env):  # noqa: F811
    move(env, "10", "vendor", "internal")
    Stock.objects.update(quantity=9)
    out = StringIO()
    with pytest.raises(CommandError):
        call_command("audit_document_integrity", "--strict", stdout=out)
    text = out.getvalue()
    assert "STOCK-S1" in text and f"producto {env['product'].id}" in text


def test_command_reports_consistent_stock_as_ok(env):  # noqa: F811
    move(env, "10", "vendor", "internal")
    out = StringIO()
    call_command("audit_document_integrity", stdout=out)
    lines = out.getvalue().splitlines()
    assert all("OK" in line for line in lines if "STOCK-" in line)
    assert any("T2 cartolas" in line for line in lines)
