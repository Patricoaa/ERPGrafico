import type { ReconciliationSystemItem } from "../types"

/** What the movements endpoint returns that the counterpart is read from. */
export interface SystemItemSource extends Pick<ReconciliationSystemItem, "movement_type" | "to_account"> {
    partner_name?: string | null
    from_account_name?: string | null
    to_account_name?: string | null
    justify_reason_display?: string | null
    notes?: string | null
}

/** Whether the movement puts money into the reconciled account. */
export const isDeposit = (item: Pick<ReconciliationSystemItem, "movement_type" | "to_account">, treasuryAccountId: number) =>
    item.movement_type === "INBOUND" || (item.movement_type === "TRANSFER" && item.to_account === treasuryAccountId)

/** Name of the treasury operation, seen from the reconciled account. */
export function operationLabel(item: Pick<ReconciliationSystemItem, "movement_type" | "to_account">, treasuryAccountId: number): string {
    const deposit = isDeposit(item, treasuryAccountId)
    switch (item.movement_type) {
        case "TRANSFER": return deposit ? "Traspaso entrante" : "Traspaso saliente"
        case "ADJUSTMENT": return "Ajuste"
        case "CREDIT_LINE_DRAW": return "Disposición de línea de crédito"
        case "CREDIT_LINE_REPAY": return "Abono a línea de crédito"
        default: return deposit ? "Depósito" : "Retiro"
    }
}

/** Origin of the money when it enters the reconciled account, recipient when it leaves; the reason for an adjustment. */
export function counterpartName(item: SystemItemSource, treasuryAccountId: number): string {
    if (item.movement_type === "TRANSFER") {
        // The endpoint does not know the reconciled account, so the side is resolved here.
        return isDeposit(item, treasuryAccountId) ? item.from_account_name || "Cuenta Origen" : item.to_account_name || "Cuenta Destino"
    }
    if (item.movement_type === "ADJUSTMENT") return item.justify_reason_display || item.notes || "Ajuste Manual"
    return item.partner_name || "Particular"
}
