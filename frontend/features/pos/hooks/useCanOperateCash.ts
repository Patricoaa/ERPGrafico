"use client"

import { useAuth } from "@/contexts/AuthContext"

/** Permiso que el servidor exige para abrir, unirse y mover efectivo en la caja (ADR-0189). */
export const CASH_OPERATION_PERMISSION = "treasury.add_treasurymovement"

export const CASH_OPERATION_DENIED_MESSAGE =
    "Su cuenta no puede operar la caja. Pida a un administrador el permiso treasury.add_treasurymovement."

/** Si la cuenta actual puede operar la caja del POS; el servidor lo vuelve a verificar. */
export function useCanOperateCash(): boolean {
    const { can } = useAuth()
    return can(CASH_OPERATION_PERMISSION)
}
