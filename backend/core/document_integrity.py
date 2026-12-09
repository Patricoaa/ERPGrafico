"""
Reglas de los totales de un documento comercial emitido, escritas una sola vez. SOLO LECTURA.

La usa `manage.py audit_document_integrity`. Revisa lo que quedó en la base, por cualquier camino;
no sustituye al cálculo de `TotalsCalculationMixin.recalculate_totals`.

    D1a suma     total_net + total_tax = total
    D1b líneas   el total sale de la suma de las líneas: en ventas (bruto primero) `total` = suma de
                 subtotales - descuento global; en compras (neto primero) `total_net` = suma de subtotales
    D1c vacío    un documento sin líneas tiene total 0

Solo revisa documentos que no están en borrador ni anulados: un borrador se arma por partes y un
documento anulado conserva sus importes. D1b no aplica a recepciones ni devoluciones de compra, cuyas
líneas no guardan subtotal.
"""

from decimal import Decimal
from typing import NamedTuple

from django.db.models import Count, DecimalField, Sum, Value
from django.db.models.functions import Coalesce

from purchasing.models import PurchaseOrder, PurchaseReceipt, PurchaseReturn
from sales.models import SaleDelivery, SaleOrder, SaleReturn

# (modelo, ¿el precio de la línea es bruto?)
DOCUMENT_MODELS = (
    (SaleOrder, True),
    (SaleDelivery, True),
    (SaleReturn, True),
    (PurchaseOrder, False),
    (PurchaseReceipt, False),
    (PurchaseReturn, False),
)
IGNORED_STATUSES = ("DRAFT", "CANCELLED")
ZERO = Decimal("0")


class Violation(NamedTuple):
    document: str
    document_id: int
    rule: str
    detail: str


def _field_names(model) -> set[str]:
    return {f.name for f in model._meta.get_fields()}


def document_total_violations(models=DOCUMENT_MODELS) -> list[Violation]:
    """Violaciones de los documentos emitidos, ordenadas por documento, id y regla."""
    violations = []
    for model, gross_first in models:
        line_model = model._meta.get_field("lines").related_model
        has_subtotal = "subtotal" in _field_names(line_model)
        has_discount = "total_discount_amount" in _field_names(model)
        lines_sum = (
            Coalesce(Sum("lines__subtotal"), Value(ZERO), output_field=DecimalField())
            if has_subtotal
            else Value(ZERO, output_field=DecimalField())
        )
        rows = (
            model.objects.exclude(status__in=IGNORED_STATUSES)
            .annotate(lines_sum=lines_sum, line_count=Count("lines"))
            .values("id", "total", "total_net", "total_tax", "lines_sum", "line_count",
                    *(["total_discount_amount"] if has_discount else []))
        )
        name = model.__name__
        for row in rows:
            if row["total_net"] + row["total_tax"] != row["total"]:
                detail = f"neto {row['total_net']:.0f} + IVA {row['total_tax']:.0f}, total {row['total']:.0f}"
                violations.append(Violation(name, row["id"], "D1a", detail))
            if row["line_count"] == 0:
                if row["total"] != 0:
                    violations.append(Violation(name, row["id"], "D1c", f"sin líneas, total {row['total']:.0f}"))
                continue
            if not has_subtotal:
                continue
            if gross_first:
                expected = max(ZERO, row["lines_sum"] - (row.get("total_discount_amount") or ZERO))
                if row["total"] != expected:
                    detail = f"total {row['total']:.0f}, líneas menos descuento {expected:.0f}"
                    violations.append(Violation(name, row["id"], "D1b", detail))
            elif row["total_net"] != row["lines_sum"]:
                detail = f"neto {row['total_net']:.0f}, líneas {row['lines_sum']:.0f}"
                violations.append(Violation(name, row["id"], "D1b", detail))
    return sorted(violations)
