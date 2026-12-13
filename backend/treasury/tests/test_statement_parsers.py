import io
from datetime import date
from decimal import Decimal

from openpyxl import Workbook

from treasury.parsers import GenericCSVParser, GenericExcelParser

COLUMNS = {"date": 0, "description": 1, "debit": 2, "credit": 3, "balance": 4}
ROWS = [
    ["Fecha", "Descripción", "Cargos", "Abonos", "Saldo"],
    ["30/12", "SALDO INICIAL", None, None, 1000],
    ["05/01", "Compra", 100, None, None],
    ["06/01", "Abono", None, 500, 1400],
    ["07/01", "Pago", 50, None, None],
    ["5 ene", "Fecha rara", 1, None, None],
    ["30/01", "SALDO FINAL", None, None, 1350],
]


def excel_file():
    workbook = Workbook()
    for row in ROWS:
        workbook.active.append(row)
    buffer = io.BytesIO()
    workbook.save(buffer)
    buffer.name = "cartola.xlsx"
    return buffer


def assert_statement(result):
    lines = result["lines"]
    assert [line["transaction_date"] for line in lines] == [
        date(2026, 1, 5),
        date(2026, 1, 6),
        date(2026, 1, 7),
    ]
    assert [line["balance"] for line in lines] == [Decimal(900), Decimal(1400), Decimal(1350)]
    assert result["opening_balance"] == Decimal(1000)
    assert result["closing_balance"] == Decimal(1350)
    assert [row["row"] for row in result["metadata"]["skipped_rows"]] == [6]


def test_excel_statement_with_yearless_dates():
    parser = GenericExcelParser({"columns": COLUMNS, "period_end": date(2026, 1, 31)})

    assert_statement(parser.parse(excel_file()))


def test_csv_statement_with_yearless_dates():
    content = "\n".join(",".join("" if v is None else str(v) for v in row) for row in ROWS)
    parser = GenericCSVParser({"columns": COLUMNS, "period_end": date(2026, 1, 31)})

    assert_statement(parser.parse(io.BytesIO(content.encode())))


def test_yearless_date_after_period_end_belongs_to_previous_year():
    parser = GenericCSVParser({"period_end": date(2026, 1, 31)})

    assert parser.normalize_date("30/12") == date(2025, 12, 30)
    assert parser.normalize_date("05-01") == date(2026, 1, 5)
    assert parser.normalize_date("31/02") is None
