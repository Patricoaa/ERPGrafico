import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useAbsenceMutations } from "../useAbsenceMutations"

vi.mock("@/lib/api", () => ({ default: {
    get: vi.fn(async () => ({ data: {} })), post: vi.fn(async () => ({ data: {} })),
    patch: vi.fn(async () => ({ data: {} })), delete: vi.fn(async () => ({})),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("inasistencias — detalle del drawer (ADR-0170)", () => {
    it("guardar invalida el detalle por id", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/hr/absences", "9"], { id: 9 })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useAbsenceMutations(), { wrapper })
        await act(async () => { await result.current.saveAbsence({ id: 9, payload: { notes: "x" } }) })
        expect(client.getQueryState(["/hr/absences", "9"])?.isInvalidated).toBe(true)
    })

    it("eliminar no vuelve a pedir el detalle borrado (daría 404 «No encontrado»)", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/hr/absences", "9"], { id: 9 })
        client.setQueryData(["/hr/absences", "10"], { id: 10 })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useAbsenceMutations(), { wrapper })
        await act(async () => { await result.current.deleteAbsence(9) })
        expect(client.getQueryState(["/hr/absences", "9"])?.isInvalidated).toBe(false)
        expect(client.getQueryState(["/hr/absences", "10"])?.isInvalidated).toBe(true)
    })
})
