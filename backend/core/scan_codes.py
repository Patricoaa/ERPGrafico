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
