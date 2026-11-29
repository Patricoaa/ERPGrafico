import { describe, expect, it } from "vitest"
import { isOpenPriceItem, parseEffectivePrice } from "../effectivePrice"
import type { Product } from "../../types"

describe("parseEffectivePrice (ADR-0163)", () => {
    it("OPEN es open", () => {
        expect(parseEffectivePrice({ source: "OPEN", price_gross: null, price_net: null })).toEqual({ kind: "open" })
    })

    it("fijo lee bruto y neto", () => {
        expect(parseEffectivePrice({ source: "BASE", price_gross: 1450, price_net: 1218 }))
            .toEqual({ kind: "fixed", gross: 1450, net: 1218 })
    })

    it("sin precio lanza", () => {
        expect(() => parseEffectivePrice({ source: "BASE" })).toThrow()
        expect(() => parseEffectivePrice(null)).toThrow()
    })
})

describe("isOpenPriceItem", () => {
    const products = [{ id: 7, price_mode: "OPEN" }, { id: 8, price_mode: "FIXED" }] as Product[]

    it("lee price_mode de la línea", () => {
        expect(isOpenPriceItem({ id: 8, price_mode: "OPEN" }, products)).toBe(true)
        expect(isOpenPriceItem({ id: 7, price_mode: "FIXED" }, products)).toBe(false)
    })

    it("borrador restaurado sin price_mode cae al catálogo", () => {
        expect(isOpenPriceItem({ id: 7 }, products)).toBe(true)
        expect(isOpenPriceItem({ id: 8 }, products)).toBe(false)
        expect(isOpenPriceItem({ id: 99 }, products)).toBe(false)
    })
})
