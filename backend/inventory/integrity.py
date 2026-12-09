"""
Reglas del stock guardado, escritas una sola vez. SOLO LECTURA.

La usa `manage.py audit_document_integrity`. Compara `Stock.quantity` con los movimientos que lo
originan, por cualquier camino que los haya escrito (`StockMove` es solo de agregar, ADR-0085).

    S1  coincide     `Stock.quantity` = entradas - salidas de los movimientos de la bodega
    S1b sin fila     un producto con movimientos netos en una bodega tiene su fila `Stock`
    S2  no negativo  la existencia no es negativa: el sistema valida «Stock insuficiente» antes de salir

Entradas y salidas se cuentan solo hacia y desde ubicaciones INTERNAL de la bodega, la misma
fórmula con que `InventoryService` recalcula el stock. `Stock.reserved_quantity` no se revisa: ningún
código lo escribe.
"""

from decimal import Decimal
from typing import NamedTuple

from django.db.models import DecimalField, Sum, Value
from django.db.models.functions import Coalesce

from .models import Stock, StockMove

ZERO = Decimal("0")


class Violation(NamedTuple):
    product_id: int
    warehouse_id: int
    rule: str
    detail: str


def _moved(location_field: str) -> dict[tuple[int, int], Decimal]:
    total = Coalesce(Sum("quantity"), Value(ZERO), output_field=DecimalField())
    warehouse = f"{location_field}__warehouse_id"
    rows = (
        StockMove.objects.filter(**{f"{location_field}__location_type": "INTERNAL"})
        .order_by()
        .values("product_id", warehouse)
        .annotate(total=total)
    )
    return {(r["product_id"], r[warehouse]): r["total"] for r in rows}


def stock_violations() -> list[Violation]:
    """Violaciones del stock guardado, ordenadas por producto, bodega y regla."""
    entered = _moved("destination_location")
    left = _moved("source_location")
    stored = {
        (s["product_id"], s["warehouse_id"]): s["quantity"]
        for s in Stock.objects.values("product_id", "warehouse_id", "quantity")
    }
    violations = []
    for key in set(entered) | set(left) | set(stored):
        product_id, warehouse_id = key
        expected = entered.get(key, ZERO) - left.get(key, ZERO)
        if key not in stored:
            if expected != 0:
                violations.append(Violation(product_id, warehouse_id, "S1b", f"sin fila de stock; movimientos {expected:.4f}"))
            continue
        quantity = stored[key]
        if quantity != expected:
            violations.append(Violation(product_id, warehouse_id, "S1", f"guardado {quantity:.4f}, movimientos {expected:.4f}"))
        if quantity < 0:
            violations.append(Violation(product_id, warehouse_id, "S2", f"existencia {quantity:.4f}"))
    return sorted(violations)
