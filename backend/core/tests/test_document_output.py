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

    queries()  # la primera lectura crea y cachea los singletons de configuración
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
    response = api_client.get(_url("treasury.bankstatement", 1))  # imprimible desde la fase 4

    assert response.status_code == 404
    assert "no es imprimible" in response.json()["detail"]


@pytest.mark.django_db
def test_pdf_endpoint_missing_document(api_client, sale_order_with_lines):
    response = api_client.get(_url("sales.saleorder", sale_order_with_lines.pk + 999))

    assert response.status_code == 404


# ── plantillas y configuración (fase 2) ──────────────────────────────────────

@pytest.mark.django_db
@pytest.mark.parametrize("template", ["sobria", "corporativa", "clasica", "tecnica"])
def test_every_template_renders_the_same_structure(template):
    from core.documents.output.renderer import render_pdf
    from core.documents.output.sample import sample_document

    settings = DocumentSettings(template=template)
    company = CompanySettings.get_solo()
    html = render_html(sample_document(), company=company, settings=settings)

    assert f'class="tpl-{template}"' in html
    for block in ("block-parties", "block-context", "block-table", "block-totals"):
        assert block in html
    assert render_pdf(sample_document(), company=company, settings=settings).startswith(b"%PDF")


def test_brand_color_never_reaches_css_unvalidated():
    from types import SimpleNamespace

    from core.documents.output.renderer import DEFAULT_BRAND_COLOR, brand_color

    assert brand_color(SimpleNamespace(brand_color="#0F766E")) == "#0F766E"
    assert brand_color(SimpleNamespace(brand_color="red; } body { display:none")) == DEFAULT_BRAND_COLOR
    assert brand_color(SimpleNamespace(brand_color="")) == DEFAULT_BRAND_COLOR


def test_light_brand_color_gets_dark_ink_and_darker_text():
    from core.documents.output.renderer import brand_palette

    yellow = brand_palette("#facc15")
    assert yellow["ink"] == "#18181b"
    assert yellow["text"] != "#facc15"
    navy = brand_palette("#1e3a8a")
    assert navy["ink"] == "#ffffff"
    assert navy["text"] == "#1e3a8a"


@pytest.mark.django_db
def test_corporativa_uses_company_brand_color(sale_order_with_lines):
    company = CompanySettings.get_solo()
    company.brand_color = "#0f766e"
    company.save()

    doc = build_document("sales.saleorder", sale_order_with_lines.pk)
    html = render_html(doc, company=CompanySettings.get_solo(), settings=DocumentSettings(template="corporativa"))

    assert "--brand: #0f766e;" in html


SETTINGS_URL = "/api/core/document-settings/current/"
PREVIEW_URL = "/api/core/document-settings/preview/"


@pytest.mark.django_db
def test_document_settings_get_and_patch(api_client):
    assert api_client.get(SETTINGS_URL).json() == {
        "template": "sobria", "paper_size": "letter", "footer_text": "",
        "sale_order_terms": "", "purchase_order_terms": "", "work_order_terms": "",
    }

    response = api_client.patch(SETTINGS_URL, {"template": "clasica", "paper_size": "a4"}, format="json")

    assert response.status_code == 200
    assert DocumentSettings.get_solo().template == "clasica"
    assert DocumentSettings.get_solo().paper_size == "a4"


@pytest.mark.django_db
def test_document_settings_rejects_unknown_template(api_client):
    response = api_client.patch(SETTINGS_URL, {"template": "barroca"}, format="json")

    assert response.status_code == 400


@pytest.mark.django_db
def test_document_settings_write_requires_manage():
    from core.tests.rbac_factories import make_user

    client = APIClient()
    client.force_authenticate(make_user("lector", "core.view_documentsettings"))

    assert client.get(SETTINGS_URL).status_code == 200
    assert client.patch(SETTINGS_URL, {"template": "tecnica"}, format="json").status_code == 403
    assert client.post(PREVIEW_URL, {"template": "tecnica"}, format="json").status_code == 403


@pytest.mark.django_db
def test_preview_renders_unsaved_values(api_client):
    response = api_client.post(
        PREVIEW_URL, {"template": "corporativa", "paper_size": "legal", "brand_color": "#be123c"}, format="json"
    )

    assert response.status_code == 200
    assert response["Content-Type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")
    assert DocumentSettings.get_solo().template == "sobria"  # no se guardó nada
    assert CompanySettings.get_solo().brand_color == ""


@pytest.mark.django_db
def test_preview_rejects_invalid_brand_color(api_client):
    response = api_client.post(PREVIEW_URL, {"template": "corporativa", "brand_color": "rojo"}, format="json")

    assert response.status_code == 400
