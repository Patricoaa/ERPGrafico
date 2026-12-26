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

describe("POS stock calculator · equivalent materials (ADR-0237)", () => {
    // Primary 100 and equivalent 200 (needs 1.5× per batch); 2 of the line per batch.
    const withEquivalent = bom({
        lines: [{
            id: 1, component: 100, quantity: 2, uom: 1,
            substitutes: [{ component: 200, priority: 1, quantity_factor: 1.5 }],
        }],
    })
    const stocks: Record<number, number> = { 100: 4, 200: 6 }
    const fetch = async (id: number) => ({ stock: stocks[id] ?? 0, uom: 1 })

    it("adds what the equivalents allow: 4/2 + 6/3 = 4 units", async () => {
        const max = await calculateMaxQty(product, [], [product], uoms, { 10: withEquivalent }, fetch, async () => ({}))
        expect(max).toBe(4)
    })

    it("allows a sale when only the equivalent has stock", async () => {
        const onlyEquivalent = async (id: number) => ({ stock: id === 200 ? 6 : 0, uom: 1 })
        const max = await calculateMaxQty(product, [], [product], uoms, { 10: withEquivalent }, onlyEquivalent, async () => ({}))
        expect(max).toBe(2)
    })

    it("draws from the primary first and the equivalent only for the rest", async () => {
        const item = { ...product, cartItemId: "a", qty: 3, uom: 1 } as unknown as CartItem
        const consumption = await calculateConsumption([item], [product], uoms, { 10: withEquivalent }, async () => null, fetch)
        // 3 batches: 2 from the primary (4 units), 1 from the equivalent (3 units).
        expect(consumption[100]).toBe(4)
        expect(consumption[200]).toBe(3)
    })

    it("leaves the shortfall on the primary when nothing covers it", async () => {
        const item = { ...product, cartItemId: "a", qty: 10, uom: 1 } as unknown as CartItem
        const consumption = await calculateConsumption([item], [product], uoms, { 10: withEquivalent }, async () => null, fetch)
        expect(consumption[100]).toBeGreaterThan(stocks[100])
    })

    it("counts what other cart items already took from the equivalent", async () => {
        const other = { ...product, cartItemId: "o", qty: 3, uom: 1 } as unknown as CartItem
        const consumption = (items: CartItem[], ignore?: string) =>
            calculateConsumption(items.filter(i => i.cartItemId !== ignore), [product], uoms, { 10: withEquivalent }, async () => null, fetch)
        const max = await calculateMaxQty(product, [other], [product], uoms, { 10: withEquivalent }, fetch, consumption)
        expect(max).toBe(1) // 4 - 3 already in the cart
    })
})

describe("POS stock calculator · variants outside the loaded catalog", () => {
    const none = async () => ({})
    const variant = (extra: Partial<Product>) => ({ id: 77, product_type: "STORABLE", uom: 1, ...extra }) as Product

    it("limits a variant by its own availability", async () => {
        expect(await calculateMaxQty(variant({ track_inventory: true, qty_available: 4 }), [], [], uoms, {}, stockOf(0), none)).toBe(4)
        expect(await calculateMaxQty(variant({ track_inventory: true, qty_available: 4 }), [], [], uoms, {}, stockOf(0), async () => ({ 77: 3 }))).toBe(1)
    })

    it("does not limit untracked goods or items without the figure", async () => {
        expect(await calculateMaxQty(variant({ track_inventory: false, qty_available: 0 }), [], [], uoms, {}, stockOf(0), none)).toBe(Infinity)
        expect(await calculateMaxQty(variant({}), [], [], uoms, {}, stockOf(0), none)).toBe(Infinity)
    })
})
