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

describe("ProductCard · controles", () => {
    it("el nombre abre el producto y el favorito es otro botón, no uno anidado en un botón", async () => {
        const { default: userEvent } = await import("@testing-library/user-event")
        const onProductClick = vi.fn()
        const onToggleFavorite = vi.fn()
        render(<ProductCard product={product} isDisabled={false} isSelected={false} onProductClick={onProductClick} onToggleFavorite={onToggleFavorite} />)

        const open = screen.getByRole("button", { name: "Resma" })
        const heart = screen.getByRole("button", { name: /favorito/ })
        expect(open.contains(heart)).toBe(false)
        expect(heart.closest("[role=button]")).toBeNull()

        await userEvent.click(heart)
        expect(onToggleFavorite).toHaveBeenCalledWith(1)
        expect(onProductClick).not.toHaveBeenCalled()

        await userEvent.click(open)
        expect(onProductClick).toHaveBeenCalledWith(product)
    })

    it("no se abre un producto no disponible", () => {
        render(<ProductCard product={product} isDisabled isSelected={false} onProductClick={vi.fn()} />)
        expect(screen.getByRole("button", { name: "Resma" })).toBeDisabled()
    })
})
