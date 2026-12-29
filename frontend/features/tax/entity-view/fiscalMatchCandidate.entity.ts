import { defineEntity, formatTimeOfDay } from "@/components/entity-view"
import type { FiscalMatchSearchItem } from "../types/fiscalMatch"
import { fiscalMatchCandidate } from "./fiscalMatchCandidate.kind"

/** Candidatas de un panel de la ficha del cuadre (ADR-0264). El orden lo da el servidor (`search/`). */
export const fiscalMatchCandidateEntity = defineEntity<FiscalMatchSearchItem>()((f) => ({
    title: "Candidatos del cuadre",
    rowId: (c) => c.id,
    fields: {
        date: f.date("date", { label: "Fecha", sortable: false }),
        record: fiscalMatchCandidate(
            f,
            (c) => ({
                label: c.label,
                detail: [c.datetime && formatTimeOfDay(c.datetime), c.counterparty].filter(Boolean).join(" · "),
                warnings: c.warnings,
            }),
            { label: "Registro", sortable: false },
        ),
        score: f.number("score", { label: "Coincidencia", header: "Coinc.", suffix: " %", sortable: false }),
        amount: f.money("amount", { label: "Monto", sortable: false }),
    },
}))

export const fiscalMatchCandidateViews = fiscalMatchCandidateEntity.views({
    table: { columns: ["date", "record", "score", "amount"], primary: "record" },
})

/** Teléfono: sin la coincidencia (la lista ya viene ordenada por ella). */
export const fiscalMatchCandidateNarrowViews = fiscalMatchCandidateEntity.views({
    table: { columns: ["date", "record", "amount"], primary: "record" },
})
