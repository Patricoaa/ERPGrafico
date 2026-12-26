import { describe, expect, it } from "vitest"
import { formatCompactMoney } from "@/lib/money"

/** P2-9: las marcas de un eje son cortas ($800 M), no el monto completo que se pisa. */
describe("formatCompactMoney", () => {
    it.each([
        [800_000_000, "$800 M"],
        [1_200_000_000, "$1,2 MM"],
        [45_000, "$45 mil"],
        [2_500_000, "$2,5 M"],
        [9_500, "$9.500"],
        [0, "$0"],
        [-3_000_000, "-$3 M"],
    ])("%s → %s", (value, text) => {
        expect(formatCompactMoney(value)).toBe(text)
    })

    it("sin dato devuelve el guion", () => {
        expect(formatCompactMoney(null)).toBe("—")
    })
})
