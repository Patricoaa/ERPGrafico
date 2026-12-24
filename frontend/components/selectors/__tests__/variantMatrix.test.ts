import { describe, it, expect } from "vitest"
import type { BaseProduct } from "@/features/inventory"
import { variantMatrix } from "../ProductGridPicker/variantMatrix"

let nextId = 1
const ids = new Map<string, number>()
const idOf = (value: string) => ids.get(value) ?? ids.set(value, ids.size + 100).get(value)!
const variant = (attributes: Record<string, string>): BaseProduct => ({
    id: nextId++, code: "", name: Object.values(attributes).join(" "),
    attribute_values_data: Object.entries(attributes).map(([attribute_name, value]) => ({ id: idOf(`${attribute_name}:${value}`), attribute_name, value })),
})

describe("variantMatrix", () => {
    it("cruza dos atributos: columnas el de menos valores, en orden natural", () => {
        const variants = ["100", "80", "300"].flatMap((g) => ["Mate", "Brillante"].map((t) => variant({ Gramaje: g, Terminación: t })))
        const matrix = variantMatrix(variants)!
        expect(matrix.rowName).toBe("Gramaje")
        expect(matrix.rows.map((r) => r.value)).toEqual(["80", "100", "300"])
        expect(matrix.columns.map((c) => c.value)).toEqual(["Brillante", "Mate"])
        expect(matrix.at(matrix.rows[0], matrix.columns[1])?.name).toBe("80 Mate")
    })

    it("deja vacía la combinación que no existe", () => {
        const matrix = variantMatrix([variant({ A: "1", B: "x" }), variant({ A: "2", B: "y" })])!
        expect(matrix.at(matrix.rows[0], matrix.columns[1])).toBeUndefined()
    })

    it.each([
        ["un atributo", [variant({ A: "1" }), variant({ A: "2" })]],
        ["tres atributos", [variant({ A: "1", B: "x", C: "k" }), variant({ A: "2", B: "y", C: "l" })]],
        ["atributos mezclados", [variant({ A: "1", B: "x" }), variant({ A: "2", C: "k" })]],
        ["un eje de un solo valor", [variant({ A: "1", B: "x" }), variant({ A: "2", B: "x" })]],
        ["demasiadas columnas", [1, 2, 3, 4, 5, 6].map((n) => variant({ A: String(n), B: String(n) }))],
        ["sin variantes", []],
    ])("no aplica con %s", (_name, variants) => {
        expect(variantMatrix(variants)).toBeNull()
    })
})
