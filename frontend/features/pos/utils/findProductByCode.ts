import type { Product } from '../types'

/**
 * Producto cuyo código (de barras, `code` o `internal_code`) coincide exactamente con lo escaneado, sin distinguir mayúsculas.
 * Ambos códigos pueden venir nulos desde la API aunque el tipo los declare `string`: un producto sin código no coincide.
 */
export function findProductByCode(products: readonly Product[], raw: string): Product | undefined {
    const term = raw.trim().toLowerCase()
    if (!term) return undefined
    const matches = (value: string | null | undefined) => typeof value === 'string' && value.toLowerCase() === term
    return products.find(p => p.barcodes?.some(b => matches(b.code)))
        ?? products.find(p => matches(p.code) || matches(p.internal_code))
}
