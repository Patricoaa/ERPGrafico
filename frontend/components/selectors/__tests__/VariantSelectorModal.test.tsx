import { render, screen } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import React from "react"

import { VariantSelectorModal } from "../ProductGridPicker/VariantSelectorModal"

vi.mock("@/features/inventory", () => ({
    useVariants: () => ({
        isLoading: false,
        variants: [
            // SURCHARGE: el cobrado (effective_price) es plantilla + recargo, no el bruto de lista.
            { id: 11, code: "V1", name: "Variante recargo", price_mode: "SURCHARGE", list_price_gross: "1000", effective_price: 1500 },
            { id: 12, code: "V2", name: "Variante propia", price_mode: "FIXED", list_price_gross: "1190" },
            { id: 13, code: "V3", name: "Variante abierta", price_mode: "OPEN", list_price_gross: null },
        ],
    }),
}))

describe("VariantSelectorModal", () => {
    it("muestra effective_price, cae a list_price_gross y una variante abierta dice Precio abierto (ADR-0151/0163)", () => {
        render(
            <VariantSelectorModal
                open
                onOpenChange={() => {}}
                product={{ id: 1, code: "T", name: "Plantilla" }}
                onSelect={() => {}}
            />,
        )
        expect(screen.getByText(/1\.500/)).toBeTruthy()
        expect(screen.queryByText(/1\.000/)).toBeNull()
        expect(screen.getByText(/1\.190/)).toBeTruthy()
        expect(screen.getByText("Precio abierto")).toBeTruthy()
        expect(screen.queryByText("$0")).toBeNull()
    })
})
