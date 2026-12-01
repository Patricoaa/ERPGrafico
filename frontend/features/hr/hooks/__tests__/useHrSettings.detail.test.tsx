import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useHrSettings } from "../useHrSettings"

vi.mock("@/lib/api", () => ({ default: {
    get: vi.fn(async () => ({ data: [] })), post: vi.fn(async () => ({ data: {} })),
    patch: vi.fn(async () => ({ data: {} })), delete: vi.fn(async () => ({})),
} }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("conceptos de nómina — detalle del drawer (ADR-0170)", () => {
    it("actualizar invalida el detalle por id", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/hr/concepts", "9"], { id: 9, name: "Bono" })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useHrSettings(), { wrapper })
        await act(async () => { await result.current.updateConcept(9, { name: "Bono colación" }) })
        expect(client.getQueryState(["/hr/concepts", "9"])?.isInvalidated).toBe(true)
    })

    it("eliminar no vuelve a pedir el detalle borrado (daría 404 «No encontrado»)", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/hr/concepts", "9"], { id: 9 })
        client.setQueryData(["/hr/concepts", "10"], { id: 10 })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useHrSettings(), { wrapper })
        await act(async () => { await result.current.deleteConcept(9) })
        expect(client.getQueryState(["/hr/concepts", "9"])?.isInvalidated).toBe(false)
        expect(client.getQueryState(["/hr/concepts", "10"])?.isInvalidated).toBe(true)
    })
})
