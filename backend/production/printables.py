"""Documentos imprimibles de producción (ADR-0169 §3): arquetipo operativo.

La OT reemplaza a `WorkOrderPdfService`: mismo marco y plantillas que el resto, con el bloque
Especificaciones (el único propio del catálogo) y las instrucciones de planta como texto fijo.
"""

from __future__ import annotations

from django.db.models import Prefetch, QuerySet
from django.utils import timezone

from core.documents.output import (
    Cell,
    Column,
    ContextBlock,
    ContextField,
    PartiesBlock,
    Party,
    PrintableRegistry,
    PrintDocument,
    Spec,
    SpecificationsBlock,
    TableBlock,
    blocks,
    contact_party,
    notes_block,
    product_label,
    terms_block,
    watermark,
)
from core.documents.output.formatting import format_quantity
from core.prefix_registry import EntityPrefix
from core.scan_codes import document_scan_code

from .models import BillOfMaterials, BillOfMaterialsLine, WorkOrder, WorkOrderMaterial

PRINT_TYPES = {"offset": "Offset", "digital": "Digital", "especial": "Especial"}
PHASES = (("prepress", "Preimpresión"), ("press", "Impresión"), ("postpress", "Postimpresión"))


# ── Orden de trabajo ─────────────────────────────────────────────────────────

def printable_work_orders() -> QuerySet[WorkOrder]:
    materials = WorkOrderMaterial.objects.select_related("component", "uom", "supplier").order_by("id")
    return WorkOrder.objects.select_related(
        "product", "sale_order__customer", "related_contact", "warehouse"
    ).prefetch_related(Prefetch("materials", queryset=materials))


def _client(order: WorkOrder, data: dict) -> Party | None:
    if order.sale_order_id:
        return contact_party("Cliente", order.sale_order.customer)
    if order.related_contact_id:
        return contact_party("Cliente", order.related_contact)
    if data.get("contact_name"):
        tax_id = data.get("contact_tax_id")
        return Party(title="Cliente", name=data["contact_name"], lines=(f"RUT {tax_id}" if tax_id else "",))
    return None


def _phase_spec(data: dict, phase: str) -> str:
    specs = data.get("specifications") or {}
    nested = data.get(phase) if isinstance(data.get(phase), dict) else {}
    return specs.get(phase) or data.get(f"{phase}_specs") or nested.get(f"{phase}_specs") or ""


def _specifications(order: WorkOrder, data: dict) -> SpecificationsBlock:
    active = data.get("phases") or {}
    specs = [Spec("Descripción", order.description or data.get("product_description") or "")]
    if data.get("print_type"):
        specs.append(Spec("Tipo de impresión", PRINT_TYPES.get(data["print_type"], str(data["print_type"]))))
    for key, label in PHASES:
        if active and not active.get(key):
            continue
        specs.append(Spec(label, _phase_spec(data, key)))
    if data.get("design_needed"):
        specs.append(Spec("Diseño", "Requiere diseño" + (" · aprobado" if data.get("design_approved") else "")))
    if data.get("folio_enabled"):
        specs.append(Spec("Folio", f"Desde {data.get('folio_start') or '—'}"))
    return SpecificationsBlock(specs=tuple(specs))


def _quantity(order: WorkOrder, data: dict) -> ContextField:
    quantity = data.get("quantity")
    if quantity in (None, ""):
        return ContextField("Cantidad", "—")
    try:
        amount = format_quantity(quantity)
    except (ArithmeticError, ValueError):  # stage_data es JSON libre
        amount = str(quantity)
    return ContextField("Cantidad", f"{amount} {data.get('uom_name') or ''}".strip())


def build_work_order(order: WorkOrder) -> PrintDocument:
    from core.models import DocumentSettings

    data = order.canonical_stage_data
    rows = []
    for material in order.materials.all():
        name, code = product_label(material.component)
        detail = " · ".join(
            part for part in (code, f"Tercerizado · {material.supplier.name}" if material.is_outsourced and material.supplier else "") if part
        )
        rows.append((Cell(name, detail), Cell(material.quantity_planned, material.uom.name if material.uom else "")))
    product_name, product_code = product_label(order.product)
    return PrintDocument(
        doc_type="Orden de trabajo",
        number=order.display_id,
        date=timezone.localtime(order.created_at).date() if order.created_at else None,
        status=order.get_status_display(),
        watermark=watermark(order.status),
        scan_code=document_scan_code(EntityPrefix.WORK_ORDER, order.pk),
        filename=f"{order.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(client,)) if (client := _client(order, data)) else None,
            ContextBlock(
                fields=(
                    ContextField("Producto", f"{product_name} ({product_code})" if product_code else product_name or "—"),
                    _quantity(order, data),
                    ContextField("Orden de venta", order.sale_order.display_id if order.sale_order_id else "—"),
                    ContextField("Entrega estimada", order.estimated_completion_date, "date"),
                )
            ),
            _specifications(order, data),
            TableBlock(
                title="Materiales",
                columns=(Column("Material"), Column("Cantidad", "quantity")),
                rows=tuple(rows),
            ) if rows else None,
            notes_block(data.get("internal_notes"), title="Notas internas"),
            terms_block(DocumentSettings.get_solo().work_order_terms, "Instrucciones de planta"),
        ),
    )


# ── Lista de materiales ──────────────────────────────────────────────────────

def printable_boms() -> QuerySet[BillOfMaterials]:
    lines = BillOfMaterialsLine.objects.select_related("component", "uom", "supplier").order_by("sequence", "id")
    return BillOfMaterials.objects.select_related("product", "yield_uom").prefetch_related(Prefetch("lines", queryset=lines))


def _minutes(bom: BillOfMaterials) -> str:
    parts = (
        ("Preimpresión", bom.estimated_prepress_min),
        ("Impresión", bom.estimated_press_min),
        ("Postimpresión", bom.estimated_postpress_min),
    )
    shown = [f"{label} {minutes} min" for label, minutes in parts if minutes]
    return " · ".join(shown) or "—"


def build_bom(bom: BillOfMaterials) -> PrintDocument:
    rows = []
    for line in bom.lines.all():
        name, code = product_label(line.component)
        outsourced = f"Tercerizado · {line.supplier.name}" if line.is_outsourced and line.supplier else ""
        rows.append((Cell(name, " · ".join(p for p in (code, outsourced) if p)), Cell(line.quantity, line.uom.name if line.uom else "")))
    product_name, product_code = product_label(bom.product)
    number = f"{EntityPrefix.BOM}-{bom.pk}"
    return PrintDocument(
        doc_type="Lista de materiales",
        number=number,
        date=timezone.localtime(bom.updated_at).date() if bom.updated_at else None,
        status="Activa" if bom.active else "Inactiva",
        filename=f"{number}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Nombre", bom.name or "—"),
                    ContextField("Producto", f"{product_name} ({product_code})" if product_code else product_name or "—"),
                    ContextField("Rendimiento", f"{format_quantity(bom.yield_quantity)} {bom.yield_uom.name if bom.yield_uom else ''}".strip()),
                    ContextField("Tiempos estimados", _minutes(bom)),
                )
            ),
            TableBlock(title="Componentes", columns=(Column("Componente"), Column("Cantidad", "quantity")), rows=tuple(rows)),
        ),
    )


PrintableRegistry.register("production.workorder", queryset=printable_work_orders, build=build_work_order)
PrintableRegistry.register("production.bom", queryset=printable_boms, build=build_bom)
