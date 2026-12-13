import { describe, expect, it } from "vitest"

import { allowsStockMoves, isService, isStockedGoods, tracksStock } from "../product-traits"

// Mismas clases que backend/inventory/tests/test_product_traits.py (ADR-0215).
const cases = [
    { kind: "stocked", p: { product_type: "STORABLE", track_inventory: true }, service: false, stock: true, goods: true },
    { kind: "goods_untracked", p: { product_type: "STORABLE", track_inventory: false }, service: false, stock: false, goods: false },
    { kind: "consumable", p: { product_type: "CONSUMABLE", track_inventory: false }, service: false, stock: false, goods: false },
    { kind: "mfg_stocked", p: { product_type: "MANUFACTURABLE", track_inventory: true }, service: false, stock: true, goods: false },
    { kind: "mfg_on_demand", p: { product_type: "MANUFACTURABLE", track_inventory: false }, service: false, stock: false, goods: false },
    { kind: "service", p: { product_type: "SERVICE", track_inventory: false }, service: true, stock: false, goods: false },
    { kind: "subscription", p: { product_type: "SUBSCRIPTION", track_inventory: false }, service: true, stock: false, goods: false },
] as const

describe("product-traits", () => {
    it.each(cases)("$kind", ({ p, service, stock, goods }) => {
        expect(isService(p)).toBe(service)
        expect(tracksStock(p)).toBe(stock)
        expect(isStockedGoods(p)).toBe(goods)
    })

    it("un almacenable sin track_inventory en la respuesta se trata como con stock", () => {
        expect(isStockedGoods({ product_type: "STORABLE" })).toBe(true)
        expect(tracksStock({ product_type: "STORABLE" })).toBe(false)
    })

    it("allowsStockMoves depende solo del tipo", () => {
        expect(allowsStockMoves({ product_type: "STORABLE", track_inventory: false })).toBe(true)
        expect(allowsStockMoves({ product_type: "CONSUMABLE" })).toBe(false)
        expect(allowsStockMoves({})).toBe(false)
    })
})
