import { describe, expect, it, vi } from "vitest"
import { render, screen, within } from "@testing-library/react"
import { EditableCollection } from "@/components/entity-view"
import type { Product } from "@/types/entities"
import { productVariantEditable } from "../productVariant.editable"

const variant = (over: Partial<Product>): Product => ({
    id: 1, name: "Tarjeta", code: "T-1", internal_code: "TAR-ROJ", list_price_gross: 1190, current_stock: 4,
    price_mode: "INHERIT", attribute_values_data: [{ id: 1, value: "Rojo" }], ...over,
} as unknown as Product)

const ROWS = [
    variant({}),
    variant({ id: 2, name: "Azul", internal_code: "TAR-AZU", price_mode: "FIXED", list_price_gross: 1500, current_stock: 0, allows_immediate_delivery: true }),
    variant({ id: 3, internal_code: "TAR-VER", price_mode: "OPEN", list_price_gross: null }),
]
const rowOf = (sku: string) => within(screen.getByText(sku).closest("tr") as HTMLElement)

describe("productVariantEditable (ProductVariantsTab)", () => {
    it("muestra stock, precio y lo que falta, y solo la fila en edición lleva un campo", () => {
        render(
            <EditableCollection definition={productVariantEditable((v) => v.id === 2)} rows={ROWS} label="Variantes" onChange={vi.fn()}
                value={ROWS.map((v) => ({ key: String(v.id), values: {}, textValues: { name: v.name } }))} />,
        )
        const blue = rowOf("TAR-AZU")
        expect(blue.getByText("LdM")).toBeInTheDocument()
        expect(blue.getByText("Código")).toBeInTheDocument()
        expect(blue.getByText("Stock: 0")).toBeInTheDocument()
        expect(blue.getByText(/1\.500/)).toBeInTheDocument()
        expect(rowOf("TAR-ROJ").getByText("Rojo")).toBeInTheDocument()
        expect(rowOf("TAR-VER").queryByText("LdM")).not.toBeInTheDocument()

        expect(screen.getAllByRole("textbox")).toEqual([blue.getByLabelText("Nombre — TAR-AZU")])
        // El nombre abre la fila, como primera columna.
        expect(screen.getAllByRole("columnheader")[0]).toHaveTextContent("Nombre")
    })
})
