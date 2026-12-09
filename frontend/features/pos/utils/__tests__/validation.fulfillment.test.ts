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
