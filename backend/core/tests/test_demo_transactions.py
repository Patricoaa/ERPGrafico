"""`setup_demo_data --with-transactions`: la carga base deja operaciones coherentes en cada módulo."""

import pytest
from django.core.management import call_command

from billing.models import Invoice
from production.models import WorkOrder
from purchasing.models import PurchaseOrder
from sales.models import SaleOrder
from treasury.models import POSSession


@pytest.fixture
def seeded(settings, capsys):
    settings.DEBUG = True
    call_command("setup_demo_data", "--with-transactions", "--no-demo-flows", verbosity=0)
    return capsys.readouterr().out


@pytest.mark.django_db(transaction=True)
def test_without_the_flag_no_operations_are_created(settings):
    settings.DEBUG = True
    call_command("setup_demo_data", "--no-demo-flows", verbosity=0)
    assert not SaleOrder.objects.exists()
    assert not PurchaseOrder.objects.exists()


@pytest.mark.django_db(transaction=True)
def test_flag_populates_every_document_family(seeded):
    assert "  ! " not in seeded.split("Demo Transactions")[1].split("Syncing Permissions")[0]
    statuses = set(SaleOrder.objects.values_list("status", flat=True))
    assert {"DRAFT", "CONFIRMED", "CANCELLED"} <= statuses
    assert SaleOrder.objects.filter(delivery_status="DELIVERED").exists()
    assert {"PAID", "PARTIAL", "UNPAID"} <= {i.payment_status for i in Invoice.objects.filter(status="POSTED")}
    assert Invoice.objects.filter(dte_type="BOLETA").exists()
    assert Invoice.objects.filter(dte_type="NOTA_CREDITO").exists()
    assert WorkOrder.objects.exists()
    assert PurchaseOrder.objects.filter(receiving_status="RECEIVED").exists()
    assert POSSession.objects.filter(status="CLOSED").exists()
