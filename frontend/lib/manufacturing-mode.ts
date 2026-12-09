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
    // ADVANCED: a stocked product ships its stock and manufactures the shortfall, and an
    // unstocked one is made to order (ADR-0204 phase 3): never blocked here.
    return null
}

export type FulfillmentMode = "QUICK" | "WORKSHOP" | "STOCK"

export interface FulfillmentLineInput extends ManufacturingFlags {
    track_inventory?: boolean | null
    /** Modo congelado por el servidor al confirmar (ADR-0204); manda si existe. */
    fulfillment_mode?: FulfillmentMode | null
    manufacturing_data?: unknown
    mfg_enable_prepress?: boolean | null
    mfg_enable_press?: boolean | null
    mfg_enable_postpress?: boolean | null
}

const PHASE_KEYS = ["prepress", "press", "postpress"] as const
const WORKSHOP_PLANNING_KEYS = ["materials_draft", "outsourced_draft"] as const

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null
}

function hasEntries(value: unknown): boolean {
    return Array.isArray(value) ? value.length > 0 : Boolean(value)
}

function hasText(value: unknown): boolean {
    return typeof value === "string" && value.trim() !== ""
}

/**
 * Si la línea trae especificaciones propias (diseño, etapas, archivos, textos o planificación
 * de taller): es un trabajo a medida y va siempre al taller. Misma regla que `has_own_specs`.
 */
export function hasOwnSpecs(manufacturingData: unknown): boolean {
    if (!isRecord(manufacturingData)) return false
    const data = manufacturingData
    const phases = isRecord(data.phases) ? data.phases : {}
    const specs = isRecord(data.specifications) ? data.specifications : {}
    return (
        PHASE_KEYS.some((key) => Boolean(phases[key])) ||
        Object.values(specs).some(hasText) ||
        Boolean(data.design_needed) ||
        hasEntries(data.design_filenames) ||
        hasEntries(data.design_files) ||
        Boolean(data.folio_enabled) ||
        Boolean(data.print_type) ||
        hasText(data.description) ||
        hasText(data.product_description) ||
        WORKSHOP_PLANNING_KEYS.some((key) => hasEntries(data[key]))
    )
}

/**
 * Modo de cumplimiento de una línea (ADR-0204): misma regla que `sales/fulfillment.py`.
 * - `QUICK`: el producto permite entrega inmediata (Express) y la línea no pide etapas (las
 *   suyas o, si no trae, las del producto) ni planificación de taller.
 * - `STOCK`: producto de taller con inventario y línea sin especificaciones propias; sale de
 *   bodega y solo se fabrica el faltante.
 * - `WORKSHOP`: el resto.
 * `null` cuando la línea no es fabricable.
 */
export function lineFulfillmentMode(line: FulfillmentLineInput): FulfillmentMode | null {
    if (line.fulfillment_mode) return line.fulfillment_mode
    const mode = manufacturingModeOf(line)
    if (mode === null) return null
    if (mode === "ADVANCED") {
        return line.track_inventory && !hasOwnSpecs(line.manufacturing_data) ? "STOCK" : "WORKSHOP"
    }

    const data = isRecord(line.manufacturing_data) ? line.manufacturing_data : {}
    const own = "phases" in data ? (isRecord(data.phases) ? data.phases : {}) : null
    const defaults = { prepress: line.mfg_enable_prepress, press: line.mfg_enable_press, postpress: line.mfg_enable_postpress }
    const asksForStages = PHASE_KEYS.some((key) => Boolean(own ? own[key] : defaults[key]))
    if (asksForStages) return "WORKSHOP"
    if (WORKSHOP_PLANNING_KEYS.some((key) => hasEntries(data[key]))) return "WORKSHOP"
    return "QUICK"
}
