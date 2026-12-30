import { describe, expect, it } from "vitest"
import { parseQuantityText, quantityText, roundQuantity } from "../quantity"

describe("cantidades escritas a mano", () => {
    it.each([
        ["250", 250], ["2,5", 2.5], ["2.5", 2.5], ["1.500", 1500], ["1.500,25", 1500.25], ["0.500", 0.5], [",5", 0.5], [" 3 ", 3],
    ])("lee %s", (text, expected) => { expect(parseQuantityText(text)).toBe(expected) })

    it.each(["", "0", "-3", "abc", "1,2,3", "1e5", "7801234567890"])("rechaza «%s»", (text) => {
        expect(parseQuantityText(text)).toBeNull()
    })

    it("muestra coma decimal y sin restos binarios", () => {
        expect(quantityText(0.1 + 0.2)).toBe("0,3")
        expect(roundQuantity(1.1 + 1)).toBe(2.1)
    })
})
