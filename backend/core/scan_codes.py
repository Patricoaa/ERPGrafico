"""Códigos de escaneo de documentos internos (QR leídos por lector USB en modo teclado).

Formato: ``ERP`` + prefijo de entidad (``EntityPrefix``) + pk, solo ``[A-Z0-9]``: los lectores emulan
teclado US y en distribución ES/LatAm los símbolos llegan cambiados. Espejo frontend: ``lib/document-scan.ts``.
"""

import re

SCAN_PREFIX = "ERP"

_ENTITY_PREFIX_RE = re.compile(r"^[A-Z]+$")


def document_scan_code(entity_prefix: str, pk: int) -> str:
    if not _ENTITY_PREFIX_RE.match(entity_prefix or ""):
        raise ValueError(f"Prefijo de entidad inválido para código de escaneo: {entity_prefix!r}")
    if pk <= 0:
        raise ValueError(f"pk inválido para código de escaneo: {pk!r}")
    return f"{SCAN_PREFIX}{entity_prefix}{pk}"


# Simbología impresa (ADR-0167): Code 128 por defecto (lectores 1D); `qr` para lectores 2D.
# Se fija con DOCUMENT_CODE_SYMBOLOGY (backend) y NEXT_PUBLIC_DOCUMENT_CODE_SYMBOLOGY (frontend).
SYMBOLOGY_CODE128 = "code128"
SYMBOLOGY_QR = "qr"


def _symbology() -> str:
    from django.conf import settings

    value = str(getattr(settings, "DOCUMENT_CODE_SYMBOLOGY", SYMBOLOGY_CODE128)).strip().lower()
    return SYMBOLOGY_QR if value == SYMBOLOGY_QR else SYMBOLOGY_CODE128


def document_code_data_uri(code: str) -> str:
    """Imagen del código como data URI para plantillas PDF: SVG Code 128 o PNG QR, en negro sobre blanco.

    Sin texto legible bajo las barras: lleva el pk (`ERPOV20` para OV-17) y confundiría con el número del documento,
    que el impreso ya muestra.
    """
    import base64

    if _symbology() == SYMBOLOGY_QR:
        from io import BytesIO

        import qrcode

        qr = qrcode.QRCode(version=1, box_size=6, border=2)
        qr.add_data(code)
        qr.make(fit=True)
        buf = BytesIO()
        qr.make_image(fill_color="black", back_color="white").save(buf, format="PNG")
        return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

    from reportlab.graphics import renderSVG
    from reportlab.graphics.barcode import createBarcodeDrawing

    drawing = createBarcodeDrawing("Code128", value=code, barHeight=40, barWidth=1.2, humanReadable=False)
    svg = renderSVG.drawToString(drawing)
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()
