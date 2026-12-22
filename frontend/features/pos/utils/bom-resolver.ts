// BOM Resolver Utilities
// Business logic for fetching and caching Bill of Materials

import type { Product, BOM, BOMCache, ComponentCache } from '../types'
import { posApi } from '../api/posApi'

/**
 * Fetch BOM for a product with caching
 */
export async function fetchBOM(
    productId: number,
    products: Product[],
    bomCache: BOMCache,
    updateBomCache: (productId: number, bom: BOM) => void
): Promise<BOM | null> {
    // Check cache first
    if (bomCache[productId]) return bomCache[productId]

    // Try to find it in the preloaded products list
    const product = products.find(p => p.id === productId)
    if (product && product.boms && product.boms.length > 0) {
        const activeBom = product.boms.find(b => b.active)
        if (activeBom) {
            updateBomCache(productId, activeBom)
            return activeBom
        }
    }

    // Fetch from API
    try {
        const activeBom = await posApi.getActiveBOM(productId)
        if (activeBom) {
            updateBomCache(productId, activeBom as unknown as BOM)
            return activeBom as unknown as BOM
        }
    } catch (error) {
        console.error(`Error fetching BOM for product ${productId}`, error)
    }

    return null
}

/**
 * Fetch component data (stock and UoM) with caching
 */
export async function fetchComponentData(
    componentId: number,
    products: Product[],
    componentCache: ComponentCache,
    updateComponentCache: (componentId: number, data: { stock: number, uom: number }) => void
): Promise<{ stock: number, uom: number } | null> {
    // Check if component exists in products list
    const internalProd = products.find(p => p.id === componentId)
    if (internalProd) {
        return {
            stock: internalProd.current_stock || 0,
            uom: internalProd.uom || 0
        }
    }

    // Check cache
    if (componentCache[componentId]) return componentCache[componentId]

    // Fetch from API
    try {
        const productData = await posApi.getProduct(componentId)
        const data = {
            stock: productData.current_stock || 0,
            uom: productData.uom || 0
        }
        updateComponentCache(componentId, data)
        return data
    } catch (error) {
        console.error(`Error fetching data for component ${componentId}`, error)
        return null
    }
}

/**
 * Initialize BOM and component caches from preloaded products
 */
export function initializeCachesFromProducts(
    products: Product[]
): { bomCache: BOMCache, componentCache: ComponentCache } {
    const newBomCache: BOMCache = {}
    const newComponentCache: ComponentCache = {}

    products.forEach((p) => {
        const result = resolveForProduct(p)
        if (result.bom) {
            newBomCache[p.id] = result.bom
            Object.assign(newComponentCache, result.components)
        }
    })

    return { bomCache: newBomCache, componentCache: newComponentCache }
}

/**
 * Resolve BOM and component data for a single product
 */
export function resolveForProduct(product: Product): { bom: BOM | null, components: ComponentCache } {
    const components: ComponentCache = {}
    let activeBom: BOM | null = null

    if (product.boms && product.boms.length > 0) {
        activeBom = product.boms.find(b => b.active) || null
        if (activeBom) {
            activeBom.lines?.forEach((line) => {
                if (line.component && line.component_stock !== undefined) {
                    components[line.component] = {
                        stock: line.component_stock || 0,
                        // `component_stock` is in the component's base unit, not the line's.
                        uom: line.component_uom ?? line.uom ?? 0
                    }
                }
                line.substitutes?.forEach((sub) => {
                    if (sub.component_stock != null) {
                        components[sub.component] = {
                            stock: sub.component_stock || 0,
                            uom: sub.component_uom ?? line.uom ?? 0
                        }
                    }
                })
            })
        }
    }

    return { bom: activeBom, components }
}
