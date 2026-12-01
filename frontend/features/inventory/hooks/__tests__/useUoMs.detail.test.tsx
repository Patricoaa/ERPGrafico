import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useUoMs } from "../useUoMs"

vi.mock("@/lib/api", () => ({ default: { get: vi.fn(async () => ({ data: [] })), put: vi.fn(async () => ({ data: {} })), patch: vi.fn(async () => ({ data: {} })) } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("useUoMs.saveUoM — detalle del drawer (ADR-0170)", () => {
    it("invalida el detalle cargado por id", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/inventory/uoms", "9"], { id: 9, name: "Kilo" })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useUoMs(), { wrapper })
        await act(async () => { await result.current.saveUoM({ id: 9, name: "Kilogramo" }) })
        expect(client.getQueryState(["/inventory/uoms", "9"])?.isInvalidated).toBe(true)
    })

    it("archivar también invalida el detalle (el ⋮ pasa a Restaurar)", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/inventory/uoms", "9"], { id: 9, name: "Kilo", is_active: true })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useUoMs(), { wrapper })
        await act(async () => { await result.current.archiveUoM({ id: 9, is_active: false }) })
        expect(client.getQueryState(["/inventory/uoms", "9"])?.isInvalidated).toBe(true)
    })
})
