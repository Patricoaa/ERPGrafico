import { describe, expect, it } from "vitest"
import { describeGeneration } from "../variantGeneration"

describe("describeGeneration", () => {
    it("solo creadas", () => {
        expect(describeGeneration({ created: 3, skipped: 0, skipped_archived: 0 })).toEqual({ title: "Se crearon 3 variantes", description: undefined })
    })
    it("separa las que ya existían de las archivadas", () => {
        expect(describeGeneration({ created: 1, skipped: 3, skipped_archived: 1 })).toEqual({
            title: "Se creó 1 variante",
            description: "2 ya existían. 1 está archivada: restáurala desde «Ver archivadas».",
        })
    })
    it("no anuncia éxito si no se creó ninguna", () => {
        expect(describeGeneration({ created: 0, skipped: 2, skipped_archived: 2 }).title).toBe("No se creó ninguna variante")
    })
})
