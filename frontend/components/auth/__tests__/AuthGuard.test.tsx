import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const auth = vi.hoisted(() => ({ isAuthenticated: false, isLoading: true, connectionError: false, retrySession: vi.fn(async () => {}) }))
const push = vi.hoisted(() => vi.fn())
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => auth }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))

import AuthGuard from "../AuthGuard"

describe("AuthGuard", () => {
    beforeEach(() => {
        push.mockClear()
        Object.assign(auth, { isAuthenticated: false, isLoading: true, connectionError: false })
    })

    it("sin sesión manda al login", () => {
        Object.assign(auth, { isLoading: false })
        render(<AuthGuard><p>página</p></AuthGuard>)
        expect(push).toHaveBeenCalledWith("/login")
    })

    it("si el servidor no respondió ofrece reintentar y no manda al login", async () => {
        Object.assign(auth, { isLoading: false, connectionError: true })
        render(<AuthGuard><p>página</p></AuthGuard>)
        expect(screen.getByText("No pudimos conectar con el servidor")).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        await waitFor(() => expect(auth.retrySession).toHaveBeenCalledTimes(1))
        expect(push).not.toHaveBeenCalled()
    })

    it("espera la sesión sin dibujar una silueta (ADR-0247)", () => {
        const { container } = render(<AuthGuard><p>página</p></AuthGuard>)
        expect(screen.getByRole("status")).toHaveTextContent("Cargando sesión")
        expect(container.querySelector('[data-slot="skeleton"], [data-skeleton-shell]')).toBeNull()
        expect(screen.queryByText("página")).not.toBeInTheDocument()
    })
})
