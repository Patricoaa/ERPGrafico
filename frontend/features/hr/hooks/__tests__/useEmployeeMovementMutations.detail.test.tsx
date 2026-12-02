import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useEmployeeMovementMutations } from "../useEmployeeMovementMutations"

vi.mock("@/lib/api", () => ({ default: {
    get: vi.fn(async () => ({ data: {} })), post: vi.fn(async () => ({ data: {} })),
    patch: vi.fn(async () => ({ data: {} })), put: vi.fn(async () => ({ data: {} })), delete: vi.fn(async () => ({})),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(["/hr/employee-movements", "9"], { id: 9 })
    client.setQueryData(["/hr/employee-movements", "10"], { id: 10 })
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => useEmployeeMovementMutations(), { wrapper }) }
}

describe("movimientos con empleado — detalle del drawer (ADR-0170)", () => {
    it("guardar invalida el detalle por id", async () => {
        const { client, result } = setup()
        await act(async () => { await result.current.createMovement({ id: 9, payload: { notes: "x" } }) })
        expect(client.getQueryState(["/hr/employee-movements", "9"])?.isInvalidated).toBe(true)
    })

    it("eliminar no vuelve a pedir el detalle borrado (daría 404)", async () => {
        const { client, result } = setup()
        await act(async () => { await result.current.deleteMovement(9) })
        expect(client.getQueryState(["/hr/employee-movements", "9"])?.isInvalidated).toBe(false)
        expect(client.getQueryState(["/hr/employee-movements", "10"])?.isInvalidated).toBe(true)
    })
})
