import { defineEntity, type StatusValue } from "@/components/entity-view"
import type { BadgeIntent } from "@/lib/badge-resolvers"
import type { TerminalSyncRunSale, TerminalSyncRunSaleOutcome } from "../types"

export const TERMINAL_SYNC_RUN_SALE_OUTCOME_LABELS: Record<TerminalSyncRunSaleOutcome, string> = {
    CREATED: "Nueva",
    UPDATED: "Actualizada",
    UNCHANGED: "Sin cambios",
}

const OUTCOME_INTENTS: Record<TerminalSyncRunSaleOutcome, BadgeIntent> = {
    CREATED: "success",
    UPDATED: "warning",
    UNCHANGED: "neutral",
}

export function terminalSyncRunSaleOutcome(outcome: TerminalSyncRunSaleOutcome): StatusValue {
    return { status: outcome.toLowerCase(), label: TERMINAL_SYNC_RUN_SALE_OUTCOME_LABELS[outcome], intent: OUTCOME_INTENTS[outcome] }
}

const fixed = { sortable: false } as const

/** Ventas que trajo una importación; la fila abre la ficha de la venta. */
export const terminalSyncRunSaleEntity = defineEntity<TerminalSyncRunSale>()((f) => ({
    label: "treasury.terminalsale",
    fields: {
        code: f.code("display_id", { ...fixed, label: "Venta" }),
        transactionAt: f.date("transaction_at", { ...fixed, label: "Fecha", time: true }),
        totalAmount: f.money("total_amount", { ...fixed, label: "Total" }),
        outcome: f.status((s) => terminalSyncRunSaleOutcome(s.outcome), { ...fixed, label: "Resultado" }),
    },
}))

export const terminalSyncRunSaleViews = terminalSyncRunSaleEntity.views({
    table: { columns: ["code", "transactionAt", "totalAmount", "outcome"], primary: "code" },
})
