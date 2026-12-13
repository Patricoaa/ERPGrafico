"""
Auditoría de integridad documental — SOLO LECTURA (decisión D5, auditoría documental).

Ejecuta únicamente SELECTs y compara contra los umbrales del plan
(docs/50-audit/documental/document-migration-roadmap.md §5). Debe pasar antes de
cualquier carga de datos reales o puesta en marcha.

    python manage.py audit_document_integrity           # informe
    python manage.py audit_document_integrity --strict  # exit 1 si algún umbral falla

Incluye las reglas de asientos contables de `accounting/integrity.py` (ASIENTO-R1 a R4), las de totales
de documentos emitidos de `core/document_integrity.py` (DOC-D1a a D1c), las del stock de
`inventory/integrity.py` (STOCK-S1, S1b, S2) y, como aviso, las de cartolas de `treasury/integrity.py` (T2).
"""

from django.core.management.base import BaseCommand, CommandError
from django.db.models import Exists, OuterRef, Q

from accounting.integrity import posted_entry_violations
from billing.models import Invoice
from billing.sale_documents import FOLIO_EXEMPT_DTE_TYPES
from core.document_integrity import document_total_violations
from inventory.integrity import stock_violations
from inventory.models import StockMove
from purchasing.models import PurchaseReceiptLine
from sales.models import SaleDeliveryLine, SaleLine
from treasury.integrity import statement_notices
from treasury.models import PaymentAllocation, TreasuryMovement

NON_STOCK_TYPES = ("SERVICE", "SUBSCRIPTION")
LEDGER_RULES = {
    "R1": "asientos descuadrados",
    "R2": "asientos con menos de dos apuntes",
    "R3": "asientos con montos negativos",
    "R4": "asientos con debe y haber en un mismo apunte",
}
DOCUMENT_RULES = {
    "D1a": "documentos con neto + IVA distinto del total",
    "D1b": "documentos con total distinto de la suma de sus líneas",
    "D1c": "documentos sin líneas con total",
}
STOCK_RULES = {
    "S1": "filas de stock distintas de sus movimientos",
    "S1b": "productos con movimientos y sin fila de stock",
    "S2": "filas de stock con existencia negativa",
}
MAX_LISTED_VIOLATIONS = 20


def _stock_moves_without_document():
    return StockMove.objects.filter(
        inventory_document_detail__isnull=True,
        sale_delivery_line__isnull=True,
        purchase_receipt_line__isnull=True,
        sale_return_line__isnull=True,
        purchase_return_line__isnull=True,
        production_consumption__isnull=True,
    )


def _posted_without_folio():
    """Emitidas sin folio, salvo boletas y comprobantes cobrados en caja POS (ADR-0138):
    su folio lo asigna TUU/SII y no existe en el registro local."""
    pos_payment = TreasuryMovement.objects.filter(invoice=OuterRef("pk"), pos_session__isnull=False)
    return (
        Invoice.objects.filter(status=Invoice.Status.POSTED)
        .filter(Q(number__isnull=True) | Q(number__in=["", "Draft"]))
        .exclude(Q(dte_type__in=FOLIO_EXEMPT_DTE_TYPES) & Exists(pos_payment))
    )


class Command(BaseCommand):
    help = "Informe de integridad del modelo documental (solo lectura)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--strict", action="store_true", help="Termina con error si algún umbral falla."
        )

    def handle(self, *args, strict=False, **options):
        # Servicios y suscripciones no mueven stock (track_inventory vale True por defecto
        # incluso para ellos, por eso se filtra por tipo de producto).
        delivery_lines = SaleDeliveryLine.objects.filter(
            delivery__status="CONFIRMED", product__track_inventory=True
        ).exclude(product__product_type__in=NON_STOCK_TYPES)
        receipt_lines = PurchaseReceiptLine.objects.filter(
            receipt__status="CONFIRMED", product__track_inventory=True
        ).exclude(product__product_type__in=NON_STOCK_TYPES)
        delivered_lines = SaleLine.objects.filter(
            order__delivery_status="DELIVERED", related_note__isnull=True
        )
        total_moves = StockMove.objects.count()
        orphan_moves = _stock_moves_without_document().count()
        orphan_pct = (orphan_moves * 100 / total_moves) if total_moves else 0

        # (métrica, valor, umbral, ok)
        checks = [
            (
                "GAP-01 líneas de OV DELIVERED con 0 entregado",
                delivered_lines.filter(quantity_delivered=0).count(),
                "= 0",
                None,
            ),
            (
                "GAP-02 líneas de despacho inventariables sin stock_move",
                delivery_lines.filter(stock_move__isnull=True).count(),
                "= 0",
                None,
            ),
            (
                "GAP-02 líneas de recepción inventariables sin stock_move",
                receipt_lines.filter(stock_move__isnull=True).count(),
                "= 0",
                None,
            ),
            ("GAP-03 % StockMove sin documento", round(orphan_pct, 1), "≤ 5", orphan_pct <= 5),
            (
                # ADR-0084: emitida = con folio; sin folio debe estar en borrador
                "ADR-0084 facturas emitidas (POSTED) sin folio",
                _posted_without_folio().count(),
                "= 0",
                None,
            ),
            (
                # Asiento de devolución duplicado por anulación anterior al fix INT-15
                "INT-15 devoluciones por anulación con asiento propio",
                TreasuryMovement.objects.filter(
                    notes__startswith="Devolución por anulación:", journal_entry__isnull=False
                ).count(),
                "= 0",
                None,
            ),
        ]
        violations = posted_entry_violations()
        checks += [
            (
                f"ASIENTO-{rule} {label}",
                len({v.entry_id for v in violations if v.rule == rule}),
                "= 0",
                None,
            )
            for rule, label in LEDGER_RULES.items()
        ]
        document_violations = document_total_violations()
        checks += [
            (
                f"DOC-{rule} {label}",
                len({(v.document, v.document_id) for v in document_violations if v.rule == rule}),
                "= 0",
                None,
            )
            for rule, label in DOCUMENT_RULES.items()
        ]
        stock = stock_violations()
        checks += [
            (
                f"STOCK-{rule} {label}",
                len({(v.product_id, v.warehouse_id) for v in stock if v.rule == rule}),
                "= 0",
                None,
            )
            for rule, label in STOCK_RULES.items()
        ]
        notices = statement_notices()
        checks = [(n, v, t, (v == 0) if ok is None else ok) for n, v, t, ok in checks]

        info = [
            ("StockMove total", total_moves),
            ("StockMove sin documento", orphan_moves),
            ("Facturas", Invoice.objects.count()),
            (
                "Facturas sin OV ni OC",
                Invoice.objects.filter(
                    sale_order__isnull=True, purchase_order__isnull=True
                ).count(),
            ),
            (
                "Movimientos de tesorería con factura y OV",
                TreasuryMovement.objects.filter(
                    invoice__isnull=False, sale_order__isnull=False
                ).count(),
            ),
            ("PaymentAllocation", PaymentAllocation.objects.count()),
            ("T2 cartolas con saldo de cierre que no cuadra (aviso)", len(notices)),
        ]

        self.stdout.write("Umbrales:")
        for name, value, threshold, ok in checks:
            mark = self.style.SUCCESS("OK  ") if ok else self.style.ERROR("FALLA")
            self.stdout.write(f"  {mark} {name}: {value} (umbral {threshold})")
        self.stdout.write("Informativo:")
        for name, value in info:
            self.stdout.write(f"  {name}: {value}")

        if violations:
            self.stdout.write(f"Asientos con violaciones (máximo {MAX_LISTED_VIOLATIONS}):")
            for v in violations[:MAX_LISTED_VIOLATIONS]:
                self.stdout.write(f"  asiento {v.entry_id}: {v.rule} {v.detail}")

        if document_violations:
            self.stdout.write(f"Documentos con violaciones (máximo {MAX_LISTED_VIOLATIONS}):")
            for v in document_violations[:MAX_LISTED_VIOLATIONS]:
                self.stdout.write(f"  {v.document} {v.document_id}: {v.rule} {v.detail}")
        if stock:
            self.stdout.write(f"Stock con violaciones (máximo {MAX_LISTED_VIOLATIONS}):")
            for v in stock[:MAX_LISTED_VIOLATIONS]:
                self.stdout.write(
                    f"  producto {v.product_id}, bodega {v.warehouse_id}: {v.rule} {v.detail}"
                )
        if notices:
            self.stdout.write(f"Cartolas con aviso (máximo {MAX_LISTED_VIOLATIONS}):")
            for n in notices[:MAX_LISTED_VIOLATIONS]:
                self.stdout.write(f"  cartola {n.statement_id}: {n.rule} {n.detail}")

        failed = [c for c in checks if not c[3]]
        if strict and failed:
            raise CommandError(f"{len(failed)} umbral(es) de integridad no se cumplen.")
