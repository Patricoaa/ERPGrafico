import pytest
from django.core.exceptions import ValidationError

from production.services import WorkOrderService


@pytest.mark.parametrize("start", ["", "   ", None])
def test_numbering_requires_initial_number(start):
    with pytest.raises(ValidationError):
        WorkOrderService.require_folio_start({"folio_enabled": True, "folio_start": start})


def test_initial_number_not_required_without_numbering_or_prepress():
    WorkOrderService.require_folio_start({"folio_enabled": False, "folio_start": ""})
    WorkOrderService.require_folio_start({"folio_enabled": True, "phases": {"prepress": False}})
    WorkOrderService.require_folio_start({"folio_enabled": True, "folio_start": "0001"})
