import { describe, expect, it } from "vitest"
import { calculateConsumption, calculateMaxQty, getBomYield } from "../stock-calculator"
import type { BOM, CartItem, Product, UoM } from "../../types"

const uoms = [
    { id: 1, name: "unidad", category: 1, ratio: "1" },
    { id: 2, name: "docena", category: 1, ratio: "12" },
] as UoM[]

const product = { id: 10, product_type: "MANUFACTURABLE", has_bom: true, uom: 1 } as unknown as Product

function bom(extra: Partial<BOM> = {}): BOM {
    return {
        id: 1,
        product: 10,
        active: true,
        lines: [{ id: 1, component: 100, quantity: 2, uom: 1 }],
        ...extra,
    }
}

const stockOf = (stock: number) => async () => ({ stock, uom: 1 })

describe("POS stock calculator · recipe yield", () => {
    it("reads the yield in the product unit", () => {
        expect(getBomYield(bom({ yield_quantity: 10 }), 1, uoms)).toBe(10)
        expect(getBomYield(bom({ yield_quantity: 1, yield_uom: 2 }), 1, uoms)).toBe(12)
        expect(getBomYield(bom(), 1, uoms)).toBe(1)
    })

    it("consumes per batch: 5 units of a recipe that makes 10 take half the line quantity", async () => {
        const item = { ...product, cartItemId: "a", qty: 5, uom: 1 } as unknown as CartItem
        const consumption = await calculateConsumption(
            [item], [product], uoms, { 10: bom({ yield_quantity: 10 }) }, async () => null, stockOf(100),
        )
        expect(consumption[100]).toBe(1)
    })

    it("allows batches × yield units", async () => {
        const max = await calculateMaxQty(
            product, [], [product], uoms, { 10: bom({ yield_quantity: 10 }) }, stockOf(10), async () => ({}),
        )
        expect(max).toBe(50)
    })

    it("treats a negative stock as no capacity and skips outsourced lines", async () => {
        const recipe = bom({
            lines: [
                { id: 1, component: 100, quantity: 2, uom: 1 },
                { id: 2, component: 200, quantity: 1, uom: 1, is_outsourced: true },
            ],
        })
        const fetch = async (id: number) => ({ stock: id === 100 ? -3 : 0, uom: 1 })
        const max = await calculateMaxQty(product, [], [product], uoms, { 10: recipe }, fetch, async () => ({}))
        expect(max).toBe(0)
        const fine = await calculateMaxQty(product, [], [product], uoms, { 10: recipe }, async (id) => ({ stock: id === 100 ? 6 : 0, uom: 1 }), async () => ({}))
        expect(fine).toBe(3)
    })
})
