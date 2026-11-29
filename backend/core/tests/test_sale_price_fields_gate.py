"""Guardia ADR-0163: el precio de venta vive solo en PricingRule; nada lee ni escribe los campos viejos de Product."""

import re
from pathlib import Path

import pytest

pytestmark = pytest.mark.ci_gate

REPO_ROOT = Path(__file__).resolve().parents[3]

_FIELDS = r"(sale_price(_gross)?|is_dynamic_pricing|price_inheritance_mode|price_surcharge(_gross)?|uom_prices)"
PATTERNS = (
    re.compile(rf"(\.|\[[\"']){_FIELDS}\b"),  # acceso: product.sale_price, data["uom_prices"]
    re.compile(rf"\b{_FIELDS}[\"']?\s*[=:]"),  # escritura: sale_price_gross=…, "is_dynamic_pricing": …
)

BACKEND_EXCLUDED_PARTS = {"tests", "migrations", "venv", "node_modules", "__pycache__", ".venv"}
BACKEND_EXCLUDED_FILES = {
    "backend/inventory/pricing_migration.py",  # lee el esquema viejo vía `apps` (migración 0041)
    "backend/core/tests/test_sale_price_fields_gate.py",
}
FRONTEND_DIRS = ("features", "components", "hooks", "app", "lib", "types")
FRONTEND_TEST_MARKERS = (".test.", ".stories.", "/__tests__/")

ALLOWED_BACKEND: dict[str, str] = {}

_FRONTEND_PENDING = "fase 4/5 de #276"
# ruta relativa a la raíz del repo -> motivo. Solo se achica (ratchet): una entrada sin aciertos falla.
ALLOWED_FRONTEND: dict[str, str] = {
    "frontend/components/selectors/ProductGridPicker/VariantSelectorModal.tsx": _FRONTEND_PENDING,
    "frontend/components/selectors/ProductSelector.tsx": _FRONTEND_PENDING,
    "frontend/features/inventory/components/ProductDrawer.tsx": _FRONTEND_PENDING,
    "frontend/features/inventory/components/product/BulkVariantEditForm.tsx": _FRONTEND_PENDING,
    "frontend/features/inventory/components/product/VariantQuickEditForm.tsx": _FRONTEND_PENDING,
    "frontend/features/inventory/components/product/grossPricePayload.ts": _FRONTEND_PENDING,
    "frontend/features/inventory/components/product/schema.ts": _FRONTEND_PENDING,
    "frontend/features/inventory/entity-view/product.entity.tsx": _FRONTEND_PENDING,
    "frontend/features/inventory/entity-view/productVariant.entity.ts": _FRONTEND_PENDING,
    "frontend/features/inventory/types/index.ts": _FRONTEND_PENDING,
    "frontend/features/inventory/utils/productCardModel.ts": _FRONTEND_PENDING,
    "frontend/features/pos/components/CartItem.tsx": _FRONTEND_PENDING,
    "frontend/features/pos/hooks/useCart.ts": _FRONTEND_PENDING,
    "frontend/features/pos/types/index.ts": _FRONTEND_PENDING,
    "frontend/features/pos/utils/validation.ts": _FRONTEND_PENDING,
    "frontend/features/production/components/steps/ProductSelectionStep.tsx": _FRONTEND_PENDING,
    "frontend/lib/utils.ts": _FRONTEND_PENDING,
    "frontend/types/entities.ts": _FRONTEND_PENDING,
    "frontend/types/pos.ts": _FRONTEND_PENDING,
}


def _rel(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def _hits(path: Path) -> list[int]:
    lines = path.read_text(encoding="utf-8", errors="ignore").splitlines()
    return [n for n, line in enumerate(lines, 1) if any(p.search(line) for p in PATTERNS)]


def scan_backend(root: Path) -> dict[str, list[int]]:
    found: dict[str, list[int]] = {}
    base = root / "backend"
    if not base.is_dir():
        return found
    for path in base.rglob("*.py"):
        rel = _rel(path, root)
        if BACKEND_EXCLUDED_PARTS & set(path.relative_to(base).parts) or rel in BACKEND_EXCLUDED_FILES:
            continue
        if hits := _hits(path):
            found[rel] = hits
    return found


def scan_frontend(root: Path) -> dict[str, list[int]]:
    found: dict[str, list[int]] = {}
    for directory in FRONTEND_DIRS:
        base = root / "frontend" / directory
        if not base.is_dir():
            continue
        for path in [*base.rglob("*.ts"), *base.rglob("*.tsx")]:
            rel = _rel(path, root)
            if "node_modules" in path.parts or any(m in f"/{rel}" for m in FRONTEND_TEST_MARKERS):
                continue
            if hits := _hits(path):
                found[rel] = hits
    return found


def _frontend() -> dict[str, list[int]]:
    if not (REPO_ROOT / "frontend").is_dir():
        pytest.skip("frontend/ ausente (checkout solo backend): la mitad frontend de la guardia no se puede verificar")
    return scan_frontend(REPO_ROOT)


def test_patterns_ignore_function_names():
    def matches(line: str) -> bool:
        return any(p.search(line) for p in PATTERNS)

    for name in (
        "sale_price_from_gross(g)", "sale_price_from_input(gross=g)", "variant_sale_price(v, t)",
        "PricingService.get_effective_sale_price(1, 1)", "audit_sale_prices()",
    ):
        assert not matches(name), name
    for line in ("x = product.sale_price", '{"sale_price_gross": 1}', "Product(is_dynamic_pricing=True)"):
        assert matches(line), line


def test_scanner_skips_tests_and_migrations(tmp_path):
    (tmp_path / "backend" / "inventory" / "tests").mkdir(parents=True)
    (tmp_path / "backend" / "inventory" / "migrations").mkdir()
    (tmp_path / "backend" / "inventory" / "bad.py").write_text("p.sale_price_gross\n")
    (tmp_path / "backend" / "inventory" / "tests" / "test_x.py").write_text("p.sale_price_gross\n")
    (tmp_path / "backend" / "inventory" / "migrations" / "0001.py").write_text("p.sale_price_gross\n")
    (tmp_path / "frontend" / "features" / "x").mkdir(parents=True)
    (tmp_path / "frontend" / "features" / "x" / "a.ts").write_text("product.sale_price_gross\n")
    (tmp_path / "frontend" / "features" / "x" / "a.test.ts").write_text("product.sale_price_gross\n")

    assert set(scan_backend(tmp_path)) == {"backend/inventory/bad.py"}
    assert set(scan_frontend(tmp_path)) == {"frontend/features/x/a.ts"}


def test_backend_has_no_sale_price_fields():
    found = scan_backend(REPO_ROOT)
    violations = [f"{rel}:{','.join(map(str, n))}" for rel, n in sorted(found.items()) if rel not in ALLOWED_BACKEND]
    assert not violations, "Campos de precio de venta de Product fuera de PricingRule (ADR-0163):\n" + "\n".join(
        violations
    )


def test_frontend_has_no_new_sale_price_fields():
    found = _frontend()
    violations = [f"{rel}:{','.join(map(str, n))}" for rel, n in sorted(found.items()) if rel not in ALLOWED_FRONTEND]
    assert not violations, "Campos de precio de venta viejos en el frontend (ADR-0163):\n" + "\n".join(violations)


def test_frontend_allowlist_only_shrinks():
    found = _frontend()
    stale = sorted(rel for rel in ALLOWED_FRONTEND if rel not in found)
    assert not stale, f"Entradas de ALLOWED_FRONTEND que ya no coinciden (elimínalas): {stale}"
