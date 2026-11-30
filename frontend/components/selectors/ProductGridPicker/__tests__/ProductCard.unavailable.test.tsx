import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import type { BaseProduct } from "@/features/inventory"
import { ProductCard } from "../ProductCard"

const product = {
    id: 1, name: "Resma", code: "R1", product_type: "STORABLE", track_inventory: true,
    current_stock: 0, qty_available: 0, list_price_gross: "1000", price_mode: "FIXED",
} as unknown as BaseProduct

describe("ProductCard · no disponible", () => {
    it("no muestra el candado: el estado ya se ve en la tarjeta atenuada y su disponibilidad", () => {
        render(<ProductCard product={product} isDisabled isSelected={false} onProductClick={vi.fn()} />)
        expect(screen.getByText("Resma")).toBeTruthy()
        expect(screen.queryByLabelText("No disponible")).toBeNull()
    })
})
