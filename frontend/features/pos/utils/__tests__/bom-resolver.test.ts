import { describe, expect, it } from "vitest"
import { resolveForProduct } from "../bom-resolver"
import type { Product } from "../../types"

describe("resolveForProduct", () => {
    it("keeps the component's own unit, not the line's, next to its stock", () => {
        const product = {
            id: 1,
            boms: [
                {
                    id: 1,
                    product: 1,
                    active: true,
                    lines: [{ id: 1, component: 100, quantity: 2, uom: 7, component_uom: 3, component_stock: 40 }],
                },
            ],
        } as unknown as Product

        expect(resolveForProduct(product).components[100]).toEqual({ stock: 40, uom: 3 })
    })
})
