/**
 * Modo de fabricación de un producto o línea (#402, fase 0).
 *
 * Un fabricable es Express o Avanzado; no existe un modo "Simple". Misma regla que
 * `Product._normalize_manufacturing_mode` en el servidor: decide `mfg_auto_finalize` y
 * `requires_advanced_manufacturing` es su complemento.
 */

import { getDomainConceptTitle } from "./entity-registry"

export type ManufacturingMode = "EXPRESS" | "ADVANCED"

export interface ManufacturingFlags {
    product_type?: string | null
    requires_advanced_manufacturing?: boolean | null
    mfg_auto_finalize?: boolean | null
}

export interface ManufacturingAvailabilityInput extends ManufacturingFlags {
    has_bom?: boolean | null
    track_inventory?: boolean | null
    qty_available?: number | null
    manufacturable_quantity?: number | null
}

/** `null` cuando no es fabricable. Las líneas sin `product_type` se reconocen por sus banderas. */
export function manufacturingModeOf(p: ManufacturingFlags): ManufacturingMode | null {
    if (p.product_type && p.product_type !== "MANUFACTURABLE") return null
    const manufacturable =
        p.product_type === "MANUFACTURABLE" || Boolean(p.requires_advanced_manufacturing) || Boolean(p.mfg_auto_finalize)
    if (!manufacturable) return null
    return p.mfg_auto_finalize ? "EXPRESS" : "ADVANCED"
}

/**
 * Por qué no se puede vender ahora un fabricable, o `null` si se puede.
 *   - EXPRESS: necesita LdM y componentes (`manufacturable_quantity > 0`).
 *   - AVANZADO con inventario: necesita stock terminado (`qty_available > 0`).
 *   - AVANZADO contra pedido: nunca se bloquea; el taller evalúa los insumos.
 */
export function manufacturableBlockReason(p: ManufacturingAvailabilityInput): string | null {
    const mode = manufacturingModeOf(p)
    if (mode === "EXPRESS") {
        if (!p.has_bom) return `Requiere una ${getDomainConceptTitle("ldm")} asignada para poder venderse`
        if ((p.manufacturable_quantity ?? 0) <= 0) return "No hay componentes disponibles para fabricar"
        return null
    }
    if (mode === "ADVANCED" && p.track_inventory && (p.qty_available ?? 0) <= 0) {
        return "Sin stock disponible"
    }
    return null
}
