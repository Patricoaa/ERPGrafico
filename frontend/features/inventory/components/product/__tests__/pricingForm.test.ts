import { describe, expect, it } from "vitest"
import type { ProductPricingRead } from "@/types/entities"
import { pricingFormFromRead, pricingPayload, inheritedAdjustments, pricingSubmitPayload } from "../pricingForm"
import { productSchema } from "../schema"

const read: ProductPricingRead = {
    base: { id: 7, mode: "FIXED", gross: 1450, net: 1218 },
    adjustments: [
        {
            id: 11, name: "Mayorista", uom: 1, operator: "GE", min_quantity: "10.000", max_quantity: null,
            rule_type: "FIXED", fixed_price_gross: "1200", discount_percentage: null,
            start_date: null, end_date: null, priority: 0, active: true,
        },
        {
            id: 12, name: "Promo", uom: 1, operator: "GE", min_quantity: "1.000", max_quantity: null,
            rule_type: "DISCOUNT_PERCENTAGE", fixed_price_gross: null, discount_percentage: "10.00",
            start_date: "2026-12-01", end_date: "2026-12-31", priority: 1, active: false,
        },
    ],
    inherited_adjustments: [
        {
            id: 20, name: "Papelería", uom: 1, operator: "GE", min_quantity: "100.000", max_quantity: null,
            rule_type: "DISCOUNT_PERCENTAGE", fixed_price_gross: null, discount_percentage: "5.00",
            scope: "category",
        },
    ],
}

function validProduct(overrides: Record<string, unknown> = {}) {
    return {
        name: "Tarjetas", category: "1", product_type: "SERVICE", uom: "1", sale_uom: "1",
        allowed_sale_uoms: ["1"], track_inventory: false, can_be_sold: true,
        pricing: { base: { mode: "FIXED", gross: 1000 }, adjustments: [] },
        ...overrides,
    }
}

function issuePaths(input: unknown): string[] {
    const result = productSchema.safeParse(input)
    return result.success ? [] : result.error.issues.map((i) => i.path.join("."))
}

describe("pricingForm", () => {
    it("round-trip conserva ids", () => {
        const payload = pricingPayload(pricingFormFromRead(read))
        expect(payload.base).toEqual({ id: 7, mode: "FIXED", gross: 1450 })
        expect(payload.adjustments.map((a) => [a.id, a.active])).toEqual([[11, true], [12, false]])
    })

    it("las variantes de una regla viajan de ida y vuelta, y elegir ninguna no es válido (ADR-0248)", () => {
        const [rule] = read.adjustments
        const targeted = pricingFormFromRead({ ...read, adjustments: [{ ...rule, variants: [31, 32] }, rule] })
        expect(pricingPayload(targeted).adjustments.map((a) => a.variants)).toEqual([[31, 32], null])
        const none = { ...targeted.adjustments[0], variants: [] }
        expect(issuePaths(validProduct({ pricing: { base: { mode: "FIXED", gross: 1000 }, adjustments: [none] } }))).toContain("pricing.adjustments.0.variants")
    })

    it("OPEN no envía gross", () => {
        const payload = pricingPayload({ base: { mode: "OPEN", id: 3 }, adjustments: [] })
        expect(payload.base).toEqual({ id: 3, mode: "OPEN" })
    })

    it("el payload no tiene claves *_net ni fixed_price", () => {
        const payload = pricingPayload(pricingFormFromRead(read))
        const keys = [...Object.keys(payload.base ?? {}), ...payload.adjustments.flatMap((a) => Object.keys(a))]
        expect(keys.filter((k) => k.endsWith("_net") || k === "net" || k === "fixed_price")).toEqual([])
    })

    it("gross se redondea", () => {
        const payload = pricingPayload({ base: { mode: "FIXED", gross: 1450.6 }, adjustments: [] })
        expect(payload.base).toEqual({ mode: "FIXED", gross: 1451 })
    })

    it("sin lectura: base FIXED vacía", () => {
        expect(pricingFormFromRead(undefined)).toEqual({ base: { mode: "FIXED", gross: 0 }, adjustments: [] })
    })

    it("las heredadas salen de la lectura", () => {
        expect(inheritedAdjustments(read).map((r) => [r.id, r.scope])).toEqual([[20, "category"]])
        expect(inheritedAdjustments(undefined)).toEqual([])
    })

    it("productSchema exige base si can_be_sold", () => {
        expect(issuePaths(validProduct())).toEqual([])
        expect(issuePaths(validProduct({ pricing: { base: { mode: "FIXED", gross: 0 }, adjustments: [] } })))
            .toContain("pricing.base.gross")
        expect(issuePaths(validProduct({ pricing: { base: null, adjustments: [] } }))).toContain("pricing.base")
        expect(issuePaths(validProduct({ pricing: { base: { mode: "OPEN" }, adjustments: [] } }))).toEqual([])
    })

    it("no vendible no exige base", () => {
        expect(issuePaths(validProduct({ can_be_sold: false, pricing: { base: null, adjustments: [] } })))
            .not.toContain("pricing.base")
    })

    it("un servicio vendible también exige base (ADR-0215: ya no hay tipo suscripción)", () => {
        expect(issuePaths(validProduct({ product_type: "SERVICE", pricing: { base: null, adjustments: [] } })))
            .toContain("pricing.base")
    })

    it("productSchema no tiene sale_price ni is_dynamic_pricing", () => {
        const parsed = productSchema.safeParse(validProduct({ sale_price: 5, is_dynamic_pricing: true }))
        expect(parsed.success).toBe(true)
        const data = parsed.success ? (parsed.data as Record<string, unknown>) : {}
        expect(data).not.toHaveProperty("sale_price")
        expect(data).not.toHaveProperty("is_dynamic_pricing")
        expect(data).not.toHaveProperty("uom_prices")
    })

    it("una variante no exige base en el formulario del producto", () => {
        expect(issuePaths(validProduct({ parent_template: "9", pricing: { base: { mode: "FIXED", gross: 0 }, adjustments: [] } })))
            .not.toContain("pricing.base.gross")
    })
})

describe("pricingSubmitPayload", () => {
    const values = pricingFormFromRead(read)
    const ctx = { canBeSold: true, productType: "SERVICE", isVariant: false, knowsAdjustments: true }

    it("producto vendible envía base y ajustes", () => {
        expect(pricingSubmitPayload(values, ctx)).toEqual(pricingPayload(values))
    })

    it("una variante o un no vendible no envían precio", () => {
        expect(pricingSubmitPayload(values, { ...ctx, isVariant: true })).toBeNull()
        expect(pricingSubmitPayload(values, { ...ctx, canBeSold: false })).toBeNull()
    })

    it("sin la lectura de ajustes no se envían (el backend desactivaría los existentes)", () => {
        const payload = pricingSubmitPayload(values, { ...ctx, knowsAdjustments: false })
        expect(payload).toEqual({ base: { id: 7, mode: "FIXED", gross: 1450 } })
        expect(payload).not.toHaveProperty("adjustments")
    })
})
