// ADR-0163: el precio que cobra el POS sale de `effective-sale-price`. Una base abierta no tiene
// precio (se pide en la venta); un error no tiene respaldo (antes caía a `sale_price`).

import type { CartItem, Product } from "../types"

export type EffectivePrice = { kind: "fixed"; net: number; gross: number } | { kind: "open" }

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null
}

function amount(value: unknown): number | null {
    if (value === null || value === undefined || value === "") return null
    const n = Number(value)
    return Number.isFinite(n) ? n : null
}

/** Respuesta de `effective-sale-price` → precio fijo o abierto; lanza si no trae precio. */
export function parseEffectivePrice(data: unknown): EffectivePrice {
    if (!isRecord(data)) throw new Error("Respuesta de precio inválida")
    if (data.source === "OPEN" || data.price_gross === null) return { kind: "open" }
    const gross = amount(data.price_gross)
    const net = amount(data.price_net)
    if (gross === null || net === null) throw new Error("La respuesta de precio no trae montos")
    return { kind: "fixed", net, gross }
}

/** Línea de precio abierto: su `price_mode`, o el del catálogo si es un borrador restaurado sin él. */
export function isOpenPriceItem(item: Pick<CartItem, "id" | "price_mode">, products: Product[]): boolean {
    const mode = item.price_mode ?? products.find((p) => p.id === item.id)?.price_mode
    return mode === "OPEN"
}
