/**
 * Fabricación de un producto o línea (#402, ADR-0204).
 *
 * Un fabricable permite entrega inmediata (`allows_immediate_delivery`, modo `EXPRESS`) o no
 * (`ADVANCED`). Es un permiso del producto: el modo de cada línea lo decide
 * `lineFulfillmentMode`.
 */

import { getDomainConceptTitle } from "./entity-registry"

export type ManufacturingMode = "EXPRESS" | "ADVANCED"

export interface ManufacturingFlags {
    product_type?: string | null
    allows_immediate_delivery?: boolean | null
}

export interface ManufacturingAvailabilityInput extends ManufacturingFlags {
    has_bom?: boolean | null
    track_inventory?: boolean | null
    qty_available?: number | null
    manufacturable_quantity?: number | null
}

/** `null` cuando no es fabricable. */
export function manufacturingModeOf(p: ManufacturingFlags): ManufacturingMode | null {
    if (p.product_type !== "MANUFACTURABLE") return null
    return p.allows_immediate_delivery ? "EXPRESS" : "ADVANCED"
}

/**
 * Por qué no se puede vender ahora un fabricable, o `null` si se puede.
 *   - Entrega inmediata (EXPRESS): necesita LdM y componentes (`manufacturable_quantity > 0`).
 *   - Taller (ADVANCED): nunca se bloquea; con inventario sale de bodega y se fabrica el
 *     faltante, contra pedido el taller evalúa los insumos.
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

export interface DispatchLineInput extends FulfillmentLineInput {
    qty?: number | string | null
    quantity?: number | string | null
    qty_available?: number | string | null
}

/**
 * Si la línea impide el despacho inmediato (ADR-0204): una de taller espera su OT; una desde
 * stock, si pide más de lo disponible, espera la OT de reposición del faltante. El servidor
 * rechaza ese despacho, así que el checkout no debe ofrecerlo.
 */
export function blocksImmediateDispatch(line: DispatchLineInput): boolean {
    const mode = lineFulfillmentMode(line)
    if (mode === "WORKSHOP") return true
    // Sin disponibilidad conocida no se adivina: el servidor decide al despachar.
    if (mode !== "STOCK" || line.qty_available == null) return false
    return Number(line.qty ?? line.quantity ?? 0) > Number(line.qty_available)
}
