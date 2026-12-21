// Stock Calculator Utilities
// Business logic for stock validation and limit calculation

import type {Product, CartItem, BOM, UoM, BOMCache} from '../types'
import { posApi } from '../api/posApi'

/**
 * Calculate Unit of Measurement conversion factor
 */
export function getConversionFactor(
    fromUomId: number | undefined,
    toUomId: number | undefined,
    uoms: UoM[]
): number {
    if (!fromUomId || !toUomId || fromUomId === toUomId) return 1

    const fromUom = uoms.find(u => u.id === fromUomId)
    const toUom = uoms.find(u => u.id === toUomId)

    if (!fromUom || !toUom || fromUom.category !== toUom.category) return 1

    return (parseFloat(fromUom.ratio || "1") / parseFloat(toUom.ratio || "1"))
}

/**
 * Units of the product (in `productUomId`) one batch of the recipe makes. The line quantities are
 * per batch, so consuming N units of the product takes N / yield batches (as the OT does).
 */
export function getBomYield(bom: BOM, productUomId: number | undefined, uoms: UoM[]): number {
    const quantity = Number(bom.yield_quantity ?? 1)
    if (!Number.isFinite(quantity) || quantity <= 0) return 1
    return quantity * getConversionFactor(bom.yield_uom ?? undefined, productUomId, uoms)
}

/**
 * Calculate total consumption of components by cart items
 */
export async function calculateConsumption(
    cartItems: CartItem[],
    products: Product[],
    uoms: UoM[],
    bomCache: BOMCache,
    fetchBOM: (productId: number) => Promise<BOM | null>,
    fetchComponentData: (componentId: number) => Promise<{ stock: number, uom: number } | null>,
    ignoreItemId?: string
): Promise<Record<number, number>> {
    const consumption: Record<number, number> = {}

    for (const item of cartItems) {
        if (ignoreItemId && item.cartItemId === ignoreItemId) continue

        const itemRefUomId_base = item.uom
        const productDef = products.find(p => p.id === item.id)
        const itemRefUomId = productDef ? productDef.uom : itemRefUomId_base

        const itemFactor = getConversionFactor(item.uom, itemRefUomId, uoms)
        const qtyRef = item.qty * itemFactor

        const isManufacturable = item.product_type === 'MANUFACTURABLE'
        const hasBom = item.has_bom || item.has_active_bom

        if (isManufacturable && hasBom) {
            let bom = bomCache[item.id]
            if (!bom) bom = await fetchBOM(item.id) as BOM

            if (bom && bom.lines) {
                const batches = qtyRef / getBomYield(bom, itemRefUomId, uoms)
                for (const line of bom.lines) {
                    if (line.is_outsourced) continue
                    const neededInLineUom = batches * line.quantity
                    const compData = await fetchComponentData(line.component)
                    if (compData) {
                        const lineToCompFactor = getConversionFactor(line.uom || undefined, compData.uom, uoms)
                        const neededInCompRef = neededInLineUom * lineToCompFactor
                        consumption[line.component] = (consumption[line.component] || 0) + neededInCompRef
                    }
                }
            }
        } else if (item.product_type === 'STORABLE') {
            consumption[item.id] = (consumption[item.id] || 0) + qtyRef
        }
    }

    return consumption
}

/**
 * Calculate maximum quantity available for a product
 */
export async function calculateMaxQty(
    product: Product | CartItem,
    items: CartItem[],
    products: Product[],
    uoms: UoM[],
    bomCache: BOMCache,
    fetchComponentData: (componentId: number) => Promise<{ stock: number, uom: number } | null>,
    calculateConsumption: (items: CartItem[], ignoreItemId?: string) => Promise<Record<number, number>>,
    cartItemId?: string
): Promise<number> {
    const consumption = await calculateConsumption(items, cartItemId)

    let maxQty = Infinity

    const isManufacturable = product.product_type === 'MANUFACTURABLE'
    const hasBom = product.has_bom || product.has_active_bom

    const productDef = products.find(p => p.id === product.id)
    if (!productDef && product.product_type === 'STORABLE') return Infinity

    const itemUom = product.uom
    const defUom = productDef ? productDef.uom : itemUom
    const factorToRef = getConversionFactor(itemUom, defUom, uoms)

    if (product.product_type === 'STORABLE') {
        const availableStock = product.qty_available ?? productDef?.qty_available ?? product.current_stock ?? productDef?.current_stock ?? 0
        const availableRef = availableStock - (consumption[product.id] || 0)
        maxQty = availableRef / factorToRef
    } else if (isManufacturable && hasBom) {
        const bom = bomCache[product.id]
        if (!bom) return (product.manufacturable_quantity ?? Infinity)

        const bomYield = getBomYield(bom, defUom, uoms)
        for (const line of bom.lines) {
            if (line.is_outsourced) continue
            const compData = await fetchComponentData(line.component)
            if (compData) {
                const usedByOthers = consumption[line.component] || 0
                const remainingStock = compData.stock - usedByOthers
                const lineToCompFactor = getConversionFactor(line.uom || undefined, compData.uom, uoms)
                const compNeededPerProductRef = line.quantity * lineToCompFactor

                if (compNeededPerProductRef > 0) {
                    // Each batch of the recipe makes `bomYield` units of the product.
                    const maxProductRefUnits = (Math.max(0, remainingStock) / compNeededPerProductRef) * bomYield
                    const maxProductUnits = maxProductRefUnits / factorToRef
                    if (maxProductUnits < maxQty) maxQty = maxProductUnits
                }
            }
        }
        // ADR-0204 phase 3: a stocked product ships its finished stock first and only the
        // shortfall is manufactured, so the finished stock adds to what the components allow.
        if (product.track_inventory && !product.allows_immediate_delivery && Number.isFinite(maxQty)) {
            const finished = product.qty_available ?? productDef?.qty_available ?? 0
            if (finished > 0) maxQty += finished / factorToRef
        }
    }

    return maxQty < 0 ? 0 : Math.floor(maxQty)
}

/**
 * Validate if projected cart items have sufficient stock
 */
export async function validateStock(
    projectedItems: CartItem[],
    products: Product[],
    calculateConsumption: (items: CartItem[]) => Promise<Record<number, number>>,
    fetchComponentData: (componentId: number) => Promise<{ stock: number, uom: number } | null>
): Promise<{ valid: boolean, error?: string }> {
    const consumption = await calculateConsumption(projectedItems)

    for (const [componentIdStr, qtyNeeded] of Object.entries(consumption)) {
        const componentId = parseInt(componentIdStr)
        const data = await fetchComponentData(componentId)

        if (data && qtyNeeded > (data.stock + 0.0001)) { // Add epsilon for float errors
            const prod = products.find(p => p.id === componentId)
            let name = prod?.name
            if (!name) {
                try {
                    name = await posApi.getProductName(componentId)
                } catch {
                    name = `Componente #${componentId}`
                }
            }

            return {
                valid: false,
                error: `Stock insuficiente para ${name}. Necesario: ${parseFloat(qtyNeeded.toFixed(4))}, Disponible: ${parseFloat(data.stock.toFixed(4))}`
            }
        }
    }

    return { valid: true }
}
