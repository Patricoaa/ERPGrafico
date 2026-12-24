import { describe, expect, it, vi } from "vitest"
import { editedVariants, finalVariantPrice, variantBaseFromList, variantPricingPayload } from "../variantPricing"
import { applyApiFieldErrors } from "@/lib/errors"

describe("variantPricing", () => {
    it("payload INHERIT sin gross", () => {
        expect(variantPricingPayload({ mode: "INHERIT", id: null })).toEqual({ pricing: { base: { mode: "INHERIT" } } })
    })

    it("payload SURCHARGE con recargo", () => {
        expect(variantPricingPayload({ mode: "SURCHARGE", id: 5, gross: 300.4 }))
            .toEqual({ pricing: { base: { id: 5, mode: "SURCHARGE", gross: 300 } } })
    })

    it("lectura: sin base propia es INHERIT; con base conserva id y monto", () => {
        expect(variantBaseFromList({ own_base: null })).toEqual({ mode: "INHERIT", id: null })
        expect(variantBaseFromList({})).toEqual({ mode: "INHERIT", id: null })
        expect(variantBaseFromList({ own_base: { id: 8, mode: "FIXED", gross: 2000 } })).toEqual({ mode: "FIXED", id: 8, gross: 2000 })
        expect(variantBaseFromList({ own_base: { id: 9, mode: "SURCHARGE", gross: -300 } })).toEqual({ mode: "SURCHARGE", id: 9, gross: -300 })
    })

    it("precio final según el modo y la base de la plantilla", () => {
        const fixed = { mode: "FIXED", gross: 1000 } as const
        expect(finalVariantPrice({ mode: "INHERIT" }, fixed)).toBe(1000)
        expect(finalVariantPrice({ mode: "SURCHARGE", gross: -200 }, fixed)).toBe(800)
        expect(finalVariantPrice({ mode: "FIXED", gross: 700 }, { mode: "OPEN" })).toBe(700)
        expect(finalVariantPrice({ mode: "SURCHARGE", gross: 200 }, { mode: "OPEN" })).toBeNull()
        expect(finalVariantPrice({ mode: "INHERIT" }, null)).toBeNull()
    })

    it("las variantes editadas recuperan su id", () => {
        expect(editedVariants({ v12: { base: { mode: "INHERIT" } } })).toEqual([{ id: 12, key: "v12", base: { mode: "INHERIT" } }])
    })

    it("error variant_updates.0.pricing.base.gross se aplica al campo", () => {
        const setError = vi.fn()
        const error = { response: { status: 400, data: { error: { message: "x", code: "validation_error", details: { "variant_updates.0.pricing.base.gross": ["Obligatorio"] } } } } }
        expect(applyApiFieldErrors(error, setError, { prefix: "variant_updates.0.pricing." })).toEqual(["base.gross"])
        expect(setError).toHaveBeenCalledWith("base.gross", { type: "server", message: "Obligatorio" })
    })
})
