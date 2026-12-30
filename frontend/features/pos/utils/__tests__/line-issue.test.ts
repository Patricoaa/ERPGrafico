import { describe, expect, it } from "vitest"
import { lineIssue } from "../line-issue"
import { canConfigureOrder, canQuickSale } from "../validation"
import { calculateMaxQty } from "../stock-calculator"
import type { CartItem } from "../../types"

const line = (over: Partial<CartItem> = {}): CartItem => ({
    id: 7, code: "P7", name: "Corchetera", cartItemId: "c1", qty: 6, product_type: "STORABLE", track_inventory: true,
    unit_price_net: 840, unit_price_gross: 1000, total_net: 5040, total_gross: 6000, ...over,
} as CartItem)
const workshop = { product_type: "MANUFACTURABLE", allows_immediate_delivery: false } as const

describe("lineIssue", () => {
    it("pedir más de lo disponible bloquea la venta rápida y el pedido", () => {
        expect(lineIssue(line(), 4)).toMatchObject({ kind: "stock", message: "Solo hay 4 disponibles.", blocksOrder: true })
        expect(canConfigureOrder([line()], { cart_c1: 4 }).allowed).toBe(false)
        expect(canQuickSale([line()], 1, { cart_c1: 4 }).allowed).toBe(false)
    })

    it("sin stock lo dice", () => {
        expect(lineIssue(line(), 0)?.message).toBe("No queda stock disponible.")
    })

    it("no bloquea si alcanza, si el límite aún no se calcula o si no hay límite", () => {
        for (const max of [6, undefined, Infinity]) expect(lineIssue(line(), max)).toBeNull()
    })

    it("no marca la fracción que se pierde al redondear el límite", () => {
        expect(lineIssue(line({ qty: 2.5 }), 2)).toBeNull()
        expect(lineIssue(line({ qty: 3 }), 2)?.kind).toBe("stock")
    })

    it("un producto de taller nunca bloquea el pedido por stock: el faltante se fabrica", () => {
        const custom = line({ ...workshop, track_inventory: false })
        const stocked = line({ ...workshop, qty_available: 2 })
        expect(lineIssue(custom, 1)).toMatchObject({ kind: "workshop", blocksOrder: false })
        expect(lineIssue(stocked, 2)).toMatchObject({ kind: "shortfall", blocksOrder: false })
        expect(canConfigureOrder([custom, stocked], { cart_c1: 1 }).allowed).toBe(true)
    })

    it("un fabricable de entrega inmediata sí depende de sus componentes", () => {
        expect(lineIssue(line({ product_type: "MANUFACTURABLE", allows_immediate_delivery: true }), 4)?.kind).toBe("stock")
    })

    it("el precio se avisa antes que el stock", () => {
        expect(lineIssue(line({ unit_price_gross: 0, unit_price_net: 0 }), 4)?.kind).toBe("price")
    })
})

describe("límite de una línea que no está en el catálogo cargado", () => {
    it("convierte desde la unidad del producto guardada en la línea", async () => {
        const uoms = [{ id: 1, name: "Ciento", category: 1, ratio: "100" }, { id: 2, name: "Unidad", category: 1, ratio: "1" }]
        const item = line({ qty: 250, uom: 2, base_uom: 1, qty_available: 5 })
        const max = await calculateMaxQty(item, [item], [], uoms, {}, () => Promise.resolve(null), () => Promise.resolve({}), "c1")
        expect(max).toBe(500)
    })
})
