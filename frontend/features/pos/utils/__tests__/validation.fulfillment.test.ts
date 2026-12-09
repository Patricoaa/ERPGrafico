import { describe, expect, it } from "vitest"
import { canQuickSale, hasWorkshopItems, requiresManufacturingStep } from "../validation"
import type { CartItem } from "../../types"

const line = (over: Partial<CartItem>): CartItem => ({
    id: 7, code: "P7", name: "Fotocopia", cartItemId: "c1", qty: 1,
    unit_price_net: 84, unit_price_gross: 100, total_net: 84, total_gross: 100, ...over,
} as CartItem)

const photocopy = line({ product_type: "MANUFACTURABLE", mfg_auto_finalize: true })
const calendar = line({ product_type: "MANUFACTURABLE", requires_advanced_manufacturing: true })

describe("fabricación en el POS (ADR-0204)", () => {
    it("una fotocopia muestra el paso Fabricación pero no bloquea la venta rápida", () => {
        expect(requiresManufacturingStep([photocopy])).toBe(true)
        expect(hasWorkshopItems([photocopy])).toBe(false)
        expect(canQuickSale([photocopy], 1).allowed).toBe(true)
    })

    it("un producto de taller bloquea la venta rápida", () => {
        expect(hasWorkshopItems([calendar])).toBe(true)
        expect(canQuickSale([calendar], 1).allowed).toBe(false)
    })

    it("una fotocopia con etapas agregadas va al taller", () => {
        const designed = line({ ...photocopy, manufacturing_data: { phases: { prepress: true } } })
        expect(hasWorkshopItems([designed])).toBe(true)
        expect(canQuickSale([designed], 1).allowed).toBe(false)
    })

    it("sin fabricables no hay paso Fabricación", () => {
        expect(requiresManufacturingStep([line({ product_type: "STORABLE" })])).toBe(false)
    })
})

describe("fabricable con inventario en el POS (ADR-0204, fase 3)", () => {
    const calendar = (over: Partial<CartItem>) =>
        line({ product_type: "MANUFACTURABLE", requires_advanced_manufacturing: true, track_inventory: true, ...over })

    it("con stock suficiente sale de bodega y admite venta rápida", () => {
        const items = [calendar({ qty: 5, qty_available: 10 })]
        expect(hasWorkshopItems(items)).toBe(false)
        expect(canQuickSale(items, 1).allowed).toBe(true)
    })

    it("con faltante no admite venta rápida", () => {
        expect(canQuickSale([calendar({ qty: 15, qty_available: 10 })], 1).allowed).toBe(false)
    })

    it("con especificaciones propias va al taller", () => {
        const custom = calendar({ qty: 1, qty_available: 10, manufacturing_data: { design_needed: true } })
        expect(hasWorkshopItems([custom])).toBe(true)
    })
})
