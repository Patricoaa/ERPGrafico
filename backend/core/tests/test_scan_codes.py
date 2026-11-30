import pytest

from core.scan_codes import SCAN_PREFIX, document_scan_code


def test_document_scan_code_builds_short_code():
    assert SCAN_PREFIX == "ERP"
    assert document_scan_code("OT", 1234) == "ERPOT1234"


@pytest.mark.parametrize("prefix,pk", [("ot", 1), ("O-T", 1), ("", 1), ("OT", 0), ("OT", -3)])
def test_document_scan_code_rejects_invalid_input(prefix, pk):
    with pytest.raises(ValueError):
        document_scan_code(prefix, pk)


def _decoded(data_uri: str) -> bytes:
    import base64

    return base64.b64decode(data_uri.split(",", 1)[1])


def test_document_code_image_defaults_to_code128_svg():
    from core.scan_codes import document_code_data_uri

    uri = document_code_data_uri("ERPOT1234")
    assert uri.startswith("data:image/svg+xml;base64,")
    assert b"<svg" in _decoded(uri)


def test_document_code_image_has_no_human_readable_text():
    """El código lleva el pk, no el número del documento: no se imprime bajo las barras."""
    from core.scan_codes import document_code_data_uri

    svg = _decoded(document_code_data_uri("ERPOT1234"))
    assert b"ERPOT1234" not in svg
    assert b"<text" not in svg


def test_document_code_image_qr_when_configured(settings):
    from core.scan_codes import document_code_data_uri

    settings.DOCUMENT_CODE_SYMBOLOGY = "qr"
    uri = document_code_data_uri("ERPOT1234")
    assert uri.startswith("data:image/png;base64,")
    assert _decoded(uri).startswith(b"\x89PNG")


def test_document_code_image_unknown_symbology_falls_back_to_code128(settings):
    from core.scan_codes import document_code_data_uri

    settings.DOCUMENT_CODE_SYMBOLOGY = "pdf417"
    assert document_code_data_uri("ERPOT1").startswith("data:image/svg+xml;base64,")
