import { fireEvent, render, screen } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import React from "react"

import { VariantSelectorModal } from "../ProductGridPicker/VariantSelectorModal"

const TWO_ATTRIBUTES = [["Bond", "Carta"], ["Bond", "Oficio"], ["Couché", "Carta"]].map(([paper, size], i) => ({
    id: 21 + i, code: `W${i}`, name: `Volante (${paper}, ${size})`, price_mode: "FIXED", effective_price: 100 * (i + 1),
    attribute_values_data: [{ id: paper === "Bond" ? 1 : 2, attribute_name: "Papel", value: paper }, { id: size === "Carta" ? 3 : 4, attribute_name: "Tamaño", value: size }],
}))

const MAKEABLE = [0, 5].map((quantity) => ({
    id: 31 + quantity, code: `F${quantity}`, name: `Tarjeta ${quantity}`, product_type: "MANUFACTURABLE", has_active_bom: true,
    manufacturable_quantity: quantity, price_mode: "FIXED", effective_price: 100,
}))

vi.mock("@/hooks/useVariants", () => ({
    useVariants: ({ productId }: { productId?: number }) => ({
        isLoading: false,
        variants: productId === 2 ? TWO_ATTRIBUTES : productId === 3 ? MAKEABLE : [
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
                variantBlockReason={(v) => v.id === 22 ? "Sin stock" : null}
            />,
        )
        expect(screen.getAllByRole("button", { name: /^Elegir/ })).toHaveLength(3)
        expect(screen.getByRole("button", { name: "Elegir Volante (Bond, Oficio)" })).toBeDisabled()

        fireEvent.click(screen.getByRole("button", { name: "Elegir Volante (Couché, Carta)" }))
        expect(onSelect).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 23 }))
    })

    it("avisa cuando no alcanzan los insumos para fabricar, sin pintarlo como disponible", () => {
        render(<VariantSelectorModal open onOpenChange={() => {}} product={{ id: 3, code: "T3", name: "Tarjeta" }} onSelect={() => {}} />)
        expect(screen.getByText("0 fab.").className).toContain("warning")
        expect(screen.getByText("5 fab.").className).toContain("success")
    })

    it("muestra por qué una variante no se puede elegir y marca la actual", () => {
        render(
            <VariantSelectorModal
                open
                onOpenChange={() => {}}
                product={{ id: 3, code: "T3", name: "Tarjeta" }}
                onSelect={() => {}}
                currentVariantId={36}
                variantBlockReason={(v) => (v.manufacturable_quantity ? null : "Sin insumos")}
            />,
        )
        expect(screen.getByRole("button", { name: /Tarjeta 0/ })).toBeDisabled()
        expect(screen.getByText("Sin insumos")).toBeTruthy()
        expect(screen.getByRole("button", { name: /Tarjeta 5/ })).toHaveAttribute("aria-current", "true")
        expect(screen.getByText(/1 de 2 disponibles/)).toBeTruthy()
    })

    it("sin foto ni icono de categoría usa el del tipo de producto, no uno genérico", () => {
        render(<VariantSelectorModal open onOpenChange={() => {}} product={{ id: 3, code: "T3", name: "Tarjeta" }} onSelect={() => {}} />)
        expect(screen.getByRole("button", { name: /Tarjeta 5/ }).querySelector(".lucide-factory")).not.toBeNull()
    })
})
