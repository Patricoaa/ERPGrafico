"""Generación del PDF de un documento registrado (ADR-0169 §7). Lo usa el endpoint único."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

from .blocks import PrintDocument
from .registry import PrintableRegistry
from .renderer import render_pdf


@dataclass(frozen=True)
class RenderedDocument:
    content: bytes
    filename: str


def build_document(label: str, pk: int, query: Mapping[str, str] | None = None) -> PrintDocument | None:
    """`PrintDocument` del registro, o None si no existe. El label debe estar registrado.

    `query` solo se lee si el documento declara `params`; un valor inválido levanta
    `PrintableParamsError`.
    """
    printable = PrintableRegistry.get(label)
    if printable is None:
        raise LookupError(label)
    kwargs = printable.params(query or {}) if printable.params else {}
    obj = printable.queryset().filter(pk=pk).first()
    return printable.build(obj, **kwargs) if obj is not None else None


def render_document_pdf(label: str, pk: int, user, query: Mapping[str, str] | None = None) -> RenderedDocument | None:
    from core.models import CompanySettings, DocumentSettings

    doc = build_document(label, pk, query)
    if doc is None:
        return None
    generated_by = (user.get_full_name() or user.get_username()) if user else ""
    content = render_pdf(
        doc,
        company=CompanySettings.get_solo(),
        settings=DocumentSettings.get_solo(),
        generated_by=generated_by,
    )
    return RenderedDocument(content=content, filename=doc.filename)


def render_preview_pdf(settings, user, *, brand_color: str | None = None) -> bytes:
    """OV de ejemplo con una configuración sin guardar (vista previa de Empresa → Documentos)."""
    from copy import copy

    from core.models import CompanySettings

    from .sample import sample_document

    company = CompanySettings.get_solo()
    if brand_color is not None:
        company = copy(company)  # no tocar el singleton cacheado
        company.brand_color = brand_color
    generated_by = (user.get_full_name() or user.get_username()) if user else ""
    doc = sample_document(terms=getattr(settings, "sale_order_terms", ""))
    return render_pdf(doc, company=company, settings=settings, generated_by=generated_by)
