import { describe, expect, it } from "vitest"
import { canConfigureOrder, canQuickSale, validateCheckoutReady } from "../validation"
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

describe("canConfigureOrder · mismo criterio de precio que Venta rápida", () => {
    it("una línea sin precio deshabilita Configurar pedido con el motivo de Venta rápida", () => {
        const items = [line({ price_mode: "OPEN" }), line({ id: 8, cartItemId: "c2", unit_price_net: 840, unit_price_gross: 1000 })]
        expect(canConfigureOrder(items)).toEqual({ allowed: false, reason: canQuickSale(items, 1).reason })
    })

    it("con todas las líneas con precio se permite", () => {
        expect(canConfigureOrder([line({ price_mode: "OPEN", unit_price_net: 840, unit_price_gross: 1000 })])).toEqual({ allowed: true, reason: "" })
    })

    it("no exige cliente ni bloquea productos fabricables (eso sí lo pide Venta rápida)", () => {
        expect(canConfigureOrder([line({ unit_price_net: 840, unit_price_gross: 1000, requires_advanced_manufacturing: true })]).allowed).toBe(true)
    })
})
