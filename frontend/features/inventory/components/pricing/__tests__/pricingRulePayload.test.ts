import { describe, it, expect } from "vitest"
import { rulePriceFromGross } from "../pricingRulePayload"

describe("rulePriceFromGross (ADR-0151)", () => {
    it("bruto 1450 -> neto 1218", () => {
        expect(rulePriceFromGross("1450", 1.19)).toEqual({ gross: "1450", net: "1218" })
    })
    it("bruto vacío o inválido -> campos vacíos", () => {
        expect(rulePriceFromGross("", 1.19)).toEqual({ gross: "", net: "" })
        expect(rulePriceFromGross("abc", 1.19)).toEqual({ gross: "", net: "" })
    })
})
