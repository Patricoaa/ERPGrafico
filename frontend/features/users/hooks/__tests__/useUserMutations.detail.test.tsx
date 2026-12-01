import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useUserMutations } from "../useUserMutations"

const m = vi.hoisted(() => ({ toastWarning: vi.fn(), updateUser: vi.fn() }))
vi.mock("../../api/usersApi", () => ({ usersApi: {
    updateUser: m.updateUser,
    createUser: vi.fn(async () => ({ id: 9 })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: m.toastWarning } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(["/core/users", "7"], { id: 7 })
    client.setQueryData(["/core/users", "8"], { id: 8 })
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => useUserMutations(), { wrapper }) }
}

describe("usuarios — detalle del drawer (ADR-0170)", () => {
    it("guardar invalida solo el detalle de ese usuario", async () => {
        m.updateUser.mockResolvedValue({ id: 7 })
        const { client, result } = setup()
        await act(async () => { await result.current.saveUser({ id: 7, payload: {} }) })
        expect(client.getQueryState(["/core/users", "7"])?.isInvalidated).toBe(true)
        expect(client.getQueryState(["/core/users", "8"])?.isInvalidated).toBe(false)
    })

    it("avisa los conflictos de segregación que devuelve el servidor", async () => {
        m.updateUser.mockResolvedValue({ id: 7, sod_warnings: [{ rule: "r", label: "Cobrar y pagar", user: "ana" }] })
        const { result } = setup()
        await act(async () => { await result.current.saveUser({ id: 7, payload: {} }) })
        expect(m.toastWarning).toHaveBeenCalledWith(expect.stringContaining("Cobrar y pagar"), expect.anything())
    })
})
