import type { Product } from '../types'
import { manufacturableBlockReason } from '@/lib/manufacturing-mode'
import { isStockedGoods } from '@/lib/product-traits'

/**
 * Determina si un producto está deshabilitado para su venta directa en el POS
 * basado en sus reglas de manufactura o stock disponible.
 *
 * Los fabricables siguen `manufacturableBlockReason` (`@/lib/manufacturing-mode`, #402):
 * Express necesita LdM y componentes; Avanzado nunca se bloquea (con inventario sale de
 * bodega y se fabrica el faltante, ADR-0204 fase 3).
 */
export function isPOSProductDisabled(product: Product): boolean {
    // Templates with variants are launchers for the variant modal; availability is evaluated per
    // variant inside it. The exception: a storable template whose variants are all out of stock has
    // nothing to pick, so it is blocked (fail-open when the aggregate is missing).
    if (product.has_variants) {
        if (product.variants_count === 0) return true
        return product.product_type === 'STORABLE'
            && (product.variants_count ?? 0) > 0
            && product.variants_qty_available != null
            && product.variants_qty_available <= 0
    }

    if (isStockedGoods(product)) {
        return (product.qty_available ?? 0) <= 0
    }

    if (product.product_type === 'MANUFACTURABLE') {
        // Fail-open: manufacturing flags absent → don't disable the whole catalog.
        if (product.allows_immediate_delivery === undefined && product.has_bom === undefined) {
            return false
        }

        return manufacturableBlockReason(product) !== null
    }

    // Services and goods without stock tracking → always available
    return false
}
