// Cart Utilities
// Helper functions for cart management

import type { CartItem, Product } from '../types'
import { netFromGross } from '@/lib/vat'
import { PricingUtils } from '@/lib/pricing-utils'
import { manufacturableBlockReason } from '@/lib/manufacturing-mode'

/**
 * Generate unique cart item ID
 */
export function generateCartItemId(): string {
    return Math.random().toString(36).substring(2, 9)
}

/**
 * Calculate cart totals
 */
export function calculateCartTotals(items: CartItem[], totalDiscount: number, vatMultiplier: number) {
    const total_gross_before_global_discount = items.reduce((acc, i) => acc + i.total_gross, 0)
    const line_discounts_sum = items.reduce((acc, i) => acc + (i.discount_amount || 0), 0)
    const total_gross_sum = Math.max(0, total_gross_before_global_discount - totalDiscount)
    const total_net_sum = netFromGross(total_gross_sum, vatMultiplier)
    const total_tax_sum = total_gross_sum - total_net_sum

    return {
        total_gross: total_gross_sum,
        total_net: total_net_sum,
        total_tax: total_tax_sum,
        total_gross_before_discount: total_gross_before_global_discount,
        total_discount: line_discounts_sum + totalDiscount,
        line_discount_total: line_discounts_sum,
        global_discount_total: totalDiscount
    }
}

/**
 * Create cart item from product
 */
export function createCartItem(
    product: Product,
    qty: number,
    uomId: number,
    uomName: string | undefined,
    priceNet: number,
    priceGross: number,
    taxRate: number,
    discountPercentage: number = 0,
    discountAmount: number = 0,
    manufacturingData?: unknown
): CartItem {
    const linePricing = PricingUtils.calculateLineFromGross(qty, priceGross, discountAmount, taxRate);

    return {
        ...product,
        cartItemId: generateCartItemId(),
        qty,
        uom: uomId,
        base_uom: product.uom,
        uom_name: uomName,
        unit_price_net: priceNet,
        unit_price_gross: priceGross,
        discount_percentage: discountPercentage,
        discount_amount: discountAmount,
        total_net: linePricing.net,
        total_gross: linePricing.gross,
        manufacturing_data: manufacturingData
    }
}

/**
 * Update cart item quantities and prices. The line discount keeps its percentage: its amount
 * follows the new quantity and price.
 */
export function updateCartItemQuantity(
    item: CartItem,
    newQty: number,
    newPriceNet: number,
    newPriceGross: number,
    taxRate: number
): CartItem {
    const discountAmount = PricingUtils.calculateDiscountAmount(newQty * newPriceGross, item.discount_percentage || 0)
    const linePricing = PricingUtils.calculateLineFromGross(newQty, newPriceGross, discountAmount, taxRate);

    return {
        ...item,
        qty: newQty,
        unit_price_net: newPriceNet,
        unit_price_gross: newPriceGross,
        discount_amount: discountAmount,
        total_net: linePricing.net,
        total_gross: linePricing.gross
    }
}

/**
 * Check if product can be added to cart
 */
export function canAddToCart(product: Product): { canAdd: boolean, reason?: string } {
    // Check if STORABLE with no stock
    if (product.product_type === 'STORABLE' && (product.current_stock || 0) <= 0) {
        return { canAdd: false, reason: 'Sin stock disponible' }
    }

    // MANUFACTURABLE: same rule as the POS card (#402: Express or Advanced, no "Simple")
    const blockReason = manufacturableBlockReason(product)
    if (blockReason) {
        return { canAdd: false, reason: blockReason }
    }

    return { canAdd: true }
}
