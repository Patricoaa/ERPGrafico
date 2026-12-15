"""Tipos documentales de impuestos (ADR-0080, contrato document-relations.md)."""

from core.documents import DocumentType, DocumentTypeRegistry

DocumentTypeRegistry.register(
    DocumentType(label="tax.fiscalmatch", date_field="issue_date", amount_field="erp_amount")
)
