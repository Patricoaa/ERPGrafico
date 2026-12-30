import { useState } from "react"
import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { Step3_Delivery } from "../Step3_Delivery"
import type { CheckoutDeliveryData, SaleOrderLine } from "../../../types"

vi.mock("@/features/inventory", () => ({ useAllowedUoMsByProduct: () => new Map() }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...(await importOriginal<typeof import("@/components/shared")>()),
    PeriodValidationDateInput: () => null,
}))

const line = (product: number, product_type: string): SaleOrderLine => ({
    id: product, product, product_type, product_name: `Producto ${product}`, description: "",
    quantity: 4, uom: 1, uom_name: "Unidad", unit_price: 10, tax_rate: 19,
})

describe("Step3_Delivery", () => {
    it("keeps apart the quantities of the same product in two lines (#1014)", () => {
        let current: CheckoutDeliveryData = { type: "PARTIAL", date: null }
        const Harness = () => {
            const [data, setData] = useState(current)
            current = data
            const lines = [line(5, "SERVICE"), line(7, "STORABLE"), line(7, "STORABLE")]
            return <Step3_Delivery deliveryData={data} setDeliveryData={setData} orderLines={lines} />
        }
        render(<Harness />)

        const inputs = () => screen.getAllByLabelText<HTMLInputElement>("Cantidad a despachar — Producto 7")
        expect(inputs()).toHaveLength(2)
        fireEvent.change(inputs()[1], { target: { value: "3" } })
        fireEvent.blur(inputs()[1])

        expect(current.partialQuantities?.map((pq) => [pq.lineIndex, pq.dispatchedQty])).toEqual([[1, 0], [2, 3]])
        expect(inputs().map((input) => Number(input.value))).toEqual([0, 3])
    })
})
