import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { SkeletonShell } from "../skeleton-shell"

describe("SkeletonShell", () => {
    it("mientras carga, su contenido es inerte: ni foco ni lectores de pantalla llegan a datos de relleno", () => {
        const { container } = render(<SkeletonShell isLoading><input aria-label="Nombre" /></SkeletonShell>)
        expect(container.querySelector("[data-skeleton-shell]")).toHaveAttribute("inert")
    })

    it("anuncia la carga fuera del contenido inerte", () => {
        render(<SkeletonShell isLoading ariaLabel="Cargando pedidos"><p>——</p></SkeletonShell>)
        const status = screen.getByRole("status")
        expect(status).toHaveTextContent("Cargando pedidos")
        expect(status.closest("[inert]")).toBeNull()
    })

    it("al terminar deja solo el contenido, sin nodos propios", () => {
        const { container, rerender } = render(<SkeletonShell isLoading><p>Pedido 12</p></SkeletonShell>)
        rerender(<SkeletonShell isLoading={false}><p>Pedido 12</p></SkeletonShell>)
        expect(container.innerHTML).toBe('<p>Pedido 12</p>')
    })
})
