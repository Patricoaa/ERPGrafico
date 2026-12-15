"""Proveedores de relaciones documentales de contabilidad (ADR-0080, contrato document-relations.md)."""

from core.documents import DocumentType, DocumentTypeRegistry, Link, relation_provider

DocumentTypeRegistry.register(
    DocumentType(
        label="accounting.journalentry",
        amount_field=None,
        detail=lambda je: je.description or None,
    )
)


@relation_provider("accounting.journalentry")
def journal_entry_relations(entry):
    if entry.source_content_type_id and entry.source_object_id:
        model = entry.source_content_type.model_class()
        label = DocumentTypeRegistry.label_for(model) if model else entry.source_content_type.model
        # (label, id): si el origen ya no existe se reporta en `unresolved`.
        yield Link("posting", "incoming", "source_document", (label, entry.source_object_id))
    if entry.reversal_of_id:
        yield Link("correction", "outgoing", "reverses", entry.reversal_of)
    for reversal in entry.reversals.all():
        yield Link("correction", "incoming", "reversal", reversal)
    for move in entry.stock_moves.all():
        yield Link("posting", "incoming", "stock_move", move)
    for dist in entry.profit_distributions.all():
        yield Link("posting", "incoming", "profit_distribution", dist)
    for ptx in entry.partner_transactions.select_related("partner").all():
        yield Link("posting", "incoming", "partner_transaction", ptx, amount=ptx.amount)
        if ptx.partner_id:
            yield Link("association", "incoming", "partner", ptx.partner, is_dependency=False)


DocumentTypeRegistry.register(
    DocumentType(
        label="accounting.rcvdocument",
        date_field="issue_date",
        amount_field="total_amount",
        # ``status`` es el texto del SII, no un ciclo de vida.
        status_field=None,
    )
)
DocumentTypeRegistry.register(
    DocumentType(label="accounting.rcvimport", date_field="created_at", amount_field=None)
)


@relation_provider("accounting.rcvdocument")
def rcv_document_relations(document):
    if document.fiscal_match_id:
        yield Link(
            "reference", "outgoing", "fiscal_match", document.fiscal_match, is_dependency=False
        )
    first, last = document.first_import_id, document.last_import_id
    detail = "Primera y última" if first == last else "Primera"
    yield Link(
        "reference",
        "incoming",
        "import_run",
        document.first_import,
        is_dependency=False,
        detail=detail,
    )
    if last != first:
        yield Link(
            "reference",
            "incoming",
            "import_run",
            document.last_import,
            is_dependency=False,
            detail="Última",
        )
    if document.missing_since_import_id:
        yield Link(
            "reference",
            "incoming",
            "missing_import",
            document.missing_since_import,
            is_dependency=False,
        )
