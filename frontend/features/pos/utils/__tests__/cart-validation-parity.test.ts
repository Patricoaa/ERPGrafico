import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { calculateConsumption } from "../stock-calculator"
import type { BOM, BOMCache, CartItem, Product, UoM } from "../../types"

/**
 * Los mismos casos que resuelve el servidor (`backend/inventory/tests/test_cart_validation.py`):
 * si el cálculo del POS y el de `validate-cart/` se separan, uno de los dos tests falla (ADR-0237).
 */
interface Case {
    name: string
    storables: { id: number; stock: number; uom: number }[]
    manufacturables: {
        id: number
        uom: number
        yield: number
        lines: {
            component: number
            quantity: number
            uom: number
            substitutes: { component: number; priority: number; factor: number }[]
        }[]
    }[]
    cart: { product: number; quantity: number; uom: number }[]
    expected: { consumption: Record<string, number>; valid: boolean; short?: number[] }
}

const fixture = JSON.parse(
    readFileSync(resolve(__dirname, "../../../../../backend/inventory/tests/fixtures/cart_validation_parity.json"), "utf8"),
) as { uoms: { id: number; category: number; ratio: number }[]; cases: Case[] }

const uoms = fixture.uoms.map(u => ({ id: u.id, name: `u${u.id}`, category: u.category, ratio: String(u.ratio) })) as unknown as UoM[]

describe("POS · paridad de consumo con el servidor", () => {
    it.each(fixture.cases)("$name", async (c) => {
        const stock = new Map(c.storables.map(s => [s.id, s]))
        const products = [
            ...c.storables.map(s => ({ id: s.id, uom: s.uom, product_type: "STORABLE" })),
            ...c.manufacturables.map(m => ({ id: m.id, uom: m.uom, product_type: "MANUFACTURABLE", has_bom: true })),
        ] as unknown as Product[]
        const bomCache: BOMCache = {}
        for (const m of c.manufacturables) {
            bomCache[m.id] = {
                id: m.id,
                product: m.id,
                active: true,
                yield_quantity: m.yield,
                yield_uom: m.uom,
                lines: m.lines.map((l, i) => ({
                    id: i + 1,
                    component: l.component,
                    quantity: l.quantity,
                    uom: l.uom,
                    substitutes: l.substitutes.map(s => ({ component: s.component, priority: s.priority, quantity_factor: s.factor })),
                })),
            } as unknown as BOM
        }
        const cart = c.cart.map((i, n) => ({
            ...products.find(p => p.id === i.product)!,
            cartItemId: String(n),
            qty: i.quantity,
            uom: i.uom,
        })) as unknown as CartItem[]

        const consumption = await calculateConsumption(
            cart, products, uoms, bomCache, async () => null,
            async (id) => {
                const s = stock.get(id)
                return s ? { stock: s.stock, uom: s.uom } : null
            },
        )

        const got = Object.fromEntries(Object.entries(consumption).filter(([, v]) => v > 0))
        expect(Object.keys(got).sort()).toEqual(Object.keys(c.expected.consumption).sort())
        for (const [id, qty] of Object.entries(c.expected.consumption)) {
            expect(got[id]).toBeCloseTo(qty, 5)
        }
        const short = Object.entries(consumption)
            .filter(([id, qty]) => qty > (stock.get(Number(id))?.stock ?? 0) + 0.0001)
            .map(([id]) => Number(id))
            .sort()
        expect(short).toEqual([...(c.expected.short ?? [])].sort())
    })
})
