import { useCallback } from "react"
import { inventoryApi } from "../api/inventoryApi"

/** Busca al momento qué producto responde a un código exacto (ADR-0221); `null` si ninguno. */
export function useProductByCode() {
    return useCallback((code: string) => inventoryApi.getProductByCode(code), [])
}
