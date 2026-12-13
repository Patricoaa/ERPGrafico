"""ADR-0215: las reglas «¿servicio?», «¿lleva stock?» viven solo en `inventory.product_traits`."""

import re
from pathlib import Path

import pytest

from inventory.models import Product, ProductCategory
from inventory.product_traits import (
    is_deliverable,
    is_service,
    is_stocked_goods,
    q_deliverable,
    q_service,
    q_tracks_stock,
    tracks_stock,
)

BACKEND = Path(__file__).resolve().parents[2]

# Comparar `product_type` contra una lista de tipos es definir una regla de negocio por tipo.
TYPE_TUPLE = re.compile(r"product_type(__in\s*=|\s+(not\s+)?in\s*[(\[])")

# Únicos lugares que pueden hacerlo, cada uno con su motivo.
ALLOWED = {
    "inventory/product_traits.py": "la fuente de las reglas",
    "inventory/models.py": "save() fija track_inventory según el tipo",
    "inventory/filters.py": "parámetro ?product_type__in= de la API",
    "core/management/commands/setup_demo_data.py": "datos de demostración",
}


def _offenders() -> list[str]:
    found = []
    for path in BACKEND.rglob("*.py"):
        rel = path.relative_to(BACKEND).as_posix()
        parts = rel.split("/")
        if "migrations" in parts or "tests" in parts or parts[0] in ("venv", ".venv"):
            continue
        if rel in ALLOWED or rel.startswith("inventory/strategies/"):
            continue
        for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if TYPE_TUPLE.search(line):
                found.append(f"{rel}:{number}: {line.strip()}")
    return found


def test_no_product_type_tuples_outside_traits():
    offenders = _offenders()
    assert not offenders, (
        "Use inventory.product_traits (is_service, tracks_stock, q_service…) en vez de "
        "comparar product_type contra una lista:\n" + "\n".join(offenders)
    )


KINDS = {
    # clase: (tipo, track_inventory, is_service, tracks_stock, is_stocked_goods)
    "stocked": (Product.Type.STORABLE, True, False, True, True),
    "goods_untracked": (Product.Type.STORABLE, False, False, False, False),
    "consumable": (Product.Type.CONSUMABLE, False, False, False, False),
    "mfg_stocked": (Product.Type.MANUFACTURABLE, True, False, True, False),
    "mfg_on_demand": (Product.Type.MANUFACTURABLE, False, False, False, False),
    "service": (Product.Type.SERVICE, False, True, False, False),
    "subscription": (Product.Type.SUBSCRIPTION, False, True, False, False),
}


@pytest.fixture
def products(db):
    category = ProductCategory.objects.create(name="Rasgos", prefix="RAS")
    made = {}
    for kind, (product_type, tracked, *_rest) in KINDS.items():
        product = Product.objects.create(
            name=kind,
            category=category,
            product_type=product_type,
            recurrence_period=Product.RecurrencePeriod.MONTHLY
            if product_type == Product.Type.SUBSCRIPTION
            else None,
        )
        Product.objects.filter(pk=product.pk).update(track_inventory=tracked)
        product.refresh_from_db()
        made[kind] = product
    return made


@pytest.mark.parametrize("kind", KINDS)
def test_traits_by_kind(products, kind):
    _type, _tracked, service, stock, stocked_goods = KINDS[kind]
    product = products[kind]
    assert is_service(product) is service
    assert is_deliverable(product) is (not service)
    assert tracks_stock(product) is stock
    assert is_stocked_goods(product) is stocked_goods


def test_q_filters_match_object_rules(products):
    ids = {p.pk: kind for kind, p in products.items()}

    def kinds(q):
        return {
            ids[pk] for pk in Product.objects.filter(q, pk__in=ids).values_list("pk", flat=True)
        }

    assert kinds(q_service()) == {k for k, p in products.items() if is_service(p)}
    assert kinds(q_deliverable()) == {k for k, p in products.items() if is_deliverable(p)}
    assert kinds(q_tracks_stock()) == {k for k, p in products.items() if tracks_stock(p)}
