"""Documentos imprimibles de tesorería (ADR-0169 §2–§3).

Comprobantes de monto (movimiento, cheque, lote de terminal) e informes de período (cartola e
informe POS X/Z). El informe POS reemplaza a `pos_report_pdf.py`; su versión de caja en 80mm
sigue saliendo del navegador (`POSReport`).
"""

from __future__ import annotations

from decimal import Decimal

from django.db.models import Prefetch, QuerySet
from django.utils import timezone

from core.documents.output import (
    AmountBlock,
    Cell,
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
from core.prefix_registry import EntityPrefix

from .models import (
    BankStatement,
    BankStatementLine,
    Check,
    POSSession,
    TerminalBatch,
    TreasuryMovement,
)

DOCUMENT_KINDS = (
    ("invoice", "Documento tributario"),
    ("sale_order", "Orden de venta"),
    ("purchase_order", "Orden de compra"),
    ("payroll", "Liquidación de sueldo"),
)


def _account_name(account) -> str:
    return account.name if account else "—"


def _imputed_documents(item) -> TableBlock | None:
    """Documentos a los que se imputa el monto (comprobantes)."""
    rows = tuple(
        (doc.display_id, kind)
        for attr, kind in DOCUMENT_KINDS
        if (doc := getattr(item, attr, None)) is not None
    )
    if not rows:
        return None
    return TableBlock(title="Documentos imputados", columns=(Column("Documento"), Column("Tipo")), rows=rows)


# ── Movimiento de tesorería (pago / cobro / traspaso) ────────────────────────

MOVEMENT_TITLES = {
    TreasuryMovement.Type.INBOUND: ("Comprobante de cobro", "Recibido de"),
    TreasuryMovement.Type.OUTBOUND: ("Comprobante de pago", "Pagado a"),
    TreasuryMovement.Type.TRANSFER: ("Comprobante de traspaso", ""),
}


def printable_movements() -> QuerySet[TreasuryMovement]:
    return TreasuryMovement.objects.select_related(
        "contact", "from_account", "to_account", "payment_method_new", "invoice", "sale_order",
        "purchase_order", "payroll__employee__contact",
    )


def _movement_party(movement: TreasuryMovement, title: str) -> Party | None:
    if not title:
        return None
    if movement.contact_id:
        return contact_party(title, movement.contact)
    if movement.payroll_id:
        return contact_party(title, movement.payroll.employee.contact)
    return None


def _movement_method(movement: TreasuryMovement) -> str:
    if movement.payment_method_new_id:
        return movement.payment_method_new.name
    return movement.get_payment_method_display() or "—"


def _movement_accounts(movement: TreasuryMovement) -> tuple[ContextField, ...]:
    if movement.movement_type == TreasuryMovement.Type.TRANSFER:
        return (
            ContextField("Desde", _account_name(movement.from_account)),
            ContextField("Hacia", _account_name(movement.to_account)),
        )
    return (ContextField("Cuenta", _account_name(movement.treasury_account)),)


def build_movement(movement: TreasuryMovement) -> PrintDocument:
    doc_type, party_title = MOVEMENT_TITLES.get(
        movement.movement_type, (f"Comprobante · {movement.get_movement_type_display()}", "Contraparte")
    )
    party = _movement_party(movement, party_title)
    reference = movement.transaction_number or movement.reference or "—"
    return PrintDocument(
        doc_type=doc_type,
        number=movement.display_id,
        date=movement.date,
        status=movement.get_status_display(),
        watermark=watermark(movement.status),
        filename=f"{movement.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(party,)) if party else None,
            AmountBlock(amount=movement.amount),
            ContextBlock(
                fields=(
                    ContextField("Fecha", movement.date, "date"),
                    ContextField("Medio de pago", _movement_method(movement)),
                    *_movement_accounts(movement),
                    ContextField("N° de transacción", reference),
                )[:4]
            ),
            _imputed_documents(movement),
            notes_block(movement.notes),
            SignaturesBlock(roles=("Entregado por", "Recibido por")),
        ),
    )


# ── Cheque ───────────────────────────────────────────────────────────────────

def printable_checks() -> QuerySet[Check]:
    return Check.objects.select_related("bank", "counterparty", "invoice", "sale_order")


def build_check(check: Check) -> PrintDocument:
    received = check.direction == Check.Direction.RECEIVED
    if check.counterparty_id:
        party = contact_party("Girador" if received else "Beneficiario", check.counterparty)
    else:
        party = Party(title="Girador" if received else "Beneficiario", name=check.drawer_name or "—")
    return PrintDocument(
        doc_type="Comprobante de cheque recibido" if received else "Comprobante de cheque girado",
        number=check.display_id,
        date=check.issue_date,
        status=check.get_status_display(),
        watermark=watermark(check.status, draft=None, cancelled=Check.Status.VOIDED),
        filename=f"{check.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(party,)),
            AmountBlock(amount=check.amount),
            ContextBlock(
                fields=(
                    ContextField("Banco", check.bank.name if check.bank else "—"),
                    ContextField("N° de cheque", check.check_number or "—"),
                    ContextField("Emisión", check.issue_date, "date"),
                    ContextField("Vencimiento", check.due_date, "date"),
                )
            ),
            _imputed_documents(check),
            notes_block(check.notes),
            SignaturesBlock(roles=("Entregado por", "Recibido por")),
        ),
    )


# ── Lote de terminal de cobro ────────────────────────────────────────────────

def printable_terminal_batches() -> QuerySet[TerminalBatch]:
    payments = TreasuryMovement.objects.select_related("sale_order", "invoice").order_by("date", "id")
    return TerminalBatch.objects.select_related("provider", "payment_method").prefetch_related(
        Prefetch("payments", queryset=payments)
    )


def _sales_period(batch: TerminalBatch) -> str:
    from core.documents.output.formatting import format_date

    if batch.sales_date_end and batch.sales_date_end != batch.sales_date:
        return f"{format_date(batch.sales_date)} al {format_date(batch.sales_date_end)}"
    return format_date(batch.sales_date)


def build_terminal_batch(batch: TerminalBatch) -> PrintDocument:
    rows = tuple(
        (
            Cell(payment.display_id, (payment.sale_order or payment.invoice).display_id if (payment.sale_order_id or payment.invoice_id) else ""),
            payment.date,
            payment.amount,
        )
        for payment in batch.payments.all()
    )
    return PrintDocument(
        doc_type="Lote de terminal de cobro",
        number=batch.display_id,
        date=batch.settlement_date or batch.sales_date,
        status=batch.get_status_display(),
        filename=f"{batch.display_id}.pdf",
        blocks=blocks(
            PartiesBlock(parties=(Party(title="Proveedor", name=batch.provider.name if batch.provider else "—"),)),
            AmountBlock(amount=batch.net_amount, label="Monto neto liquidado"),
            ContextBlock(
                fields=(
                    ContextField("Ventas del", _sales_period(batch)),
                    ContextField("Liquidación", batch.settlement_date, "date"),
                    ContextField("Depósito", batch.deposit_date, "date"),
                    ContextField("Referencia", batch.terminal_reference or "—"),
                )
            ),
            TableBlock(
                title="Cobros del lote",
                columns=(Column("Cobro"), Column("Fecha", "date"), Column("Monto", "money")),
                rows=rows,
            ) if rows else None,
            TotalsBlock(
                rows=(
                    TotalRow("Venta bruta", batch.gross_amount),
                    TotalRow("Comisión neta", -(batch.commission_base or 0)),
                    TotalRow("IVA comisión", -(batch.commission_tax or 0)),
                    TotalRow("Neto liquidado", batch.net_amount, grand=True),
                )
            ),
            notes_block(batch.notes),
        ),
    )


# ── Cartola bancaria ─────────────────────────────────────────────────────────

def printable_bank_statements() -> QuerySet[BankStatement]:
    lines = BankStatementLine.objects.order_by("line_number", "id")
    return BankStatement.objects.select_related("treasury_account").prefetch_related(Prefetch("lines", queryset=lines))


def build_bank_statement(statement: BankStatement) -> PrintDocument:
    lines = list(statement.lines.all())
    rows = tuple(
        (
            line.transaction_date,
            Cell(line.description or "—", line.reference or ""),
            line.debit or None,
            line.credit or None,
            line.balance,
            line.get_reconciliation_status_display(),
        )
        for line in lines
    )
    total_debit = sum((line.debit or 0 for line in lines), Decimal(0))
    total_credit = sum((line.credit or 0 for line in lines), Decimal(0))
    return PrintDocument(
        doc_type="Cartola bancaria",
        number=statement.display_id,
        date=statement.statement_date,
        status=statement.get_status_display(),
        watermark=watermark(statement.status, draft=None),
        filename=f"{statement.display_id}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Cuenta", _account_name(statement.treasury_account)),
                    ContextField("Desde", statement.period_start, "date"),
                    ContextField("Hasta", statement.period_end, "date"),
                    ContextField("Líneas", str(len(lines))),
                )
            ),
            IndicatorsBlock(
                items=(
                    Indicator("Saldo inicial", statement.opening_balance),
                    Indicator("Cargos", total_debit),
                    Indicator("Abonos", total_credit),
                    Indicator("Saldo final", statement.closing_balance),
                )
            ),
            TableBlock(
                title="Movimientos",
                columns=(
                    Column("Fecha", "date"),
                    Column("Descripción"),
                    Column("Cargo", "money"),
                    Column("Abono", "money"),
                    Column("Saldo", "money"),
                    Column("Conciliación"),
                ),
                rows=rows,
            ),
            notes_block(statement.notes),
        ),
    )


# ── Informe POS X/Z ──────────────────────────────────────────────────────────

def printable_pos_sessions() -> QuerySet[POSSession]:
    return POSSession.objects.select_related("terminal", "user", "closed_by", "treasury_account", "audit")


PAYMENT_METHODS = (
    ("total_cash_sales", "Efectivo"),
    ("total_card_manual_sales", "Tarjeta"),
    ("total_card_terminal_sales", "Tarjeta (terminal de cobro)"),
    ("total_transfer_sales", "Transferencia"),
    ("total_credit_sales", "Crédito"),
    ("total_check_sales", "Cheque"),
)


def _cash_rows(summary: dict) -> tuple[tuple, ...]:
    breakdown = summary.get("cash_breakdown") or {}
    rows: list[tuple] = [("Fondo inicial", summary.get("opening_balance", 0))]
    rows.append(("(+) Efectivo de ventas", breakdown.get("cash_sales", summary.get("total_cash_sales", 0))))
    optional = (
        ("(−) Devoluciones en efectivo", -Decimal(str(breakdown.get("cash_refunds") or 0))),
        ("(+) Depósitos manuales", summary.get("total_manual_inflow") or 0),
        ("(−) Retiros y gastos", -Decimal(str(summary.get("total_manual_outflow") or 0))),
        ("(+) Ingresos fuera de la sesión", breakdown.get("external_inflow") or 0),
        ("(−) Egresos fuera de la sesión", -Decimal(str(breakdown.get("external_outflow") or 0))),
        ("(±) Anulaciones", breakdown.get("annulments") or 0),
    )
    rows += [row for row in optional if row[1]]
    return tuple(rows)


def _sales_rows(summary: dict) -> tuple[tuple, ...]:
    values = dict(summary)
    values["total_card_manual_sales"] = (summary.get("total_card_sales") or 0) - (summary.get("total_card_terminal_sales") or 0)
    return tuple((label, values.get(key)) for key, label in PAYMENT_METHODS if values.get(key))


def _movement_rows(summary: dict) -> tuple[tuple, ...]:
    rows = []
    for mov in summary.get("out_of_session_movements") or []:
        prefix = "Anulación " if mov.get("event") == "ANNULMENT" else ""
        detail = " · ".join(part for part in (mov.get("document"), mov.get("created_by_name")) if part)
        sign = 1 if mov.get("direction") == "IN" else -1
        rows.append((Cell(f"{prefix}{mov.get('display_id', '')}", detail), sign * Decimal(str(mov.get("amount") or 0)), mov.get("reason") or mov.get("notes") or ""))
    for mov in summary.get("manual_movements") or []:
        label = (mov.get("movement_type_display") or mov.get("movement_type") or "").capitalize()
        rows.append((label, mov.get("amount"), mov.get("notes") or ""))
    return tuple(rows)


def build_pos_session(session: POSSession) -> PrintDocument:
    from .selectors import POSSelector

    summary = POSSelector.get_summary(session)
    closing = session.status != POSSession.Status.OPEN
    audit = getattr(session, "audit", None) if closing else None
    cashier = (session.user.get_full_name() or session.user.username) if session.user else "—"
    number = f"{EntityPrefix.POS_SESSION}-{session.pk}"
    documents = [("Órdenes de venta", summary.get("sale_order_count") or 0)]
    documents += [((item.get("dte_type") or "").capitalize(), item.get("count") or 0) for item in summary.get("dte_breakdown") or []]
    movement_rows = _movement_rows(summary)
    sales_rows = _sales_rows(summary)
    return PrintDocument(
        doc_type="Informe de cierre (Z)" if closing else "Informe parcial (X)",
        number=number,
        date=session.closed_at or timezone.now(),
        status=session.get_status_display(),
        filename=f"informe-pos-{'Z' if closing else 'X'}-{number}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Caja", session.terminal.name if session.terminal else "—"),
                    ContextField("Cajero", cashier),
                    ContextField("Apertura", session.opened_at, "datetime"),
                    ContextField("Cierre", session.closed_at, "datetime") if session.closed_at else ContextField("Cierre", "Abierta"),
                )
            ),
            IndicatorsBlock(
                items=(
                    Indicator("Total ventas", summary.get("total_sales") or 0),
                    Indicator("Órdenes", summary.get("sale_order_count") or 0, "quantity"),
                    Indicator("Efectivo esperado", summary.get("expected_cash") or 0),
                    *((Indicator("Diferencia de arqueo", audit.difference),) if audit else ()),
                )
            ),
            TableBlock(
                title="Control de caja",
                columns=(Column("Concepto"), Column("Monto", "money")),
                rows=_cash_rows(summary) + (("Efectivo esperado", summary.get("expected_cash") or 0),),
            ),
            TableBlock(
                title="Ventas",
                columns=(Column("Concepto"), Column("Monto", "money")),
                sections=(
                    TableSection("Por medio de pago", rows=sales_rows, subtotal=("Total ventas", summary.get("total_sales") or 0)),
                ),
            ) if sales_rows else None,
            TableBlock(
                title="Documentos emitidos",
                columns=(Column("Documento"), Column("Cantidad", "quantity")),
                rows=tuple(documents),
            ) if summary.get("sale_order_count") else None,
            TableBlock(
                title="Movimientos de caja",
                columns=(Column("Movimiento"), Column("Monto", "money"), Column("Motivo")),
                rows=movement_rows,
            ) if movement_rows else None,
            TableBlock(
                title="Arqueo",
                columns=(Column("Concepto"), Column("Monto", "money")),
                rows=(
                    ("Monto esperado", audit.expected_amount),
                    ("Monto contado", audit.actual_amount),
                    ("Diferencia", audit.difference),
                ),
            ) if audit else None,
            notes_block(session.notes),
            SignaturesBlock(roles=("Cajero", "Supervisor")) if closing else None,
        ),
    )


PrintableRegistry.register("treasury.treasurymovement", queryset=printable_movements, build=build_movement)
PrintableRegistry.register("treasury.check", queryset=printable_checks, build=build_check)
PrintableRegistry.register("treasury.terminalbatch", queryset=printable_terminal_batches, build=build_terminal_batch)
PrintableRegistry.register("treasury.bankstatement", queryset=printable_bank_statements, build=build_bank_statement)
PrintableRegistry.register("treasury.possession", queryset=printable_pos_sessions, build=build_pos_session)
