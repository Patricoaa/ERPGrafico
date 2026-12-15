// Side-effect import: ensures the `ledgerDate` kind is registered before this entity renders.
import "@/features/accounting"

import { defineEntity } from "@/components/entity-view"
import { docRef, type DocRefValue } from "@/features/documents"
import type { PartnerTransaction } from "@/features/contacts"
import { PARTNER_TRANSACTION_TYPE_OPTIONS, partnerTxDirection } from "./partnerLedger.entity"

/**
 * Tipos que no se listan: CONTRIB_TRANSFER_IN/OUT son seguimiento interno de lo enterado, se crean junto a
 * TRANSFER_IN/OUT y duplicarían la fila. Todo lo demás (capital, resultados, préstamos) se muestra.
 */
export const HIDDEN_MOVEMENT_TYPES = ["CONTRIB_TRANSFER_IN", "CONTRIB_TRANSFER_OUT"]

export const isListedMovement = (type: string) => !HIDDEN_MOVEMENT_TYPES.includes(type)

/** Documento de respaldo de un movimiento, por prioridad: bienes, tesorería, resolución, asiento. */
export function partnerMovementDocument(tx: PartnerTransaction): DocRefValue | null {
    const display = tx.journal_entry_display || "Ver documento"
    if (tx.stock_move) return { label: "inventory.stockmove", id: tx.stock_move, display }
    if (tx.treasury_movement) return { label: "treasury.treasurymovement", id: tx.treasury_movement, display }
    if (tx.distribution_resolution) return { label: "contacts.profitdistributionresolution", id: tx.distribution_resolution, display }
    if (tx.journal_entry_id) return { label: "accounting.journalentry", id: tx.journal_entry_id, display }
    return null
}

/** Fila de movimiento del socio: el movimiento del libro, sin saldo corrido. */
export const partnerMovementEntity = defineEntity<PartnerTransaction>()((f) => ({
    title: "Movimientos",
    rowId: (tx) => tx.id,
    fields: {
        movement: f.stack((tx) => ({ primary: tx.transaction_type_display || tx.transaction_type, secondary: tx.description }), { label: "Movimiento", sortable: false }),
        date: f.value("ledgerDate", (tx) => ({ date: tx.date, createdAt: tx.created_at }), { label: "Fecha" }),
        // No es columna: da nombre a los grupos de «Agrupar por tipo».
        transactionType: f.text((tx) => tx.transaction_type_display, { label: "Tipo", tone: "secondary" }),
        document: docRef(f, partnerMovementDocument, { label: "Documento", sortable: false }),
        amount: f.flow("amount", { label: "Monto", direction: (tx) => partnerTxDirection(tx.transaction_type) }),
    },
    // Command bar of the partner's movements table (ADR-0158), in the browser over the loaded rows.
    query: {
        search: { placeholder: "Buscar movimiento…" },
        filters: {
            transaction_type: { field: "transactionType", control: "multi", options: PARTNER_TRANSACTION_TYPE_OPTIONS },
        },
        sort: { fields: ["date", "amount"] },
        groupBy: { fields: ["transactionType"] },
    },
}))

export const partnerMovementViews = partnerMovementEntity.views({
    table: {
        columns: ["movement", "date", "document", "amount"],
        primary: "movement",
    },
})
