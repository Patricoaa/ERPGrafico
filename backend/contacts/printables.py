"""Distribución de resultados (ADR-0169 §2–§3).

Incluye el estado de resultados del ejercicio desde la copia congelada al cerrarlo
(`FiscalYear.income_statement_snapshot`): reemplaza a `period_result_pdf.py`. No se recalcula,
así que no cambia con asientos posteriores.
"""

from __future__ import annotations

from django.db.models import Prefetch, QuerySet
from django.utils.dateparse import parse_date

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
    blocks,
    notes_block,
    watermark,
)

from .partner_models import (
    ProfitDistributionLine,
    ProfitDistributionLineDestination,
    ProfitDistributionResolution,
)

INDENT = " "  # sangría por nivel de cuenta


def printable_distributions() -> QuerySet[ProfitDistributionResolution]:
    destinations = ProfitDistributionLineDestination.objects.order_by("id")
    lines = ProfitDistributionLine.objects.select_related("partner").prefetch_related(
        Prefetch("destinations", queryset=destinations)
    ).order_by("id")
    return ProfitDistributionResolution.objects.select_related("fiscal_year_obj").prefetch_related(
        Prefetch("lines", queryset=lines)
    )


def _flatten(tree, depth=0):
    for node in tree:
        yield (Cell(f"{INDENT * depth}{node['name']}", node.get("code") or ""), node["balance"])
        yield from _flatten(node.get("children") or [], depth + 1)


def _income_statement(resolution: ProfitDistributionResolution) -> TableBlock | None:
    fiscal_year = resolution.fiscal_year_obj
    snapshot = fiscal_year.income_statement_snapshot if fiscal_year else None
    if not snapshot:
        return None
    start, end = parse_date(snapshot["start_date"]), parse_date(snapshot["end_date"])
    sections = tuple(
        TableSection(
            section["name"],
            rows=() if section.get("is_total") else tuple(_flatten(section.get("tree") or [])),
            subtotal=(f"Total {section['name'].lower()}" if not section.get("is_total") else section["name"], section["total"]),
        )
        for section in snapshot["statement"]["sections"]
    )
    period = f"{start:%d/%m/%Y} al {end:%d/%m/%Y}" if start and end else ""
    return TableBlock(
        title=f"Estado de resultados {fiscal_year.year}" + (f" · {period}" if period else ""),
        columns=(Column("Cuenta"), Column("Saldo", "money")),
        sections=sections,
    )


def _destinations(line: ProfitDistributionLine) -> str:
    return " · ".join(f"{d.get_destination_display()}" for d in line.destinations.all())


def build_distribution(resolution: ProfitDistributionResolution) -> PrintDocument:
    lines = list(resolution.lines.all())
    return PrintDocument(
        doc_type="Distribución de resultados",
        number=resolution.display_id,
        date=resolution.resolution_date,
        status=resolution.get_status_display(),
        watermark=watermark(resolution.status),
        filename=f"{resolution.display_id}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Ejercicio", str(resolution.fiscal_year)),
                    ContextField("Fecha de la resolución", resolution.resolution_date, "date"),
                    ContextField("N° de acta", resolution.acta_number or "—"),
                )
            ),
            IndicatorsBlock(
                items=(
                    Indicator("Resultado del ejercicio", resolution.net_result),
                    Indicator("Socios", len(lines), "quantity"),
                )
            ),
            TableBlock(
                title="Distribución por socio",
                columns=(
                    Column("Socio"),
                    Column("Participación", "percent"),
                    Column("Monto bruto", "money"),
                    Column("Retiros a cuenta", "money"),
                    Column("Monto neto", "money"),
                ),
                rows=tuple(
                    (
                        Cell(line.partner.name, _destinations(line)),
                        line.percentage_at_date,
                        line.gross_amount,
                        -(line.provisional_withdrawals_offset or 0),
                        line.net_amount,
                    )
                    for line in lines
                ),
            ),
            notes_block(resolution.notes),
            _income_statement(resolution),
            SignaturesBlock(roles=("Representante legal", "Socio")),
        ),
    )


PrintableRegistry.register(
    "contacts.profitdistributionresolution", queryset=printable_distributions, build=build_distribution
)
