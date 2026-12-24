import { fireEvent, render, screen } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import React from "react"

import { VariantSelectorModal } from "../ProductGridPicker/VariantSelectorModal"

const TWO_ATTRIBUTES = [["Bond", "Carta"], ["Bond", "Oficio"], ["Couché", "Carta"]].map(([paper, size], i) => ({
    id: 21 + i, code: `W${i}`, name: `Volante (${paper}, ${size})`, price_mode: "FIXED", effective_price: 100 * (i + 1),
    attribute_values_data: [{ id: paper === "Bond" ? 1 : 2, attribute_name: "Papel", value: paper }, { id: size === "Carta" ? 3 : 4, attribute_name: "Tamaño", value: size }],
}))

vi.mock("@/hooks/useVariants", () => ({
    useVariants: ({ productId }: { productId?: number }) => ({
        isLoading: false,
        variants: productId === 2 ? TWO_ATTRIBUTES : [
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

    it("con dos atributos elige en una tabla, y no deja elegir la que no está disponible", () => {
        const onSelect = vi.fn()
        render(
            <VariantSelectorModal
                open
                onOpenChange={() => {}}
                product={{ id: 2, code: "T2", name: "Volante" }}
                onSelect={onSelect}
                isVariantDisabled={(v) => v.id === 22}
            />,
        )
        expect(screen.getAllByRole("button", { name: /^Elegir/ })).toHaveLength(3)
        expect(screen.getByRole("button", { name: "Elegir Volante (Bond, Oficio)" })).toBeDisabled()

        fireEvent.click(screen.getByRole("button", { name: "Elegir Volante (Couché, Carta)" }))
        expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 23 }))
    })
})
