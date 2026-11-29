import { describe, expect, it } from "vitest"
import { validateCheckoutReady } from "../validation"
import type { CartItem, Product } from "../../types"

const line = (over: Partial<CartItem>): CartItem => ({
    id: 7, code: "P7", name: "Impresión", cartItemId: "c1", qty: 1,
    unit_price_net: 0, unit_price_gross: 0, total_net: 0, total_gross: 0, ...over,
} as CartItem)

describe("validateCheckoutReady · precio abierto", () => {
    it("línea OPEN sin precio bloquea el checkout", () => {
        const result = validateCheckoutReady([line({ price_mode: "OPEN" })], [])
        expect(result).toEqual({
            valid: false,
            error: "Hay productos de precio abierto sin precio. Asigne un precio unitario antes de continuar.",
        })
    })

    it("línea OPEN con precio pasa", () => {
        expect(validateCheckoutReady([line({ price_mode: "OPEN", unit_price_net: 840, unit_price_gross: 1000 })], []).valid).toBe(true)
    })

    it("borrador sin price_mode usa el catálogo", () => {
        const products = [{ id: 7, price_mode: "OPEN" }] as Product[]
        expect(validateCheckoutReady([line({})], products).valid).toBe(false)
    })
})
