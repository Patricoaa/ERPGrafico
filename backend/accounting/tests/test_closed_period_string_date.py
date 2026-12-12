"""La fecha como texto no puede saltarse el bloqueo de un período cerrado (#707)."""

import pytest
from django.core.exceptions import ValidationError

from tax.models import AccountingPeriod
from treasury.models import TreasuryMovement


@pytest.mark.django_db
def test_treasury_movement_with_string_date_respects_a_closed_period():
    AccountingPeriod.objects.create(year=2025, month=3, status=AccountingPeriod.Status.CLOSED)

    with pytest.raises(ValidationError, match="periodo contable cerrado"):
        TreasuryMovement.objects.create(
            date="2025-03-10", amount=1000, movement_type="INBOUND", payment_method="CASH"
        )

    assert not TreasuryMovement.objects.exists()
