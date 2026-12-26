/** P1-16: si la sesión vence con una pantalla abierta, se pide la clave en un diálogo y no se navega. */
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"

const { getCurrentUserMock, loginMock, pushMock, setTokenMock } = vi.hoisted(() => ({
    getCurrentUserMock: vi.fn(),
    loginMock: vi.fn(),
    pushMock: vi.fn(),
    setTokenMock: vi.fn(),
}))

vi.mock("@/hooks/authApi", () => ({
    authApi: { getCurrentUser: getCurrentUserMock, login: loginMock, logout: vi.fn().mockResolvedValue(undefined) },
}))
vi.mock("@/lib/client-token", () => ({
    getClientToken: () => "fake-token",
    setClientToken: setTokenMock,
    setClientRefreshToken: vi.fn(),
    removeClientTokens: vi.fn(),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: pushMock }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ setTheme: vi.fn(), theme: "system" }) }))
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }))
vi.mock("@/lib/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
    AUTH_UNAUTHORIZED_EVENT: "auth:unauthorized",
    AUTH_FORBIDDEN_EVENT: "auth:forbidden",
}))

import { AuthProvider, useAuth } from "../AuthContext"

function Who() {
    const { user: u } = useAuth()
    return <span>{u ? `sesión:${u.username}` : "sin sesión"}</span>
}

const user = {
    id: 1, username: "ana", first_name: "", last_name: "", email: "", is_superuser: false,
    groups: [], permissions: [], theme: "system",
}

function renderApp() {
    return render(
        <AuthProvider>
            <Who />
            <input aria-label="Nombre del contacto" defaultValue="Pendiente de guardar" />
        </AuthProvider>,
    )
}

describe("sesión vencida", () => {
    beforeEach(() => {
        pushMock.mockReset()
        loginMock.mockReset()
        getCurrentUserMock.mockResolvedValue(user)
    })

    it("abre un diálogo sobre la misma pantalla sin navegar a /login", async () => {
        renderApp()
        await screen.findByText("sesión:ana")
        act(() => { window.dispatchEvent(new CustomEvent("auth:unauthorized")) })
        expect(await screen.findByText("Tu sesión venció")).toBeTruthy()
        expect(pushMock).not.toHaveBeenCalled()
        // El formulario de fondo sigue montado con su contenido
        expect((screen.getByLabelText("Nombre del contacto", { selector: "input" }) as HTMLInputElement).value).toBe("Pendiente de guardar")
    })

    it("reingresa con la clave del mismo usuario y cierra el diálogo", async () => {
        loginMock.mockResolvedValue({ access: "new-token", refresh: "r" })
        renderApp()
        await screen.findByText("sesión:ana")
        act(() => { window.dispatchEvent(new CustomEvent("auth:unauthorized")) })
        await screen.findByText("Tu sesión venció")
        fireEvent.change(document.querySelector("input[type=password]") as HTMLInputElement, { target: { value: "secreta" } })
        fireEvent.click(screen.getByRole("button", { name: /Continuar/ }))
        await waitFor(() => expect(loginMock).toHaveBeenCalledWith({ username: "ana", password: "secreta" }))
        await waitFor(() => expect(screen.queryByText("Tu sesión venció")).toBeNull())
        expect(setTokenMock).toHaveBeenCalledWith("new-token")
    })

    it("con clave incorrecta muestra el error y sigue abierto", async () => {
        loginMock.mockRejectedValue({ response: { status: 401, data: {} } })
        renderApp()
        await screen.findByText("sesión:ana")
        act(() => { window.dispatchEvent(new CustomEvent("auth:unauthorized")) })
        await screen.findByText("Tu sesión venció")
        fireEvent.change(document.querySelector("input[type=password]") as HTMLInputElement, { target: { value: "mala" } })
        fireEvent.click(screen.getByRole("button", { name: /Continuar/ }))
        expect(await screen.findByText("Contraseña incorrecta")).toBeTruthy()
        expect(screen.getByText("Tu sesión venció")).toBeTruthy()
    })
})
