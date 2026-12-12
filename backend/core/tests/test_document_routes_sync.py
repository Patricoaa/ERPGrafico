"""
ADR-0168: el backend no emite URLs de documento. Un `DocumentRef` lleva `open: {label, id}` y el
frontend arma `?open=label:id` sobre la página de fondo del tipo. Estos tests cruzan los registros del
backend con el frontend: todo tipo que el backend puede referenciar o abrir tiene ficha
(`lib/entity-drawers.tsx`) o, al menos, una página de fondo (`listUrl` en `lib/entity-registry.ts`).
Se omiten si el árbol del frontend no está disponible (contenedor solo-backend).
"""

import re
from pathlib import Path
from types import SimpleNamespace

import pytest

from core.documents.types import DocumentTypeRegistry
from core.registry import UniversalRegistry

FRONTEND = Path(__file__).resolve().parents[3] / "frontend"
DRAWERS_FILE = FRONTEND / "lib" / "entity-drawers.tsx"
REGISTRY_FILE = FRONTEND / "lib" / "entity-registry.ts"
APP_DIR = FRONTEND / "app"


def _drawers() -> set[str]:
    return set(re.findall(r'^\s+"([a-z_]+\.[a-z_]+)":', DRAWERS_FILE.read_text(), re.MULTILINE))


def _list_urls() -> dict[str, str]:
    text = REGISTRY_FILE.read_text()
    found = {}
    for block in re.finditer(
        r"^  '([a-z_]+\.[a-z_]+)': \{(.*?)^  \},", text, re.MULTILINE | re.DOTALL
    ):
        url = re.search(r"listUrl: '([^']*)'", block.group(2))
        if url:
            found[block.group(1)] = url.group(1)
    return found


class _AnyFk:
    """Objeto cuyas FKs (`*_id`) valen 1: basta para ver a qué label apunta un `open_as`."""

    def __getattr__(self, name):
        return 1 if name.endswith("_id") or name in ("pk", "id") else _AnyFk()


def _open_as_targets() -> set[str]:
    targets = set()
    for doc_type in DocumentTypeRegistry._types.values():
        target = doc_type.open_as(_AnyFk()) if doc_type.open_as else None
        if target:
            targets.add(target[0])
    return targets


frontend_available = pytest.mark.skipif(
    not (DRAWERS_FILE.exists() and REGISTRY_FILE.exists()), reason="frontend no disponible"
)


@frontend_available
def test_every_referenced_type_can_be_opened_in_the_frontend():
    drawers, list_urls = _drawers(), _list_urls()
    # Un tipo con `open_as` no se abre a sí mismo: se exige su destino.
    own = {label for label, t in DocumentTypeRegistry._types.items() if t.open_as}
    labels = (
        set(UniversalRegistry.all_labels()) | set(DocumentTypeRegistry._types) | _open_as_targets()
    ) - own
    missing = sorted(label for label in labels if label not in drawers and not list_urls.get(label))
    assert not missing, (
        f"Tipos sin ficha ni página de fondo en el frontend (no se pueden abrir): {missing}"
    )


@frontend_available
def test_list_urls_have_frontend_routes():
    routes = set()
    for page in APP_DIR.rglob("page.tsx"):
        parts = [
            p
            for p in page.parent.relative_to(APP_DIR).parts
            if not (p.startswith("(") and p.endswith(")"))
        ]
        routes.add("/" + "/".join(parts))

    def has_route(path: str) -> bool:
        segs = [s for s in path.split("?")[0].split("/") if s]
        return any(
            len(r := [s for s in route.split("/") if s]) == len(segs)
            and all(a == b or a.startswith("[") for a, b in zip(r, segs, strict=True))
            for route in routes
        )

    missing = {label: url for label, url in _list_urls().items() if not has_route(url)}
    assert not missing, f"listUrl sin ruta en el frontend: {missing}"


def test_open_ref_is_the_record_itself_by_default():
    order = SimpleNamespace(pk=5)
    assert DocumentTypeRegistry.open_ref("sales.saleorder", order) == {
        "label": "sales.saleorder",
        "id": 5,
    }


@pytest.mark.parametrize(
    ("label", "obj", "expected"),
    [
        (
            "hr.payrollpayment",
            SimpleNamespace(pk=3, payroll_id=911),
            {"label": "hr.payroll", "id": 911},
        ),
        (
            "contacts.partnertransaction",
            SimpleNamespace(pk=4, partner_id=12),
            {"label": "contacts.partner", "id": 12},
        ),
        (
            "treasury.loaninstallment",
            SimpleNamespace(pk=6, loan_id=8),
            {"label": "treasury.bankloan", "id": 8},
        ),
        (
            "treasury.cardpurchaseinstallment",
            SimpleNamespace(pk=7, card_purchase_group_id=9),
            {"label": "treasury.cardpurchasegroup", "id": 9},
        ),
    ],
)
def test_open_as_opens_the_owning_record(label, obj, expected):
    assert DocumentTypeRegistry.open_ref(label, obj) == expected
