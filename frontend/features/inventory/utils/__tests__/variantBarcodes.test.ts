import { describe, expect, it } from "vitest"
import { filledBarcodes, normalizeCode, sameBarcodes, withBarcode } from "../variantBarcodes"

const b = (code: string, description = "") => ({ code, description })

describe("variantBarcodes (#851)", () => {
    it("cambia, agrega y quita conservando la descripción", () => {
        expect(withBarcode([b("a", "Caja")], 0, "z")).toEqual([b("z", "Caja")])
        expect(withBarcode([], 0, "z")).toEqual([b("z")])
        expect(withBarcode([b("a"), b("c")], 0, null)).toEqual([b("c")])
        expect(filledBarcodes([b(" a "), b("  ")])).toEqual([b("a")])
        expect(sameBarcodes([b("a")], [b("a", "Caja")])).toBe(false)
    })

    it("compara los códigos sin distinguir mayúsculas ni espacios", () => {
        expect(normalizeCode(" AB ")).toBe("ab")
    })
})
