"""Informes tributarios imprimibles (ADR-0169 §2–§3): período contable y F29."""

from __future__ import annotations

import calendar
from datetime import date
from decimal import Decimal

from django.db.models import Prefetch, QuerySet, Sum, Value
from django.db.models.functions import Coalesce

from core.documents.output import (
    Cell,
    Column,
    ContextBlock,
    ContextField,
    Indicator,
    IndicatorsBlock,
    PrintableRegistry,
    PrintDocument,
    SignaturesBlock,
    TableBlock,
    TableSection,
    TotalRow,
    TotalsBlock,
    blocks,
    notes_block,
)
from core.documents.output.formatting import format_quantity

from .models import AccountingPeriod, F29Declaration

ZERO = Value(Decimal(0))


def _period_range(year: int, month: int) -> tuple[date, date]:
    return date(year, month, 1), date(year, month, calendar.monthrange(year, month)[1])


# ── Período contable ─────────────────────────────────────────────────────────

def printable_accounting_periods() -> QuerySet[AccountingPeriod]:
    from accounting.models import JournalEntry

    # Los anulados conservan su número y sus líneas, pero no son movimientos del período.
    entries = (
        JournalEntry.objects.exclude(status=JournalEntry.State.CANCELLED)
        .annotate(total_debit=Coalesce(Sum("items__debit"), ZERO), total_credit=Coalesce(Sum("items__credit"), ZERO))
        .order_by("date", "id")
    )
    return AccountingPeriod.objects.select_related("tax_period", "closed_by").prefetch_related(
        Prefetch("journal_entries", queryset=entries)
    )


def build_accounting_period(period: AccountingPeriod) -> PrintDocument:
    entries = list(period.journal_entries.all())
    start, end = _period_range(period.year, period.month)
    total_debit = sum((e.total_debit for e in entries), Decimal(0))
    total_credit = sum((e.total_credit for e in entries), Decimal(0))
    label = f"{period.get_month_display()} {period.year}"
    closed_by = period.closed_by.get_full_name() if period.closed_by else ""
    return PrintDocument(
        doc_type="Período contable",
        number=label,
        date=end,
        status=period.get_status_display(),
        filename=f"periodo-contable-{period.year}-{period.month:02d}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Desde", start, "date"),
                    ContextField("Hasta", end, "date"),
                    ContextField("Período tributario", str(period.tax_period) if period.tax_period_id else "—"),
                    ContextField("Cerrado", f"{period.closed_at:%d/%m/%Y} · {closed_by}".strip(" ·") if period.closed_at else "—"),
                )
            ),
            IndicatorsBlock(
                items=(
                    Indicator("Asientos", len(entries), "quantity"),
                    Indicator("Total debe", total_debit),
                    Indicator("Total haber", total_credit),
                )
            ),
            TableBlock(
                title="Asientos del período",
                columns=(Column("Asiento"), Column("Fecha", "date"), Column("Glosa"), Column("Debe", "money"), Column("Haber", "money")),
                rows=tuple(
                    (Cell(e.display_id, e.get_status_display()), e.date, e.description or "—", e.total_debit, e.total_credit)
                    for e in entries
                ),
            ),
        ),
    )


# ── Declaración F29 ──────────────────────────────────────────────────────────

def printable_f29() -> QuerySet[F29Declaration]:
    return F29Declaration.objects.select_related("tax_period")


def _rows(*pairs: tuple[str, Decimal]) -> tuple[tuple[str, Decimal], ...]:
    """Filas con monto; las que están en cero no se imprimen."""
    return tuple(pair for pair in pairs if pair[1])


def build_f29(declaration: F29Declaration) -> PrintDocument:
    d = declaration
    period = d.tax_period
    number = f"F29 {period}" if period else f"F29-{d.pk}"
    sections = (
        TableSection(
            "Débito fiscal",
            rows=_rows(
                ("Ventas afectas", d.sales_taxed),
                ("Ventas exentas", d.sales_exempt),
                ("Notas de débito", d.debit_notes_taxed),
                ("Notas de crédito", -d.credit_notes_taxed),
            ),
            subtotal=(f"IVA débito ({format_quantity(d.tax_rate)} %)", d.vat_debit),
        ),
        TableSection(
            "Crédito fiscal",
            rows=_rows(
                ("Compras afectas", d.purchases_taxed),
                ("Compras exentas", d.purchases_exempt),
                ("Notas de débito de compra", d.purchase_debit_notes),
                ("Notas de crédito de compra", -d.purchase_credit_notes),
                ("Remanente del período anterior", d.vat_credit_carryforward),
                ("Reajuste", d.vat_correction_amount),
            ),
            subtotal=("Créditos disponibles", d.total_credits_available),
        ),
        TableSection(
            "Otros impuestos y retenciones",
            rows=_rows(
                ("PPM", d.ppm_amount),
                ("Retenciones de honorarios", d.withholding_tax),
                ("Impuesto único de segunda categoría", d.second_category_tax),
                ("Retención préstamo solidario", d.loan_retention),
                ("ILA", d.ila_tax),
                ("Retención de IVA", d.vat_withholding),
            ),
        ),
    )
    return PrintDocument(
        doc_type="Declaración mensual F29",
        number=number,
        date=d.declaration_date or (_period_range(period.year, period.month)[1] if period else d.created_at),
        status="Registrada" if d.is_registered else "Borrador",
        watermark=None if d.is_registered else "BORRADOR",
        filename=f"F29-{period.year}-{period.month:02d}.pdf" if period else f"F29-{d.pk}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Período", str(period) if period else "—"),
                    ContextField("Folio", d.folio_number or "—"),
                    ContextField("Fecha de declaración", d.declaration_date, "date"),
                )
            ),
            IndicatorsBlock(
                items=(
                    Indicator("IVA débito", d.vat_debit),
                    Indicator("IVA crédito", d.vat_credit),
                    Indicator("IVA a pagar", d.vat_to_pay),
                    Indicator("Remanente a favor", d.vat_credit_balance),
                )
            ),
            TableBlock(title="Detalle", columns=(Column("Concepto"), Column("Monto", "money")), sections=sections),
            TotalsBlock(
                rows=(
                    TotalRow("IVA a pagar", d.vat_to_pay),
                    TotalRow("Otros impuestos y retenciones", d.total_amount_due - d.vat_to_pay),
                    TotalRow("Total a pagar", d.total_amount_due, grand=True),
                )
            ),
            notes_block(d.notes),
            SignaturesBlock(roles=("Contador", "Representante legal")),
        ),
    )


PrintableRegistry.register("tax.accountingperiod", queryset=printable_accounting_periods, build=build_accounting_period)
PrintableRegistry.register("tax.f29declaration", queryset=printable_f29, build=build_f29)
