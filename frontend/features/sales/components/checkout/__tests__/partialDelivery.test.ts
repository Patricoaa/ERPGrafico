import { describe, it, expect } from "vitest"
import { immediateLinesPayload, type PartialQuantity } from "../partialDelivery"
import type { SaleOrderLine } from "../../../types"

// The checkout reuses `id` for the product; a saved order keeps its line id in `line_id`.
const line = (product: number, line_id?: number): SaleOrderLine =>
    ({ id: product, product, line_id, description: "Volante", quantity: 4, uom: 1, unit_price: 10, tax_rate: 19 })
const choice = (lineIndex: number, productId: number, dispatchedQty: number): PartialQuantity =>
    ({ lineIndex, productId, dispatchedQty, uom: 1 })

describe("immediate lines of a partial delivery (#1014)", () => {
    it("addresses each line of a new sale by its position, even with a repeated product", () => {
        const lines = [line(7), line(8), line(7)]
        expect(immediateLinesPayload([choice(0, 7, 4), choice(1, 8, 0), choice(2, 7, 1)], lines, false)).toEqual([
            { line_index: 0, product_id: 7, quantity: 4, uom: 1 },
            { line_index: 2, product_id: 7, quantity: 1, uom: 1 },
        ])
    })

    it("addresses the lines of a saved order by their line id, never by the product", () => {
        expect(immediateLinesPayload([choice(1, 8, 2)], [line(7, 31), line(8, 32)], true)).toEqual([
            { line_id: 32, product_id: 8, quantity: 2, uom: 1 },
        ])
    })

    it("drops choices made before the cart changed", () => {
        expect(immediateLinesPayload([choice(0, 7, 4), choice(1, 8, 2)], [line(8)], false)).toEqual([])
        expect(immediateLinesPayload(undefined, [line(8)], false)).toEqual([])
    })
})
