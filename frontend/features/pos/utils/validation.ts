// Validation Utilities
// Validation rules and helpers for POS

import type { CartItem, Product } from '../types'
import { isOpenPriceItem } from './effectivePrice'
import { lineFulfillmentMode, manufacturingModeOf } from '@/lib/manufacturing-mode'

export { isOpenPriceItem }

/**
 * Validate and sanitize quantity input
 */
export function validateQuantity(qty: number | string): number {
    let newQty = typeof qty === 'string' ? parseFloat(qty) : qty
    if (isNaN(newQty) || newQty < 0.01) newQty = 1
    return newQty
}

/**
 * Validate if cart has items with invalid prices
 */
export function validateCartPrices(items: CartItem[]): { valid: boolean, invalidItems: CartItem[] } {
    const invalidItems = items.filter(i => i.unit_price_net <= 0 || i.unit_price_gross <= 0)
    return {
        valid: invalidItems.length === 0,
        invalidItems
    }
}

/**
 * Check if cart has open-price products (ADR-0163) without assigned prices
 */
export function hasOpenPriceIssues(items: CartItem[], products: Product[]): boolean {
    return items.some(i => isOpenPriceItem(i, products) && i.unit_price_net <= 0)
}

/**
 * Validate if cart is ready for checkout
 */
export function validateCheckoutReady(
    items: CartItem[],
    products: Product[]
): { valid: boolean, error?: string } {
    if (items.length === 0) {
        return { valid: false, error: 'El carrito está vacío' }
    }

    if (hasOpenPriceIssues(items, products)) {
        return {
            valid: false,
            error: 'Hay productos de precio abierto sin precio. Asigne un precio unitario antes de continuar.'
        }
    }

    return { valid: true }
}

/**
 * Whether the checkout shows the Manufacturing step: any manufacturable line (ADR-0204).
 * For lines that allow immediate fulfillment the step is optional: there the seller can
 * add stages or design, which sends the line to the workshop.
 */
export function requiresManufacturingStep(items: CartItem[]): boolean {
    return items.some(i => manufacturingModeOf(i) !== null);
}

/** Whether some line goes to the workshop (its OT must be finished before delivery). */
export function hasWorkshopItems(items: CartItem[]): boolean {
    return items.some(i => lineFulfillmentMode(i) === 'WORKSHOP');
}

/**
 * Whether some STOCK line (ADR-0204 phase 3) asks for more than the warehouse holds: its
 * shortfall is manufactured, so it cannot be delivered on the spot.
 */
export function hasShortStockItems(items: CartItem[]): boolean {
    return items.some(i => lineFulfillmentMode(i) === 'STOCK' && i.qty > (i.qty_available ?? 0));
}

const MISSING_PRICE_REASON = "El carrito contiene productos sin precio asignado"

function hasLinesWithoutPrice(items: CartItem[]): boolean {
    return items.some(i => i.unit_price_gross <= 0 || i.unit_price_net <= 0)
}

/**
 * «Configurar pedido» exige el mismo criterio de precio que la venta rápida: ninguna línea sin
 * precio (p. ej. precio abierto aún sin asignar, ADR-0163). No exige cliente ni stock.
 */
export function canConfigureOrder(items: CartItem[]): { allowed: boolean, reason: string } {
    return hasLinesWithoutPrice(items) ? { allowed: false, reason: MISSING_PRICE_REASON } : { allowed: true, reason: "" }
}

/**
 * Validate quick sale eligibility
 */
export function canQuickSale(
    items: CartItem[],
    selectedCustomerId: number | null
): { allowed: boolean, reason: string } {
    // Check if default customer exists
    if (!selectedCustomerId) {
        return { allowed: false, reason: "No hay cliente por defecto configurado" }
    }

    // Check for products with zero price
    if (hasLinesWithoutPrice(items)) {
        return { allowed: false, reason: MISSING_PRICE_REASON }
    }

    // Workshop lines need a customer and their OT: no quick sale. Lines delivered on the
    // spot (ADR-0204) keep the one-click sale.
    if (hasWorkshopItems(items)) {
        return { allowed: false, reason: "El carrito contiene productos que requieren fabricación o no tienen disponibilidad inmediata (stock o componentes)" }
    }
    if (hasShortStockItems(items)) {
        return { allowed: false, reason: "El carrito pide más stock del disponible de un producto fabricable: el faltante debe fabricarse antes de entregar" }
    }

    return { allowed: true, reason: "" }
}
