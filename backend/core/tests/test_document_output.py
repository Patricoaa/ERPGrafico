"""Salida documental (ADR-0169): formato, renderer, builder de la OV y endpoint único de PDF."""

from datetime import date
from decimal import Decimal

import pytest
from django.contrib.auth import get_user_model
from django.db import connection
from django.test.utils import CaptureQueriesContext
from rest_framework.test import APIClient

from core.documents.output import PrintableRegistry, build_document
from core.documents.output.formatting import format_date, format_money, format_quantity
from core.documents.output.renderer import render_html
from core.models import CompanySettings, DocumentSettings

User = get_user_model()


def _url(label: str, pk: int) -> str:
    return f"/api/core/documents/{label}/{pk}/pdf/"


# ── formato ──────────────────────────────────────────────────────────────────

@pytest.mark.parametrize(
    ("value", "expected"),
    [(Decimal("491470"), "$491.470"), (Decimal("0"), "$0"), (Decimal("-1200"), "−$1.200"), (Decimal("99.5"), "$100")],
)
def test_format_money_clp(value, expected):
    assert format_money(value) == expected


@pytest.mark.parametrize(
    ("value", "expected"),
    [(Decimal("1000.00"), "1.000"), (Decimal("2.50"), "2,5"), (Decimal("1234.125"), "1.234,125"), (Decimal("0"), "0")],
)
def test_format_quantity_es_cl(value, expected):
    assert format_quantity(value) == expected


def test_format_date_plain():
    assert format_date(date(2026, 11, 30)) == "30/11/2026"


# ── registro y builder ───────────────────────────────────────────────────────

def test_sale_order_is_printable():
    assert "sales.saleorder" in PrintableRegistry.labels()


@pytest.mark.django_db
def test_sale_order_build_has_commercial_blocks(sale_order_with_lines):
    doc = build_document("sales.saleorder", sale_order_with_lines.pk)

    assert doc.doc_type == "Orden de venta"
    assert doc.number == sale_order_with_lines.display_id
    assert doc.scan_code == f"ERPOV{sale_order_with_lines.pk}"
    assert [block.kind for block in doc.blocks] == ["parties", "context", "table", "totals"]
    table = doc.blocks[2]
    assert len(table.rows) == 2
    # El neto por línea suma exactamente el neto del documento (allocate_line_nets).
    assert sum(row[3] for row in table.rows) == sale_order_with_lines.total_net


@pytest.mark.django_db
def test_sale_order_build_query_count_does_not_grow_with_lines(sale_order_with_lines, product, uom):
    from sales.models import SaleLine

    def queries() -> int:
        with CaptureQueriesContext(connection) as ctx:
            build_document("sales.saleorder", sale_order_with_lines.pk)
        return len(ctx.captured_queries)

    baseline = queries()
    for i in range(4):
        SaleLine.objects.create(
            order=sale_order_with_lines, product=product, description=f"Extra {i}",
            quantity=Decimal("1"), unit_price=Decimal("100"), uom=uom,
        )
    assert queries() == baseline


@pytest.mark.django_db
def test_draft_sale_order_prints_as_sale_order_with_watermark(sale_order_with_lines):
    sale_order_with_lines.status = "DRAFT"
    sale_order_with_lines.save(update_fields=["status"])

    doc = build_document("sales.saleorder", sale_order_with_lines.pk)
    html = render_html(doc, company=CompanySettings.get_solo(), settings=DocumentSettings.get_solo())

    assert "Orden de venta" in html
    assert "Cotización" not in html
    assert 'class="watermark">BORRADOR<' in html


@pytest.mark.django_db
def test_frame_uses_company_and_document_settings(sale_order_with_lines):
    company = CompanySettings.get_solo()
    company.name = "Gráfica Andes SpA"
    company.tax_id = "76.543.210-K"
    company.save()
    settings = DocumentSettings.get_solo()
    settings.footer_text = "Transferencias: Banco Estado"
    settings.paper_size = DocumentSettings.PaperSize.A4
    settings.save()

    doc = build_document("sales.saleorder", sale_order_with_lines.pk)
    html = render_html(doc, company=CompanySettings.get_solo(), settings=DocumentSettings.get_solo())

    assert "Gráfica Andes SpA" in html
    assert "RUT 76.543.210-K" in html
    assert "Transferencias: Banco Estado" in html
    assert "size: A4;" in html
    assert 'class="tpl-sobria"' in html


# ── endpoint ─────────────────────────────────────────────────────────────────

@pytest.mark.django_db
def test_pdf_endpoint_returns_inline_pdf(api_client, sale_order_with_lines):
    response = api_client.get(_url("sales.saleorder", sale_order_with_lines.pk))

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    assert response["Content-Disposition"] == f'inline; filename="{sale_order_with_lines.display_id}.pdf"'
    assert response.content.startswith(b"%PDF")


@pytest.mark.django_db
def test_pdf_endpoint_download_is_attachment(api_client, sale_order_with_lines):
    response = api_client.get(_url("sales.saleorder", sale_order_with_lines.pk), {"download": "1"})

    assert response.status_code == 200
    assert response["Content-Disposition"].startswith("attachment;")


@pytest.mark.django_db
def test_pdf_endpoint_requires_auth(sale_order_with_lines):
    response = APIClient().get(_url("sales.saleorder", sale_order_with_lines.pk))

    assert response.status_code == 401


@pytest.mark.django_db
def test_pdf_endpoint_requires_view_permission(sale_order_with_lines):
    client = APIClient()
    client.force_authenticate(User.objects.create_user("sinpermiso", password="x"))

    response = client.get(_url("sales.saleorder", sale_order_with_lines.pk))

    assert response.status_code == 403


@pytest.mark.django_db
def test_pdf_endpoint_rejects_non_printable_label(api_client, sale_order_with_lines):
    response = api_client.get(_url("sales.saledelivery", 1))

    assert response.status_code == 404
    assert "no es imprimible" in response.json()["detail"]


@pytest.mark.django_db
def test_pdf_endpoint_missing_document(api_client, sale_order_with_lines):
    response = api_client.get(_url("sales.saleorder", sale_order_with_lines.pk + 999))

    assert response.status_code == 404
