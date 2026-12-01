"""Salida documental (ADR-0169): marco común, bloques, plantillas y PDF con WeasyPrint."""

from .blocks import (
    Block,
    Cell,
    Column,
    ContextBlock,
    ContextField,
    NotesBlock,
    PartiesBlock,
    Party,
    PrintDocument,
    SignaturesBlock,
    TableBlock,
    TableSection,
    TotalRow,
    TotalsBlock,
)
from .registry import PrintableRegistry
from .service import RenderedDocument, build_document, render_document_pdf, render_preview_pdf

__all__ = [
    "Block",
    "Cell",
    "Column",
    "ContextBlock",
    "ContextField",
    "NotesBlock",
    "PartiesBlock",
    "Party",
    "PrintDocument",
    "PrintableRegistry",
    "RenderedDocument",
    "SignaturesBlock",
    "TableBlock",
    "TableSection",
    "TotalRow",
    "TotalsBlock",
    "build_document",
    "render_document_pdf",
    "render_preview_pdf",
]
