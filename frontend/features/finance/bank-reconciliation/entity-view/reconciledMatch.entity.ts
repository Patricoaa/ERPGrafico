import { defineEntity } from "@/components/entity-view"
import type { BadgeIntent } from "@/lib/badge-resolvers"
import type { FlowDirection } from "@/components/entity-view"

/** A record the row links to, opened in its own drawer. */
export interface ReconciledTarget {
    type: "payment" | "terminal_batch" | "journal_entry"
    id: number
}

/**
 * A reconciliation as a tree row (`lib/reconciledRows`): the root is the group, its children are the
 * statement lines, movements, batches and difference entry that make it up.
 */
export interface ReconciledRow {
    key: string
    /** Statement line that reverts the whole group; `null` on child rows. */
    lineId: number | null
    /** Root of a group still MATCHED: it can be confirmed. */
    pending: boolean
    date: string | null
    line: { primary: string; secondary: string } | null
    party: { primary: string; secondary: string }
    amount: number
    direction: FlowDirection
    difference: number | null
    state: { status: string; label: string; intent: BadgeIntent } | null
    target: ReconciledTarget | null
    children: ReconciledRow[]
}

export const reconciledMatchEntity = defineEntity<ReconciledRow>()((f) => ({
    title: "Conciliaciones",
    rowId: (r) => r.key,
    tree: { children: (r) => r.children, defaultExpanded: false },
    fields: {
        date: f.date("date", { label: "Fecha" }),
        line: f.stack((r) => r.line, { label: "Línea de cartola" }),
        party: f.stack((r) => r.party, { label: "Tesorería" }),
        amount: f.flow("amount", { label: "Monto", direction: (r) => r.direction, showIcon: false }),
        difference: f.money("difference", { label: "Diferencia", zero: "dash" }),
        state: f.status((r) => r.state, { label: "Estado", emphasis: "exception" }),
    },
}))

export const reconciledMatchViews = reconciledMatchEntity.views({
    table: { columns: ["date", "line", "party", "amount", "difference", "state"], primary: "party" },
})
