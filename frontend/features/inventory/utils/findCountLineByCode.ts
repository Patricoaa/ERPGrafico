import type { InventoryCountLine } from "../types"

/** Línea cuyo producto responde a `raw`: código de barras, después SKU o código interno; sin distinguir mayúsculas. */
export function findCountLineByCode(lines: readonly InventoryCountLine[], raw: string): InventoryCountLine | undefined {
    const term = raw.trim().toLowerCase()
    if (!term) return undefined
    const matches = (value: string | null | undefined) => typeof value === "string" && value.toLowerCase() === term
    return lines.find((l) => l.product_barcodes?.some((b) => matches(b.code)))
        ?? lines.find((l) => matches(l.product_code) || matches(l.product_internal_code))
}
