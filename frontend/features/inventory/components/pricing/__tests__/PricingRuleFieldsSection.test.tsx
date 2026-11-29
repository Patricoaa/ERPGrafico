import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { useForm } from "react-hook-form"
import { Form } from "@/components/ui/form"
import type { PricingAdjustmentFormValues } from "../../product/schema"
import { PricingRuleFieldsSection } from "../PricingRuleFieldsSection"

vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))

const uoms = [{ id: 1, name: "Unidad", category: 1, ratio: 1 }]

function row(overrides: Partial<PricingAdjustmentFormValues> = {}): PricingAdjustmentFormValues {
    return {
        name: "Mayorista", uom: 1, operator: "GE", min_quantity: "10", max_quantity: null,
        rule_type: "FIXED", fixed_price_gross: "1200", discount_percentage: null,
        start_date: null, end_date: null, priority: 0, active: true, ...overrides,
    }
}

interface Values { pricing: { adjustments: PricingAdjustmentFormValues[] } }

let latest: Values | null = null

/** LabeledInput es un fieldset con legend: el nombre accesible es el del grupo. */
const field = (name: RegExp): HTMLInputElement => {
    const input = screen.getByRole("group", { name }).querySelector("input")
    if (!input) throw new Error(`sin input en ${name}`)
    return input
}
const queryField = (name: RegExp) => screen.queryByRole("group", { name })

function Harness({ rows, index }: { rows: PricingAdjustmentFormValues[]; index: number }) {
    const form = useForm<Values>({ defaultValues: { pricing: { adjustments: rows } } })
    latest = form.watch()
    return (
        <Form {...form}>
            <PricingRuleFieldsSection control={form.control} prefix={`pricing.adjustments.${index}`} uoms={uoms} />
        </Form>
    )
}

describe("PricingRuleFieldsSection", () => {
    it("escribe en la ruta con prefijo", () => {
        render(<Harness rows={[row(), row({ name: "Segunda", fixed_price_gross: null })]} index={1} />)
        fireEvent.change(field(/Precio \(Bruto\)/), { target: { value: "1450" } })
        expect(latest?.pricing.adjustments[1].fixed_price_gross).toBe("1450")
        expect(latest?.pricing.adjustments[0].fixed_price_gross).toBe("1200")
        expect(screen.getByTestId("pricing-rule-net").textContent).toMatch(/1\.218/)
    })

    it("DISCOUNT_PERCENTAGE oculta el precio", () => {
        render(<Harness rows={[row({ rule_type: "DISCOUNT_PERCENTAGE", fixed_price_gross: null, discount_percentage: "10" })]} index={0} />)
        expect(queryField(/Precio \(Bruto\)/)).toBeNull()
        expect(field(/Descuento \(%\)/)).toBeTruthy()
    })

    it("BT muestra max_quantity", () => {
        const { unmount } = render(<Harness rows={[row()]} index={0} />)
        expect(queryField(/^Hasta/)).toBeNull()
        unmount()
        render(<Harness rows={[row({ operator: "BT", max_quantity: "50" })]} index={0} />)
        expect(field(/^Hasta/)).toBeTruthy()
    })
})
