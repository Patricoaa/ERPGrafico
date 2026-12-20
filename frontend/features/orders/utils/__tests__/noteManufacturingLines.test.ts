import { describe, expect, it } from "vitest"
import type { NoteLineItem } from "@/features/notes"
import { applyStepLines, toStepLines } from "../noteManufacturingLines"

const line = (over: Partial<NoteLineItem>): NoteLineItem => ({
    lineId: 1, productId: 10, productName: "Talonario", originalQuantity: 1,
    noteQuantity: 1, noteUnitPrice: 4500, taxAmountPerUnit: 855, ...over,
})

describe("toStepLines", () => {
    it("traduce los rasgos del producto a lo que lee el paso de fabricación", () => {
        const [l] = toStepLines([line({ productType: "MANUFACTURABLE", allowsImmediateDelivery: false, trackInventory: false })])
        expect(l).toMatchObject({
            note_line_id: 1, id: 10, product_type: "MANUFACTURABLE", allows_immediate_delivery: false,
            product_name: "Talonario", quantity: 1, total_gross: 5355,
        })
    })

    it("omite lo que no entra en la nota o no es fabricable", () => {
        const out = toStepLines([
            line({ lineId: 1, productType: "MANUFACTURABLE", noteQuantity: 0 }),
            line({ lineId: 2, productType: "SERVICE" }),
            line({ lineId: 3, productType: "MANUFACTURABLE" }),
        ])
        expect(out.map((l) => l.note_line_id)).toEqual([3])
    })
})

describe("applyStepLines", () => {
    it("devuelve la configuración a su línea de nota sin tocar las demás", () => {
        const lines = [line({ lineId: 1, productType: "SERVICE" }), line({ lineId: 3, productType: "MANUFACTURABLE" })]
        const [step] = toStepLines(lines)
        const out = applyStepLines(lines, [{ ...step, manufacturing_data: { description: "Con logo" } }])
        expect(out[0]).toBe(lines[0])
        expect(out[1].manufacturingData).toEqual({ description: "Con logo" })
    })

    it("quita la configuración cuando el paso la descarta", () => {
        const lines = [line({ productType: "MANUFACTURABLE", manufacturingData: { description: "x" } })]
        const [step] = toStepLines(lines)
        expect(applyStepLines(lines, [{ ...step, manufacturing_data: undefined }])[0].manufacturingData).toBeUndefined()
    })
})
