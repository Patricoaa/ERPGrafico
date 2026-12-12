"""`PrintDocument` + configuración → HTML del marco → PDF con WeasyPrint (ADR-0169 §2–§4).

El marco (`documents/frame.html`) es igual para todos los documentos; cada bloque tiene su plantilla
en `documents/blocks/{kind}.html` y la plantilla elegida solo aporta estilos (`documents/css/{id}.css`).
Las plantillas reciben valores ya formateados: no formatean ni consultan nada.
"""

from __future__ import annotations

import base64
import logging
import mimetypes
import re
from pathlib import Path
from typing import Any

from django.template.loader import render_to_string
from django.utils import timezone

from .blocks import (
    AmountBlock,
    Block,
    ContextBlock,
    IndicatorsBlock,
    NotesBlock,
    PartiesBlock,
    PrintDocument,
    SignaturesBlock,
    SpecificationsBlock,
    TableBlock,
    TermsBlock,
    TotalsBlock,
)
from .formatting import amount_in_words, format_cell, format_date, format_money, format_value

logger = logging.getLogger(__name__)

FONTS_DIR = Path(__file__).resolve().parent / "fonts"
PAGE_SIZES = {"letter": "letter", "a4": "A4", "legal": "216mm 330mm"}
TEMPLATES = ("sobria", "corporativa", "clasica", "tecnica")
DEFAULT_BRAND_COLOR = "#1d4ed8"  # azul de la plantilla Corporativa si la empresa no definió color
_HEX_COLOR = re.compile(r"^#[0-9A-Fa-f]{6}$")


def brand_color(company) -> str:
    """Color de marca validado: entra en el CSS, así que nunca se interpola un valor libre."""
    value = getattr(company, "brand_color", "") or ""
    return value if _HEX_COLOR.match(value) else DEFAULT_BRAND_COLOR


def brand_palette(color: str) -> dict[str, str]:
    """Color de marca + un tinte claro para filas y un color de texto legible encima (blanco o tinta)."""
    r, g, b = (int(color[i : i + 2], 16) for i in (1, 3, 5))
    tint = "#" + "".join(f"{round(c + (255 - c) * 0.9):02x}" for c in (r, g, b))
    luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    light = luminance > 0.6
    # Texto con el color de marca sobre blanco: un color claro (amarillo) se oscurece para leerse.
    text = "#" + "".join(f"{round(c * 0.5):02x}" for c in (r, g, b)) if light else color
    return {"color": color, "tint": tint, "ink": "#18181b" if light else "#ffffff", "text": text}


def _logo_data_uri(company) -> str | None:
    """Logo embebido como data URI: no depende de que WeasyPrint alcance el storage por HTTP."""
    logo = getattr(company, "logo", None)
    if not logo:
        return None
    try:
        with logo.open("rb") as fh:
            data = fh.read()
    except Exception:  # storage caído o archivo borrado: el documento sale sin logo
        logger.warning("No se pudo leer el logo de la empresa para el PDF", exc_info=True)
        return None
    mime = mimetypes.guess_type(logo.name)[0] or "image/png"
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def _company_context(company) -> dict[str, Any]:
    details = [f"RUT {company.tax_id}" if company.tax_id else "", company.business_activity]
    contact = [company.phone, company.email, company.website]
    return {
        "name": company.trade_name or company.name,
        "legal_name": company.name
        if company.trade_name and company.trade_name != company.name
        else "",
        "details": " · ".join(part for part in details if part),
        "address": company.address,
        "contact": " · ".join(part for part in contact if part),
        "logo": _logo_data_uri(company),
        "initials": "".join(
            word[0] for word in (company.trade_name or company.name or "").split()[:2]
        ).upper(),
    }


def _table_context(block: TableBlock) -> dict[str, Any]:
    kinds = [column.value_kind for column in block.columns]

    def row(cells) -> list[dict[str, str]]:
        return [
            dict(zip(("text", "detail"), format_cell(cell, kind), strict=True), align=column.align)
            for cell, kind, column in zip(cells, kinds, block.columns, strict=True)
        ]

    return {
        "title": block.title,
        "columns": [{"header": c.header, "align": c.align} for c in block.columns],
        "rows": [row(r) for r in block.rows],
        "sections": [
            {
                "title": s.title,
                "rows": [row(r) for r in s.rows],
                "subtotal": row(s.subtotal) if s.subtotal else None,
            }
            for s in block.sections
        ],
    }


def _block_context(block: Block) -> dict[str, Any]:
    if isinstance(block, PartiesBlock):
        return {
            "parties": [
                {"title": p.title, "name": p.name, "lines": [line for line in p.lines if line]}
                for p in block.parties
            ]
        }
    if isinstance(block, ContextBlock):
        return {
            "fields": [
                {"label": f.label, "value": format_value(f.value, f.value_kind)}
                for f in block.fields
            ]
        }
    if isinstance(block, TableBlock):
        return _table_context(block)
    if isinstance(block, IndicatorsBlock):
        return {
            "items": [
                {"label": i.label, "value": format_value(i.value, i.value_kind)}
                for i in block.items
            ]
        }
    if isinstance(block, AmountBlock):
        return {
            "label": block.label,
            "amount": format_money(block.amount),
            "words": amount_in_words(block.amount),
        }
    if isinstance(block, TotalsBlock):
        return {
            "rows": [
                {"label": r.label, "amount": format_money(r.amount), "grand": r.grand}
                for r in block.rows
            ]
        }
    if isinstance(block, (NotesBlock, TermsBlock)):
        return {"title": block.title, "text": block.text}
    if isinstance(block, SpecificationsBlock):
        return {
            "title": block.title,
            "specs": [{"label": s.label, "text": s.text} for s in block.specs if s.text],
        }
    if isinstance(block, SignaturesBlock):
        return {"roles": list(block.roles)}
    raise TypeError(f"Bloque desconocido: {type(block).__name__}")


def render_html(doc: PrintDocument, *, company, settings, generated_by: str = "") -> str:
    from core.scan_codes import document_code_data_uri

    template = settings.template if settings.template in TEMPLATES else TEMPLATES[0]
    context = {
        "doc": {
            "type": doc.doc_type,
            "number": doc.number,
            "date": format_date(doc.date),
            "status": doc.status,
            "watermark": doc.watermark,
            "footer_note": doc.footer_note,
            "scan_code_image": document_code_data_uri(doc.scan_code) if doc.scan_code else None,
        },
        "blocks": [
            {
                "kind": block.kind,
                "template": f"documents/blocks/{block.kind}.html",
                **_block_context(block),
            }
            for block in doc.blocks
        ],
        "company": _company_context(company),
        "footer_text": settings.footer_text,
        "generated": " · ".join(
            part for part in (format_date(timezone.now()), generated_by) if part
        ),
        "page_size": PAGE_SIZES.get(settings.paper_size, "letter"),
        "fonts_url": FONTS_DIR.as_uri(),
        "template_css": f"documents/css/{template}.css",
        "template_id": template,
        "brand": brand_palette(brand_color(company)),
    }
    return render_to_string("documents/frame.html", context)


def render_pdf(doc: PrintDocument, *, company, settings, generated_by: str = "") -> bytes:
    from weasyprint import HTML

    html = render_html(doc, company=company, settings=settings, generated_by=generated_by)
    return HTML(string=html, base_url=str(FONTS_DIR)).write_pdf()
