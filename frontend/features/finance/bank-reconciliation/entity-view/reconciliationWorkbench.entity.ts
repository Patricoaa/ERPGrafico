import { defineEntity } from "@/components/entity-view"
import type { BankStatementLine, ReconciliationSystemItem } from "../types"

/**
 * The two pending lists of the reconciliation workbench (ReconciliationPanel): statement lines and the
 * treasury movements to match them with. Core kinds only. The screen derives `suggested` from its
 * selection and the movement's direction from the reconciled account.
 */
export interface WorkbenchLineRow extends BankStatementLine {
    suggested: boolean
}

export interface WorkbenchItemRow extends ReconciliationSystemItem {
    suggested: boolean
    deposit: boolean
    typeLabel: string
}

const isCredit = (l: BankStatementLine) => Number(l.credit) > Number(l.debit)

export const workbenchLineEntity = defineEntity<WorkbenchLineRow>()((f) => ({
    title: "Cartola bancaria",
    rowId: (l) => l.id,
    fields: {
        date: f.date("transaction_date", { label: "Fecha", orderBy: "transaction_date" }),
        description: f.stack(
            (l) => ({
                primary: l.description,
                secondary: l.reconciliation_status === "EXCLUDED" ? "Excluida" : l.suggested ? "Sugerida" : null,
                meta: l.reference || "Sin referencia",
            }),
            { label: "Descripción", orderBy: "description" },
        ),
        amount: f.flow((l) => Math.abs(Number(l.credit) - Number(l.debit)), { label: "Monto", orderBy: "amount_sort", direction: (l) => (isCredit(l) ? "inflow" : "outflow"), showIcon: false }),
    },
    // One search and date range for both lists and the reconciled view (server params).
    query: {
        sort: { fields: ["date", "description", "amount"] },
        search: { placeholder: "Buscar por descripción, referencia o monto…" },
        filters: {
            type: {
                label: "Tipo",
                control: "single",
                options: [
                    { label: "Abonos / Ingresos", value: "IN" },
                    { label: "Cargos / Egresos", value: "OUT" },
                ],
            },
            date: { field: "date", control: "date", paramFrom: "date_from", paramTo: "date_to", presets: ["today", "this_week", "this_month", "this_quarter", "this_year"] },
        },
    },
}))

export const workbenchLineViews = workbenchLineEntity.views({
    table: { columns: ["date", "description", "amount"], primary: "description" },
})

export const workbenchItemEntity = defineEntity<WorkbenchItemRow>()((f) => ({
    title: "Movimientos de tesorería",
    rowId: (i) => i.id,
    fields: {
        date: f.date("date", { label: "Fecha" }),
        movement: f.stack(
            (i) => ({
                primary: i.typeLabel,
                secondary: i.display_id || i.code || "Pendiente",
                // Origin when the money enters, recipient when it leaves.
                meta: i.contact_name,
            }),
            { label: "Movimiento" },
        ),
        amount: f.flow((i) => Math.abs(Number(i.amount)), { label: "Monto", direction: (i) => (i.deposit ? "inflow" : "outflow"), showIcon: false }),
    },
}))

export const workbenchItemViews = workbenchItemEntity.views({
    table: { columns: ["date", "movement", "amount"], primary: "movement" },
})
