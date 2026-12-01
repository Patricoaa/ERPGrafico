"""Documentos imprimibles de contabilidad (ADR-0169 §2–§3): asiento y libro mayor.

El libro mayor depende del rango que eligió el usuario: lo recibe por `?start_date=&end_date=`.
"""

from __future__ import annotations

from collections.abc import Mapping
from datetime import date
from decimal import Decimal

from django.db.models import Prefetch, QuerySet
from django.utils import timezone
from django.utils.dateparse import parse_date

from core.documents.output import (
    Cell,
    Column,
    ContextBlock,
    ContextField,
    Indicator,
    IndicatorsBlock,
    NotesBlock,
    PrintableParamsError,
    PrintableRegistry,
    PrintDocument,
    SignaturesBlock,
    TableBlock,
    TotalRow,
    TotalsBlock,
    blocks,
    watermark,
)
from core.documents.output.formatting import format_date

from .models import Account, JournalEntry, JournalItem
from .selectors import DEFAULT_LEDGER_LIMIT, get_account_ledger

AMOUNT_COLUMNS = (Column("Debe", "money"), Column("Haber", "money"))


# ── Asiento contable ─────────────────────────────────────────────────────────

def printable_journal_entries() -> QuerySet[JournalEntry]:
    items = JournalItem.objects.select_related("account", "partner").order_by("id")
    return JournalEntry.objects.select_related("reversal_of", "accounting_period", "source_content_type").prefetch_related(
        Prefetch("items", queryset=items)
    )


def _origin(entry: JournalEntry) -> str:
    info = entry.source_info
    return info["display"] if info else ("Manual" if entry.is_manual else "—")


def build_journal_entry(entry: JournalEntry) -> PrintDocument:
    items = list(entry.items.all())
    total_debit = sum((item.debit for item in items), Decimal(0))
    total_credit = sum((item.credit for item in items), Decimal(0))
    rows = tuple(
        (
            Cell(item.account.name, item.account.code),
            Cell(item.label or "", item.partner.name if item.partner else item.partner_name or ""),
            item.debit or None,
            item.credit or None,
        )
        for item in items
    )
    return PrintDocument(
        doc_type="Asiento contable",
        number=entry.display_id,
        date=entry.date,
        status=entry.get_status_display(),
        watermark=watermark(entry.status),
        filename=f"{entry.display_id}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Fecha", entry.date, "date"),
                    ContextField("Referencia", entry.reference or "—"),
                    ContextField("Origen", _origin(entry)),
                    ContextField("Reversa de", entry.reversal_of.display_id) if entry.reversal_of_id else ContextField("Tipo", "Manual" if entry.is_manual else "Automático"),
                )
            ),
            NotesBlock(text=entry.description, title="Glosa") if entry.description else None,
            TableBlock(title="Partidas", columns=(Column("Cuenta"), Column("Detalle"), *AMOUNT_COLUMNS), rows=rows),
            TotalsBlock(rows=(TotalRow("Total debe", total_debit), TotalRow("Total haber", total_credit, grand=True))),
            SignaturesBlock(roles=("Preparado por", "Revisado por")),
        ),
    )


# ── Libro mayor de una cuenta ────────────────────────────────────────────────

def printable_accounts() -> QuerySet[Account]:
    return Account.objects.all()


def ledger_params(query: Mapping[str, str]) -> dict[str, date | None]:
    """`start_date` / `end_date` (aaaa-mm-dd), ambos opcionales; desde ≤ hasta."""
    parsed: dict[str, date | None] = {}
    for key in ("start_date", "end_date"):
        raw = query.get(key) or ""
        value = parse_date(raw) if raw else None
        if raw and value is None:
            raise PrintableParamsError(f"{key} inválido: {raw}")
        parsed[key] = value
    if parsed["start_date"] and parsed["end_date"] and parsed["start_date"] > parsed["end_date"]:
        raise PrintableParamsError("La fecha inicial es posterior a la final.")
    return parsed


def _period(start: date | None, end: date | None) -> str:
    if start and end:
        return f"{format_date(start)} al {format_date(end)}"
    if start:
        return f"Desde {format_date(start)}"
    if end:
        return f"Hasta {format_date(end)}"
    return "Todo el historial"


def build_ledger(account: Account, *, start_date: date | None = None, end_date: date | None = None) -> PrintDocument:
    ledger = get_account_ledger(
        account=account,
        start_date=start_date.isoformat() if start_date else None,
        end_date=end_date.isoformat() if end_date else None,
        with_source=False,
    )
    rows = tuple(
        (
            m["date"],
            Cell(m["description"] or m["label"] or "—", " · ".join(p for p in (m["reference"], m["partner"]) if p)),
            Decimal(str(m["debit"])) or None,
            Decimal(str(m["credit"])) or None,
            Decimal(str(m["balance"])),
        )
        for m in ledger["movements"]
    )
    truncated = (
        NotesBlock(
            text=f"Se muestran los primeros {DEFAULT_LEDGER_LIMIT} movimientos del período. Acote el rango para ver el resto.",
            title="Período truncado",
        )
        if ledger["truncated"]
        else None
    )
    number = f"{account.code} {account.name}".strip()
    return PrintDocument(
        doc_type="Libro mayor",
        number=account.code or str(account.pk),
        date=end_date or timezone.localdate(),
        status="",
        filename=f"libro-mayor-{account.code or account.pk}.pdf",
        blocks=blocks(
            ContextBlock(
                fields=(
                    ContextField("Cuenta", number),
                    ContextField("Tipo", account.get_account_type_display()),
                    ContextField("Período", _period(start_date, end_date)),
                )
            ),
            IndicatorsBlock(
                items=(
                    Indicator("Saldo inicial", Decimal(str(ledger["opening_balance"]))),
                    Indicator("Debe del período", Decimal(str(ledger["period_debit"]))),
                    Indicator("Haber del período", Decimal(str(ledger["period_credit"]))),
                    Indicator("Saldo final", Decimal(str(ledger["closing_balance"]))),
                )
            ),
            TableBlock(
                title="Movimientos",
                columns=(Column("Fecha", "date"), Column("Glosa"), *AMOUNT_COLUMNS, Column("Saldo", "money")),
                rows=rows,
            ),
            truncated,
        ),
    )


PrintableRegistry.register("accounting.journalentry", queryset=printable_journal_entries, build=build_journal_entry)
PrintableRegistry.register("accounting.account", queryset=printable_accounts, build=build_ledger, params=ledger_params)
