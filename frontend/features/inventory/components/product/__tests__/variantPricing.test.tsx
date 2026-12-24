import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import { useForm } from "react-hook-form"
import { Form } from "@/components/ui/form"
import type { PricingBaseRead, ProductPricingRead } from "@/types/entities"
import type { VariantPricingBase } from "../schema"
import { bulkVariantUpdates, editedVariants, finalVariantPrice, templateAdjustments, variantBaseFromList, variantPricingPayload } from "../variantPricing"
import { VariantPriceBaseSection } from "../VariantPriceBaseSection"
import { applyApiFieldErrors } from "@/lib/errors"

vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))

const adjustment = { uom: 1, operator: "GE", min_quantity: "12", max_quantity: null, rule_type: "DISCOUNT_PERCENTAGE", fixed_price_gross: null, discount_percentage: "10" } as const
const templatePricing: ProductPricingRead = {
    base: null,
    adjustments: [{ ...adjustment, id: 30, name: "Docena", active: true }, { ...adjustment, id: 31, name: "Vieja", active: false }],
    inherited_adjustments: [],
}

function Harness({ base, templateBase }: { base: VariantPricingBase; templateBase: PricingBaseRead | null }) {
    const form = useForm<{ base: VariantPricingBase }>({ defaultValues: { base } })
    return (
        <Form {...form}>
            <VariantPriceBaseSection control={form.control} name="base" templateBase={templateBase} />
        </Form>
    )
}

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

    it("solo los ajustes vigentes de la plantilla aplican a la variante", () => {
        expect(templateAdjustments(templatePricing).map((r) => r.id)).toEqual([30])
        expect(templateAdjustments(undefined)).toEqual([])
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

    it("bulk arma variant_updates solo con id+pricing", () => {
        const updates = bulkVariantUpdates([{ id: 1 }, { id: 2 }], { mode: "FIXED", id: null, gross: 1500 })
        expect(updates).toEqual([
            { id: 1, pricing: { base: { mode: "FIXED", gross: 1500 } } },
            { id: 2, pricing: { base: { mode: "FIXED", gross: 1500 } } },
        ])
        expect(updates.flatMap((u) => Object.keys(u))).toEqual(["id", "pricing", "id", "pricing"])
    })

    it("error variant_updates.0.pricing.base.gross se aplica al campo", () => {
        const setError = vi.fn()
        const error = { response: { status: 400, data: { error: { message: "x", code: "validation_error", details: { "variant_updates.0.pricing.base.gross": ["Obligatorio"] } } } } }
        expect(applyApiFieldErrors(error, setError, { prefix: "variant_updates.0.pricing." })).toEqual(["base.gross"])
        expect(setError).toHaveBeenCalledWith("base.gross", { type: "server", message: "Obligatorio" })
    })
})

describe("VariantPriceBaseSection", () => {
    it("Recargo con plantilla OPEN muestra precio abierto heredado", () => {
        render(<Harness base={{ mode: "SURCHARGE", id: 4, gross: 300 }} templateBase={{ id: 1, mode: "OPEN", gross: null, net: null }} />)
        expect(screen.getByText(/precio abierto \(heredado\)/i)).toBeTruthy()
    })

    it("Recargo con plantilla fija muestra plantilla + recargo = total", () => {
        render(<Harness base={{ mode: "SURCHARGE", id: 4, gross: 300 }} templateBase={{ id: 1, mode: "FIXED", gross: 1000, net: 840 }} />)
        expect(screen.getByTestId("variant-price-summary").textContent).toMatch(/1\.000.*300.*1\.300/)
    })

    it("Hereda muestra el precio de la plantilla", () => {
        render(<Harness base={{ mode: "INHERIT", id: null }} templateBase={{ id: 1, mode: "FIXED", gross: 1000, net: 840 }} />)
        expect(screen.getByTestId("variant-price-summary").textContent).toMatch(/1\.000/)
        expect(screen.getByRole("radio", { name: "Hereda" }).getAttribute("data-state")).toBe("on")
    })
})
