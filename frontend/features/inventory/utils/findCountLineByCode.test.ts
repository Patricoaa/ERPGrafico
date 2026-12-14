import { describe, expect, it } from "vitest"
import type { InventoryCountLine } from "../types"
import { findCountLineByCode } from "./findCountLineByCode"

const line = (id: number, extra: Partial<InventoryCountLine>) => ({ id, ...extra }) as InventoryCountLine

describe("findCountLineByCode", () => {
    const lines = [
        line(1, { product_code: "abc-9", product_internal_code: "INS-0001" }),
        line(2, { product_code: "", product_barcodes: [{ code: "ABC-9", description: "" }] }),
    ]

    it("prefiere el código de barras al SKU, sin distinguir mayúsculas", () => {
        expect(findCountLineByCode(lines, "Abc-9")?.id).toBe(2)
    })

    it("también reconoce el código interno", () => {
        expect(findCountLineByCode(lines, " ins-0001 ")?.id).toBe(1)
    })

    it("sin coincidencia o sin texto, undefined", () => {
        expect(findCountLineByCode(lines, "zzz")).toBeUndefined()
        expect(findCountLineByCode(lines, "")).toBeUndefined()
    })
})
