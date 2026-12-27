import { describe, expect, it } from "vitest"

import { parseUnitCost, purchaseLineNet, purchaseTotals } from "../purchaseTotals"

describe("purchaseTotals", () => {
    it("conserva hasta dos decimales del costo", () => {
        expect(parseUnitCost("100.4")).toBe(100.4)
        expect(parseUnitCost("100.456")).toBe(100.46)
        expect(parseUnitCost("")).toBe(0)
    })

    it("redondea cada línea al peso, con la mitad hacia arriba", () => {
        expect(purchaseLineNet({ quantity: 3, unitCost: 100.5 })).toBe(302)
        expect(purchaseLineNet({ quantity: 5, unitCost: 100.1 })).toBe(501)
        expect(purchaseLineNet({ quantity: 1, unitCost: 100.4 })).toBe(100)
    })

    it("da los mismos totales que el servidor", () => {
        const lines = [{ quantity: 3, unitCost: 100.5 }, { quantity: 1, unitCost: 100.5 }]
        expect(purchaseTotals(lines, 19)).toEqual({ net: 403, tax: 77, total: 480 })
        expect(purchaseTotals(lines, 0)).toEqual({ net: 403, tax: 0, total: 403 })
    })
})
