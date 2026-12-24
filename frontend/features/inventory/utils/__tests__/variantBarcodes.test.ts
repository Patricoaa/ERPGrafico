import { describe, expect, it } from "vitest"
import type { Product } from "@/types/entities"
import { barcodeRows, filledBarcodes, repeatedCodes, sameBarcodes, withBarcode } from "../variantBarcodes"

const b = (code: string, description = "") => ({ code, description })
const variant = (id: number, ...codes: string[]) => ({ id, name: `V${id}`, barcodes: codes.map((c) => b(c)) }) as unknown as Product
const rowsOf = (...variants: Product[]) => barcodeRows(variants, (v) => v.barcodes ?? [])

describe("variantBarcodes (#851)", () => {
    it("una fila por código, y una vacía si no hay", () => {
        expect(rowsOf(variant(1, "a", "b"), variant(2)).map((r) => [r.key, r.code])).toEqual([["1:0", "a"], ["1:1", "b"], ["2:0", ""]])
    })

    it("cambia, agrega y quita conservando la descripción", () => {
        expect(withBarcode([b("a", "Caja")], 0, "z")).toEqual([b("z", "Caja")])
        expect(withBarcode([], 0, "z")).toEqual([b("z")])
        expect(withBarcode([b("a"), b("c")], 0, null)).toEqual([b("c")])
        expect(filledBarcodes([b(" a "), b("  ")])).toEqual([b("a")])
        expect(sameBarcodes([b("a")], [b("a", "Caja")])).toBe(false)
    })

    it("marca el código repetido sin distinguir mayúsculas y dice quién lo tiene", () => {
        expect(repeatedCodes(rowsOf(variant(1, "ab"), variant(2, "AB "), variant(3), variant(4)))).toEqual({ "2:0": "Repetido: ya está en V1" })
    })
})
