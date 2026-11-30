"""
ADR-0080: toda URL canónica que genera DocumentTypeRegistry debe tener ruta en el
frontend (evita repetir los 29 `detailUrlPattern` sin ruta de la auditoría documental).
Se omite si el árbol del frontend no está disponible (contenedor solo-backend).
"""

from pathlib import Path
from types import SimpleNamespace

import pytest

from core.documents.types import RESOLVER_URL, DocumentTypeRegistry

APP_DIR = Path(__file__).resolve().parents[3] / "frontend" / "app"


def _routes() -> set[str]:
    routes = set()
    for page in APP_DIR.rglob("page.tsx"):
        parts = [p for p in page.parent.relative_to(APP_DIR).parts if not (p.startswith("(") and p.endswith(")"))]
        routes.add("/" + "/".join(parts))
    return routes


def _has_route(path: str, routes: set[str]) -> bool:
    segs = [s for s in path.split("?")[0].split("/") if s]
    for route in routes:
        rsegs = [s for s in route.split("/") if s]
        if len(rsegs) == len(segs) and all(r == s or r.startswith("[") for r, s in zip(rsegs, segs)):
            return True
    return False


@pytest.mark.skipif(not APP_DIR.exists(), reason="frontend/app no disponible")
def test_registered_canonical_urls_have_frontend_routes():
    routes = _routes()
    patterns = {"resolver": RESOLVER_URL.format(label="x.y", id=1)}
    patterns.update({
        label: doc_type.canonical_url.format(label=label, id=1)
        for label, doc_type in DocumentTypeRegistry._types.items()
        if isinstance(doc_type.canonical_url, str)
    })
    missing = {label: url for label, url in patterns.items() if not _has_route(url, routes)}
    assert not missing, f"URLs canónicas sin ruta en el frontend: {missing}"


DRAWERS_FILE = APP_DIR.parent / "lib" / "entity-drawers.tsx"


@pytest.mark.skipif(not DRAWERS_FILE.exists(), reason="frontend no disponible")
def test_every_registered_type_has_canonical_url_or_drawer():
    """GAP-08: sin URL declarada, /d/{label}/{id} abre la ficha registrada; si no hay ficha, falla."""
    import re

    from core.registry import UniversalRegistry

    drawers = set(re.findall(r'^\s+"([a-z_]+\.[a-z_]+)":', DRAWERS_FILE.read_text(), re.MULTILINE))
    missing = [
        label for label in UniversalRegistry.all_labels()
        if not isinstance(DocumentTypeRegistry.get(label).canonical_url, str)
        and not callable(DocumentTypeRegistry.get(label).canonical_url)
        and label not in drawers
    ]
    assert not missing, f"Tipos sin URL canónica ni ficha (el resolvedor no podría abrirlos): {missing}"


def test_document_url_for_uses_canonical_url():
    assert DocumentTypeRegistry.url_for("sales.saledelivery", 800) == "/d/sales.saledelivery/800"
    assert DocumentTypeRegistry.url_for("sales.saleorder", 5) == "/sales/dtes/orders?open=sales.saleorder:5"
    # La factura depende del lado del documento: sin el objeto, el resolvedor (transición, ADR-0168).
    assert DocumentTypeRegistry.url_for("billing.invoice", 7) == "/d/billing.invoice/7"
    # Deep links canónicos: T-79 ya no valida estos patrones (ADR-0022 / ADR-0152).
    assert DocumentTypeRegistry.url_for("accounting.budget", 604) == "/finances/budgets/list?open=accounting.budget:604"
    assert DocumentTypeRegistry.url_for("hr.payroll", 911) == "/hr/payrolls?open=hr.payroll:911"


def test_payrollpayment_canonical_url_points_at_its_payroll():
    payment = SimpleNamespace(payroll_id=911)
    assert DocumentTypeRegistry.canonical_url("hr.payrollpayment", payment) == "/hr/payrolls?open=hr.payroll:911"
