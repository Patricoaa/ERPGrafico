import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useAttributes } from "../useAttributes"

vi.mock("@/lib/api", () => ({ default: {
    get: vi.fn(async () => ({ data: [] })), post: vi.fn(async () => ({ data: {} })), patch: vi.fn(async () => ({ data: {} })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("atributos — detalle del drawer (ADR-0170)", () => {
    it.each(["save", "archive"] as const)("%s invalida el detalle por id", async (kind) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/inventory/attributes", "7"], { id: 7, name: "Color", is_active: true })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useAttributes(), { wrapper })
        await act(async () => {
            if (kind === "save") await result.current.saveAttribute({ id: 7, payload: { name: "Colores" } })
            else await result.current.archiveAttribute({ id: 7, is_active: false })
        })
        expect(client.getQueryState(["/inventory/attributes", "7"])?.isInvalidated).toBe(true)
    })
})
