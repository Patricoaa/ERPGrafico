/**
 * Qué hace un producto, preguntado por atributo y no por tipo (ADR-0214).
 *
 * Espejo de `backend/inventory/product_traits.py`: es el único lugar del cliente que
 * conoce qué tipos son servicio o pueden mover stock. El resto pregunta aquí en vez de
 * comparar `product_type` contra listas propias.
 */

/** Lo mínimo que traen productos y líneas de documento. */
export interface ProductKind {
    product_type?: string | null
    track_inventory?: boolean | null
}

const SERVICE_TYPES: ReadonlySet<string> = new Set(["SERVICE", "SUBSCRIPTION"])
const STOCK_MOVE_TYPES: ReadonlySet<string> = new Set(["STORABLE", "MANUFACTURABLE"])

/** Se presta, no se entrega: sin stock, sin despacho, sin devolución física. */
export function isService(p: ProductKind): boolean {
    return SERVICE_TYPES.has(p.product_type ?? "")
}

/** Su tipo admite movimientos de stock (falta que el producto lleve control de stock). */
export function allowsStockMoves(p: ProductKind): boolean {
    return STOCK_MOVE_TYPES.has(p.product_type ?? "")
}

/** Sus entradas y salidas mueven stock: tipo que lo admite y control de stock activo. */
export function tracksStock(p: ProductKind): boolean {
    return allowsStockMoves(p) && p.track_inventory === true
}

/**
 * Bien comprado con stock: el que se vende desde la bodega. Si la respuesta no trae
 * `track_inventory`, un almacenable se trata como con stock (lo que era hasta ADR-0214).
 */
export function isStockedGoods(p: ProductKind): boolean {
    return p.product_type === "STORABLE" && p.track_inventory !== false
}
