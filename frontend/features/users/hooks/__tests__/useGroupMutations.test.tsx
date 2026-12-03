import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useGroupMutations } from "../useGroupMutations"

vi.mock("@/lib/api", () => ({ default: {
    post: vi.fn(async () => ({ data: { id: 4 } })), patch: vi.fn(async () => ({ data: { id: 4 } })), delete: vi.fn(async () => ({})),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("useGroupMutations (ADR-0170)", () => {
    it("guardar invalida la lista de grupos y el detalle por id", async () => {
        const client = new QueryClient()
        client.setQueryData(["groups"], [])
        client.setQueryData(["/core/groups", "4"], { id: 4, name: "Bodega" })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useGroupMutations(), { wrapper })
        await act(async () => { await result.current.saveGroup({ id: 4, payload: { name: "Bodega central" } }) })
        expect(client.getQueryState(["groups"])?.isInvalidated).toBe(true)
        expect(client.getQueryState(["/core/groups", "4"])?.isInvalidated).toBe(true)
    })

    it("eliminar no vuelve a pedir el detalle borrado (daría 404 «No encontrado»)", async () => {
        const client = new QueryClient()
        client.setQueryData(["/core/groups", "4"], { id: 4 })
        client.setQueryData(["/core/groups", "5"], { id: 5 })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useGroupMutations(), { wrapper })
        await act(async () => { await result.current.deleteGroup(4) })
        expect(client.getQueryState(["/core/groups", "4"])?.isInvalidated).toBe(false)
        expect(client.getQueryState(["/core/groups", "5"])?.isInvalidated).toBe(true)
    })
})
