import { describe, expect, it } from "vitest"
import { getValueKind } from "@/components/entity-view"
import type { Product } from "../../types"
import { productListPrice, productEntity } from "../product.entity"

const product = (over: Partial<Product>): Product => ({ id: 1, name: "Tarjeta", uom_name: "Unidad", ...over } as Product)

describe("price column (ADR-0163)", () => {
    it("price column shows Abierto for OPEN", () => {
        const value = productListPrice(product({ price_mode: "OPEN", list_price_gross: null }))
        expect(value.kind).toBe("dynamic")
        expect(getValueKind("productPrice").format(value, {})).toBe("Abierto")
    })

    it("FIXED muestra el bruto de lista", () => {
        expect(productListPrice(product({ price_mode: "FIXED", list_price_gross: "1450" })))
            .toEqual({ kind: "fixed", gross: 1450, unit: "unidad" })
    })

    it("plantilla con variantes muestra desde la más barata", () => {
        expect(productListPrice(product({ has_variants: true, min_variant_price_gross: "900", price_mode: "FIXED", list_price_gross: "1000" })))
            .toEqual({ kind: "from", gross: 900, unit: "unidad" })
    })

    it("la columna ordena por list_price_gross", () => {
        expect(productEntity.fields.price.orderBy).toBe("list_price_gross")
    })
})
