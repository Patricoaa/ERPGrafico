import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const auth = vi.hoisted(() => ({ isAuthenticated: false, isLoading: true }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))

import AuthGuard from "../AuthGuard"

describe("AuthGuard", () => {
    it("espera la sesión sin dibujar una silueta (ADR-0247)", () => {
        const { container } = render(<AuthGuard><p>página</p></AuthGuard>)
        expect(screen.getByRole("status")).toHaveTextContent("Cargando sesión")
        expect(container.querySelector('[data-slot="skeleton"], [data-skeleton-shell]')).toBeNull()
        expect(screen.queryByText("página")).not.toBeInTheDocument()
    })
})
