"""`seed_benchmark_data` debe poder medir volumen con el comando oficial (P2-23)."""

import pytest
from django.core.management import call_command

from contacts.models import Contact
from sales.models import SaleOrder


@pytest.mark.django_db
def test_seed_benchmark_data_creates_contacts_and_orders():
    call_command("seed_benchmark_data", contacts=30, orders=12, verbosity=0)

    assert Contact.objects.filter(tax_id__startswith="BENCH-").count() == 30
    assert SaleOrder.objects.filter(number__contains="BENCH").count() == 12
