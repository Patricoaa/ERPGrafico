import pytest

from core.scan_codes import SCAN_PREFIX, document_scan_code


def test_document_scan_code_builds_short_code():
    assert SCAN_PREFIX == "ERP"
    assert document_scan_code("OT", 1234) == "ERPOT1234"


@pytest.mark.parametrize("prefix,pk", [("ot", 1), ("O-T", 1), ("", 1), ("OT", 0), ("OT", -3)])
def test_document_scan_code_rejects_invalid_input(prefix, pk):
    with pytest.raises(ValueError):
        document_scan_code(prefix, pk)
