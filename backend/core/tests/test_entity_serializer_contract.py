"""Contrato entidad ↔ serializer: una entidad de entity-view no debe leer un campo que el serializer
de su lista nunca envía (la columna sale vacía o el enlace no funciona).

Usa `scripts/audit_entity_data.py`, que cruza cada `defineEntity` con su tipo TS y su serializer.
Es un ratchet: `KNOWN` son los casos pendientes al 2026-12-11 y solo puede encogerse. Un caso nuevo
falla; uno corregido también falla hasta borrarlo de la lista, para que no vuelva a colarse.

Falsos positivos conocidos (el emparejamiento es por nombre y una entidad puede usar varios
serializers): `treasuryMovementEntity.*` (se usa en la ficha de sesión POS, otro serializer),
`workOrderEntity.product_description` y `productEntity.image` (la lectura tiene respaldo `||`/`??`),
`productVariantEntity.has_active_bom` (las variantes salen del detalle del producto, que sí lo envía).

El análisis es determinista: archivos ordenados y el tipo de cada entidad se resuelve por su `import`; si el tipo es un alias
derivado (p. ej. de un hook) no se adivina con otro del mismo nombre, y la entidad queda fuera de la auditoría.
"""

import importlib.util
from pathlib import Path

import pytest

pytestmark = pytest.mark.ci_gate

ROOT = Path(__file__).resolve().parents[3]
SCRIPT = ROOT / "scripts" / "audit_entity_data.py"

KNOWN = {
    "attributeEntity.code",
    "attributeEntity.value_type",
    "attributeEntity.values",
    "inventoryDocumentDetailEntity.source_warehouse_name",
    "inventoryDocumentDetailEntity.warehouse",
    "inventoryDocumentDetailEntity.warehouse_name",
    "productEntity.image",
    "productVariantEntity.has_active_bom",
    "purchaseInvoiceEntity.supplier",
    "purchaseNoteEntity.supplier_name",
    "purchaseOrderEntity.status_display",
    "purchaseReceiptLineEntity.uom_name",
    "purchaseReturnLineEntity.quantity_returned",
    "saleReturnLineEntity.quantity_returned",
    "statementEntity.lines",
    "statementLineEntity.matched_payment_info",
    "terminalBatchEntity.batch_number",
    "terminalBatchEntity.is_settled",
    "terminalBatchEntity.transaction_count",
    "treasuryMovementEntity.created_by_name",
    "treasuryMovementEntity.justify_reason_display",
    "treasuryMovementEntity.notes",
    "workOrderEntity.product_description",
}


def _current() -> set[str]:
    spec = importlib.util.spec_from_file_location("audit_entity_data", SCRIPT)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    data = module.audit()
    return {f"{r['entity']}.{p}" for r in data["entities"] for p in r.get("phantom_used", [])}


@pytest.mark.skipif(not SCRIPT.exists() or not (ROOT / "frontend").exists(), reason="needs the full checkout")
def test_entities_read_only_fields_their_list_serializer_sends():
    current = _current()
    new = sorted(current - KNOWN)
    fixed = sorted(KNOWN - current)
    assert not new, (
        "La entidad lee un campo que el serializer de lista no envía: agrégalo al serializer "
        f"(o a la lista KNOWN si es un falso positivo explicado): {new}"
    )
    assert not fixed, f"Ya no se detectan; bórralos de KNOWN para que el ratchet se cierre: {fixed}"
