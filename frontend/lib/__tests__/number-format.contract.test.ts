import { describe, expect, it } from "vitest"
import { formatMoney, formatPercent } from "@/lib/money"
import { formatTimeWith } from "@/lib/utils"

/** P2-6: un solo formato — signo delante del símbolo, coma decimal, 24 h. */
describe("formato numérico único", () => {
    it("el signo negativo va delante del símbolo", () => {
        expect(formatMoney(-4590)).toBe("-$4.590")
        expect(formatMoney(4590)).toBe("$4.590")
        expect(formatMoney(-162338)).toBe("-$162.338")
    })

    it("un monto que redondea a cero no lleva signo", () => {
        expect(formatMoney(-0.2)).toBe("$0")
    })

    it("los porcentajes llevan coma decimal", () => {
        expect(formatPercent(36.04, 1)).toBe("36,0%")
        expect(formatPercent(-14944.6, 1)).toBe("-14.944,6%")
        expect(formatPercent(null)).toBe("—")
    })

    it("la hora es de 24 h", () => {
        const d = new Date(2026, 0, 1, 15, 5)
        expect(formatTimeWith(d)).toBe("15:05")
        expect(formatTimeWith(d)).not.toMatch(/[ap]\. ?m\./)
    })
})
