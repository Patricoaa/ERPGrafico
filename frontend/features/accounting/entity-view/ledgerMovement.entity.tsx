"use client"

import { defineEntity } from "@/components/entity-view"
import type { LedgerMovement } from "../types"
import "./ledgerDate.kind"

/** Ledger movements (Account ledger). Uses the `ledgerDate` kind registered by `./ledgerDate.kind` (imported here so the entity does not depend on load order). */
export const ledgerMovementEntity = defineEntity<LedgerMovement>()((f) => ({
    title: "Movimientos Contables",
    fields: {
        // ledgerDate kind registered via `features/accounting/index.ts` side-effect import
        date: f.value("ledgerDate", (m) => ({ date: m.date, createdAt: m.created_at }), { label: "Fecha" }),
        // text kind has built-in title tooltip on truncation
        // The entry's own text, as in the printed ledger; `label` belongs to the single line and may be empty.
        description: f.text("description", { label: "Glosa" }),
        // Return null for zero so the cell renders "—" (showZeroAsDash equivalent)
        debit: f.money((m) => (Number(m.debit) > 0 ? m.debit : null), { label: "Debe" }),
        credit: f.money((m) => (Number(m.credit) > 0 ? m.credit : null), { label: "Haber" }),
        balance: f.money("balance", { label: "Saldo" }),
        reference: f.text("reference", { label: "Referencia", tone: "secondary" }),
        partner: f.text("partner", { label: "Tercero", tone: "secondary" }),
    },
    // Command bar of the ledger lists (ADR-0158). Chronological order only: the running balance depends on it.
    query: {
        search: { placeholder: "Buscar por glosa…" },
    },
}))

/** Columns for the embedded ledger table (AccountDrawer). */
export const ledgerMovementDrawerViews = ledgerMovementEntity.views({
    table: {
        columns: ["date", "description", "debit", "credit", "balance"],
        primary: "date",
    },
})

/** Columns for the standalone Account Ledger page. */
export const ledgerMovementPageViews = ledgerMovementEntity.views({
    table: {
        columns: ["date", "reference", "description", "partner", "debit", "credit", "balance"],
        primary: "date",
    },
})
