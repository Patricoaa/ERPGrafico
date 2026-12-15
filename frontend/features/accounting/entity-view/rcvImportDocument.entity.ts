import { defineEntity, type StatusValue } from "@/components/entity-view"
import type { BadgeIntent } from "@/lib/badge-resolvers"
import type { RcvImportDocument, RcvImportDocumentOutcome } from "../types/rcv"
import { formatRcvDteType } from "./rcvDocument.entity"

export const RCV_IMPORT_DOCUMENT_OUTCOME_LABELS: Record<RcvImportDocumentOutcome, string> = {
    CREATED: "Nuevo",
    UPDATED: "Actualizado",
    UNCHANGED: "Sin cambios",
    MISSING: "Faltante",
}

const OUTCOME_INTENTS: Record<RcvImportDocumentOutcome, BadgeIntent> = {
    CREATED: "success",
    UPDATED: "warning",
    UNCHANGED: "neutral",
    MISSING: "warning",
}

export function rcvImportDocumentOutcome(outcome: RcvImportDocumentOutcome): StatusValue {
    return { status: outcome.toLowerCase(), label: RCV_IMPORT_DOCUMENT_OUTCOME_LABELS[outcome], intent: OUTCOME_INTENTS[outcome] }
}

const fixed = { sortable: false } as const

/** Documentos de una importación del RCV; la fila abre la ficha del documento. */
export const rcvImportDocumentEntity = defineEntity<RcvImportDocument>()((f) => ({
    label: "accounting.rcvdocument",
    fields: {
        code: f.code("display_id", { ...fixed, label: "Documento" }),
        dteType: f.text((d) => formatRcvDteType(d.dte_type, d.dte_type_label), { ...fixed, label: "Tipo" }),
        folio: f.code((d) => String(d.folio), { ...fixed, label: "Folio" }),
        counterparty: f.text("counterparty_name", { ...fixed, label: "Contraparte" }),
        total: f.money("total_amount", { ...fixed, label: "Total" }),
        outcome: f.status((d) => rcvImportDocumentOutcome(d.outcome), { ...fixed, label: "Resultado" }),
    },
}))

export const rcvImportDocumentViews = rcvImportDocumentEntity.views({
    table: { columns: ["code", "dteType", "folio", "counterparty", "total", "outcome"], primary: "code" },
})
