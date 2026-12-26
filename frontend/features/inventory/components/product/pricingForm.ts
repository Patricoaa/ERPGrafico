// ADR-0163: el precio de venta del producto es su BASE + ajustes (PricingRule).
// Conversión entre el bloque `pricing` del detalle y los valores del formulario, y de vuelta al
// payload de escritura. ADR-0151: solo viaja el bruto.

import type { PricingAdjustmentRead, PricingOperator, PricingRuleType, ProductPricingRead } from "@/types/entities"
import type { PricingAdjustmentFormValues, ProductPricingFormValues } from "./schema"

export type ProductPricingBaseWrite =
    | { id?: number; mode: "FIXED"; gross: number }
    | { id?: number; mode: "OPEN" }

export interface PricingAdjustmentWrite {
    id?: number
    name: string
    uom: number | null
    operator: PricingOperator
    min_quantity: string
    max_quantity: string | null
    rule_type: PricingRuleType
    fixed_price_gross: number | null
    discount_percentage: string | null
    start_date: string | null
    end_date: string | null
    priority: number
    active: boolean
    variants: number[] | null
}

export interface ProductPricingWrite {
    base: ProductPricingBaseWrite | null
    adjustments: PricingAdjustmentWrite[]
}

const EMPTY_FORM: ProductPricingFormValues = { base: { mode: "FIXED", gross: 0 }, adjustments: [] }

function textOrNull(v: string | number | null | undefined): string | null {
    return v === null || v === undefined || String(v).trim() === "" ? null : String(v)
}

function adjustmentToForm(rule: PricingAdjustmentRead): PricingAdjustmentFormValues {
    return {
        id: rule.id,
        name: rule.name,
        uom: rule.uom,
        operator: rule.operator,
        min_quantity: String(rule.min_quantity),
        max_quantity: textOrNull(rule.max_quantity),
        rule_type: rule.rule_type,
        fixed_price_gross: textOrNull(rule.fixed_price_gross),
        discount_percentage: textOrNull(rule.discount_percentage),
        start_date: rule.start_date ?? null,
        end_date: rule.end_date ?? null,
        priority: rule.priority ?? 0,
        active: rule.active ?? true,
        variants: rule.variants ?? null,
    }
}

/** Valores del formulario desde el bloque `pricing` del detalle (sin lectura: base fija vacía). */
export function pricingFormFromRead(read: ProductPricingRead | undefined | null): ProductPricingFormValues {
    if (!read) return { ...EMPTY_FORM, adjustments: [] }
    const { base } = read
    let formBase: ProductPricingFormValues["base"] = { mode: "FIXED", gross: 0 }
    if (base?.mode === "OPEN") {
        formBase = { mode: "OPEN", ...(base.id != null ? { id: base.id } : {}) }
    } else if (base?.mode === "FIXED") {
        formBase = { mode: "FIXED", gross: Number(base.gross) || 0, ...(base.id != null ? { id: base.id } : {}) }
    }
    return { base: formBase, adjustments: read.adjustments.map(adjustmentToForm) }
}

function adjustmentPayload(rule: PricingAdjustmentFormValues): PricingAdjustmentWrite {
    const isDiscount = rule.rule_type === "DISCOUNT_PERCENTAGE"
    const gross = textOrNull(rule.fixed_price_gross)
    return {
        ...(rule.id !== undefined ? { id: rule.id } : {}),
        name: rule.name,
        uom: rule.uom,
        operator: rule.operator,
        min_quantity: String(rule.min_quantity),
        max_quantity: rule.operator === "BT" ? textOrNull(rule.max_quantity) : null,
        rule_type: rule.rule_type,
        fixed_price_gross: !isDiscount && gross !== null ? Math.round(Number(gross)) : null,
        discount_percentage: isDiscount ? textOrNull(rule.discount_percentage) : null,
        start_date: rule.start_date || null,
        end_date: rule.end_date || null,
        priority: rule.priority,
        active: rule.active,
        variants: rule.variants ?? null,
    }
}

/** Payload de `Product.pricing`: brutos redondeados, sin netos; los ids viajan para el upsert. */
export function pricingPayload(values: ProductPricingFormValues): ProductPricingWrite {
    const { base } = values
    let baseWrite: ProductPricingBaseWrite | null = null
    if (base?.mode === "OPEN") {
        baseWrite = { ...(base.id !== undefined ? { id: base.id } : {}), mode: "OPEN" }
    } else if (base?.mode === "FIXED") {
        baseWrite = { ...(base.id !== undefined ? { id: base.id } : {}), mode: "FIXED", gross: Math.round(base.gross) }
    }
    return { base: baseWrite, adjustments: values.adjustments.map(adjustmentPayload) }
}

/** Reglas heredadas (categoría y, en una variante, plantilla), solo lectura. */
export function inheritedAdjustments(read: ProductPricingRead | undefined | null): PricingAdjustmentRead[] {
    return read?.inherited_adjustments ?? []
}

export interface PricingSubmitContext {
    canBeSold: boolean
    productType: string
    /** Variante: su base se edita en la plantilla (ProductPriceEditor), no en este formulario. */
    isVariant: boolean
    /** El formulario conoce los ajustes guardados: alta, o edición cargada con el bloque `pricing`. */
    knowsAdjustments: boolean
}

/**
 * `pricing` que envía el submit del producto, o `null` si no corresponde enviar precio.
 * Sin la lectura de ajustes se omite `adjustments`: el backend desactiva los que no vienen.
 */
export function pricingSubmitPayload(
    values: ProductPricingFormValues,
    ctx: PricingSubmitContext,
): ProductPricingWrite | Pick<ProductPricingWrite, "base"> | null {
    if (!ctx.canBeSold || ctx.isVariant) return null
    const payload = pricingPayload(values)
    return ctx.knowsAdjustments ? payload : { base: payload.base }
}
