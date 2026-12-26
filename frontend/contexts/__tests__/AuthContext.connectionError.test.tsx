import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { AxiosError, AxiosHeaders } from "axios"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ getCurrentUser: vi.fn(), removeClientTokens: vi.fn() }))

vi.mock("@/hooks/authApi", () => ({ authApi: { getCurrentUser: mocks.getCurrentUser, logout: vi.fn(async () => {}) } }))
vi.mock("@/hooks/viewModePreferenceQuery", () => ({ preloadViewModePreference: vi.fn(async () => {}), clearViewModePreference: vi.fn() }))
vi.mock("@/lib/client-token", () => ({
    getClientToken: () => "t",
    setClientToken: vi.fn(),
    setClientRefreshToken: vi.fn(),
    removeClientTokens: mocks.removeClientTokens,
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ setTheme: vi.fn() }) }))
vi.mock("@/lib/api", () => ({ AUTH_UNAUTHORIZED_EVENT: "auth:unauthorized", AUTH_FORBIDDEN_EVENT: "auth:forbidden" }))

import { AuthProvider, useAuth } from "../AuthContext"

const httpError = (status: number) => {
    const config = { headers: new AxiosHeaders() }
    return new AxiosError("x", undefined, config, undefined, { status, statusText: "", headers: {}, config, data: {} })
}

function Probe() {
    const { isLoading, isAuthenticated, connectionError, retrySession } = useAuth()
    return (
        <>
            <p>{isLoading ? "cargando" : `auth:${isAuthenticated} conexión:${Boolean(connectionError)}`}</p>
            <button type="button" onClick={() => void retrySession?.()}>Reintentar</button>
        </>
    )
}

const renderProbe = () => render(<AuthProvider><Probe /></AuthProvider>)

describe("AuthContext · fallo pasajero al restaurar la sesión", () => {
    beforeEach(() => {
        vi.clearAllMocks()
        vi.spyOn(console, "error").mockImplementation(() => {})
    })

    it.each([["429", httpError(429)], ["502", httpError(502)], ["red caída", new AxiosError("Network Error", "ERR_NETWORK")]])(
        "%s: conserva las credenciales y avisa del fallo de conexión",
        async (_name, error) => {
            mocks.getCurrentUser.mockRejectedValueOnce(error)
            renderProbe()
            await screen.findByText("auth:false conexión:true")
            expect(mocks.removeClientTokens).not.toHaveBeenCalled()
        },
    )

    it("401: descarta las credenciales", async () => {
        mocks.getCurrentUser.mockRejectedValueOnce(httpError(401))
        renderProbe()
        await screen.findByText("auth:false conexión:false")
        expect(mocks.removeClientTokens).toHaveBeenCalledTimes(1)
    })

    it("al reintentar con éxito recupera la sesión", async () => {
        mocks.getCurrentUser.mockRejectedValueOnce(httpError(429)).mockResolvedValueOnce({ id: 1, username: "a", permissions: [], groups: [], is_superuser: false })
        renderProbe()
        await screen.findByText("auth:false conexión:true")
        fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))
        await waitFor(() => expect(screen.getByText("auth:true conexión:false")).toBeInTheDocument())
    })
})
