"""Documentos imprimibles de RR.HH. (ADR-0169 §2–§3).

La liquidación reemplaza a `payroll_pdf.py` (ReportLab, rechazado en `export-formats.md`):
mismo marco y plantillas que el resto.
"""

from __future__ import annotations

from decimal import Decimal

from django.db.models import Prefetch, QuerySet

from core.documents.output import (
    AmountBlock,
    Column,
    ContextBlock,
    ContextField,
    Indicator,
    IndicatorsBlock,
    PartiesBlock,
    Party,
    PrintableRegistry,
    PrintDocument,
    SignaturesBlock,
    TableBlock,
    TableSection,
    TotalRow,
    TotalsBlock,
    blocks,
    contact_party,
    notes_block,
    watermark,
)

from .models import (
    EmployeeMovement,
    LoanInstallment,
    Payroll,
    PayrollAllocation,
    PayrollConcept,
    PayrollItem,
)

EARNINGS = (PayrollConcept.Category.HABER_IMPONIBLE, PayrollConcept.Category.HABER_NO_IMPONIBLE)
DEDUCTIONS = (PayrollConcept.Category.DESCUENTO_LEGAL_TRABAJADOR, PayrollConcept.Category.OTRO_DESCUENTO)
PAID_MOVEMENT = (EmployeeMovement.Status.POSTED, EmployeeMovement.Status.SETTLED)


def _employee_party(employee):
    party = contact_party("Trabajador", employee.contact)
    role = " · ".join(part for part in (employee.position, employee.department) if part)
    return party if not role else Party(title=party.title, name=party.name, lines=(role, *party.lines))


# ── Liquidación de sueldo ────────────────────────────────────────────────────

def printable_payrolls() -> QuerySet[Payroll]:
    items = PayrollItem.objects.select_related("concept").order_by("concept__category", "id")
    allocations = PayrollAllocation.objects.select_related("movement").order_by("movement__date", "id")
    return Payroll.objects.select_related("employee__contact").prefetch_related(
        Prefetch("items", queryset=items), Prefetch("allocations", queryset=allocations)
    )


def _concept_rows(items: list[PayrollItem]) -> tuple[tuple, ...]:
    return tuple((item.description or item.concept.name, item.amount) for item in items)


def build_payroll(payroll: Payroll) -> PrintDocument:
    items = list(payroll.items.all())
    earnings = [item for item in items if item.concept.category in EARNINGS]
    deductions = [item for item in items if item.concept.category in DEDUCTIONS]
    total_deductions = sum((item.amount for item in deductions), Decimal(0))
    payments = [a for a in payroll.allocations.all() if a.movement.status in PAID_MOVEMENT]
    total_paid = sum((a.amount for a in payments), Decimal(0))
    pending = payroll.net_salary - total_paid
    totals = [
        TotalRow("Total haberes", payroll.total_haberes),
        TotalRow("Total descuentos", -total_deductions),
        TotalRow("Líquido a percibir", payroll.net_salary, grand=True),
    ]
    if payments and pending > 0 and payroll.status == Payroll.Status.POSTED:
        totals.append(TotalRow("Saldo pendiente de pago", pending))
    return PrintDocument(
        doc_type="Liquidación de sueldo",
        number=payroll.display_id,
        date=payroll.created_at,
        status=payroll.get_status_display(),
        watermark=watermark(payroll.status, cancelled=None),
        filename=f"{payroll.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(_employee_party(payroll.employee),)),
            ContextBlock(fields=(ContextField("Período", payroll.period_label),)),
            IndicatorsBlock(
                items=(
                    Indicator("Sueldo base", payroll.base_salary),
                    Indicator("Días pactados", payroll.agreed_days, "quantity"),
                    Indicator("Ausencias", payroll.absent_days, "quantity"),
                    Indicator("Días trabajados", payroll.worked_days, "quantity"),
                )
            ),
            TableBlock(
                title="Detalle de conceptos",
                columns=(Column("Concepto"), Column("Monto", "money")),
                sections=(
                    TableSection("Haberes", rows=_concept_rows(earnings), subtotal=("Subtotal haberes", payroll.total_haberes)),
                    TableSection("Descuentos", rows=_concept_rows(deductions), subtotal=("Subtotal descuentos", total_deductions)),
                ),
            ),
            TotalsBlock(rows=tuple(totals)),
            TableBlock(
                title="Pagos y anticipos imputados",
                columns=(Column("Fecha", "date"), Column("Tipo"), Column("Monto", "money")),
                rows=tuple((a.movement.date, a.movement.get_kind_display(), a.amount) for a in payments),
            ) if payments else None,
            notes_block(payroll.notes, title="Observaciones"),
            SignaturesBlock(roles=("Firma del empleador", "Firma del trabajador")),
        ),
    )


# ── Movimiento con empleado (pago, anticipo, préstamo) ───────────────────────

def printable_employee_movements() -> QuerySet[EmployeeMovement]:
    installments = LoanInstallment.objects.order_by("number")
    return EmployeeMovement.objects.select_related("employee__contact").prefetch_related(
        Prefetch("installments", queryset=installments)
    )


def build_employee_movement(movement: EmployeeMovement) -> PrintDocument:
    installments = list(movement.installments.all())
    is_loan = movement.kind == EmployeeMovement.Kind.LOAN
    context = [ContextField("Tipo", movement.get_kind_display()), ContextField("Fecha", movement.date, "date")]
    if is_loan and movement.installments_count:
        context.append(ContextField("Cuotas", str(movement.installments_count)))
    if is_loan and movement.rate:
        context.append(ContextField("Tasa", f"{movement.rate * 100:.2f} % {movement.get_rate_period_display().lower()}"))
    return PrintDocument(
        doc_type=f"Comprobante de {movement.get_kind_display().lower()}",
        number=movement.display_id,
        date=movement.date,
        status=movement.get_status_display(),
        watermark=watermark(movement.status),
        filename=f"{movement.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(_employee_party(movement.employee),)),
            AmountBlock(amount=movement.amount),
            ContextBlock(fields=tuple(context)),
            TableBlock(
                title="Plan de cuotas",
                columns=(
                    Column("N°"),
                    Column("Período"),
                    Column("Capital", "money"),
                    Column("Interés", "money"),
                    Column("Cuota", "money"),
                ),
                rows=tuple(
                    (str(i.number), f"{i.month:02d}/{i.year}", i.principal, i.interest, i.amount) for i in installments
                ),
            ) if installments else None,
            notes_block(movement.notes),
            SignaturesBlock(roles=("Entregado por", "Recibí conforme")),
        ),
    )


PrintableRegistry.register("hr.payroll", queryset=printable_payrolls, build=build_payroll)
PrintableRegistry.register("hr.employeemovement", queryset=printable_employee_movements, build=build_employee_movement)
