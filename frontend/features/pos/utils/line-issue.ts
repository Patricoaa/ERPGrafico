import type { CartItem } from "../types"
import { lineFulfillmentMode } from "@/lib/manufacturing-mode"
import { formatQuantity } from "@/lib/money"

/** Lo que impide vender una línea tal como está. Se explica en la propia línea del carrito. */
export interface LineIssue {
    kind: "price" | "stock" | "shortfall" | "workshop"
    message: string
    /** `false`: solo impide la venta rápida; el pedido se puede configurar. */
    blocksOrder: boolean
}

/**
 * Pide más de lo disponible y el faltante no se puede fabricar después: existencias y fabricables de entrega
 * inmediata. Los de taller no cuentan (ADR-0204). `maxQty` viene redondeado hacia abajo, por eso la fracción
 * que cabe en ese redondeo no se marca: al confirmar decide el servidor.
 */
export function isOverStock(item: CartItem, maxQty: number | undefined): boolean {
    if (maxQty === undefined || !Number.isFinite(maxQty) || Math.floor(item.qty) <= maxQty) return false
    if (item.product_type === "STORABLE") return item.track_inventory !== false
    return lineFulfillmentMode(item) === "QUICK"
}

/** Primer problema de la línea, del que más bloquea al que menos; `null` si se puede vender. */
export function lineIssue(item: CartItem, maxQty?: number): LineIssue | null {
    if (item.unit_price_gross <= 0 || item.unit_price_net <= 0) {
        return { kind: "price", message: "Falta el precio de este producto.", blocksOrder: true }
    }
    if (isOverStock(item, maxQty)) {
        const message = maxQty ? `Solo hay ${formatQuantity(maxQty)} disponibles.` : "No queda stock disponible."
        return { kind: "stock", message, blocksOrder: true }
    }
    const mode = lineFulfillmentMode(item)
    if (mode === "WORKSHOP") {
        return { kind: "workshop", message: "Se fabrica: se vende con Configurar pedido.", blocksOrder: false }
    }
    if (mode === "STOCK" && item.qty > (item.qty_available ?? 0)) {
        return { kind: "shortfall", message: "Una parte debe fabricarse: se vende con Configurar pedido.", blocksOrder: false }
    }
    return null
}
