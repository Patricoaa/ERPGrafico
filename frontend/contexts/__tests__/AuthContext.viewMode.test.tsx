import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ getCurrentUser: vi.fn(), getUserPreferences: vi.fn() }))
vi.mock("@/hooks/authApi", () => ({ authApi: { getCurrentUser: mocks.getCurrentUser, logout: vi.fn() } }))
vi.mock("@/hooks/userPreferencesApi", () => ({ getUserPreferences: mocks.getUserPreferences, saveUserPreference: vi.fn() }))
vi.mock("@/lib/client-token", () => ({
    getClientToken: () => "fake-token", setClientToken: vi.fn(), setClientRefreshToken: vi.fn(), removeClientTokens: vi.fn(),
}))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next-themes", () => ({ useTheme: () => ({ setTheme: vi.fn() }) }))

import { viewModePreferenceOptions } from "@/hooks/viewModePreferenceQuery"
import { queryClient } from "@/lib/react-query"
import { AuthProvider, useAuth } from "../AuthContext"

const Probe = () => {
    const { isLoading, isAuthenticated } = useAuth()
    return <p>{isLoading ? "cargando" : isAuthenticated ? "dentro" : "fuera"}</p>
}
const mount = () => render(<AuthProvider><Probe /></AuthProvider>)

/** ADR-0247: la vista preferida se conoce antes de montar la página, sin poder bloquear la entrada. */
describe("AuthProvider y la vista preferida", () => {
    beforeEach(() => {
        vi.useFakeTimers()
        queryClient.clear()
        mocks.getCurrentUser.mockResolvedValue({ id: 1, username: "ana", is_superuser: false, groups: [], permissions: [] })
    })
    afterEach(() => { vi.useRealTimers() })

    it("entra con la preferencia ya en caché", async () => {
        mocks.getUserPreferences.mockResolvedValue({ view_mode: { "inventory.product": "list" } })
        mount()
        expect(mocks.getUserPreferences).toHaveBeenCalledTimes(1)
        await act(() => vi.advanceTimersByTimeAsync(10))
        expect(screen.getByText("dentro")).toBeInTheDocument()
        expect(queryClient.getQueryData(viewModePreferenceOptions.queryKey)).toEqual({ "inventory.product": "list" })
    })

    it("entra igual si la preferencia falla", async () => {
        mocks.getUserPreferences.mockRejectedValue(new Error("500"))
        mount()
        await act(() => vi.advanceTimersByTimeAsync(10))
        expect(screen.getByText("dentro")).toBeInTheDocument()
    })

    it("no espera más de un segundo a una preferencia lenta", async () => {
        mocks.getUserPreferences.mockReturnValue(new Promise(() => {}))
        mount()
        await act(() => vi.advanceTimersByTimeAsync(900))
        expect(screen.getByText("cargando")).toBeInTheDocument()
        await act(() => vi.advanceTimersByTimeAsync(200))
        expect(screen.getByText("dentro")).toBeInTheDocument()
    })
})
