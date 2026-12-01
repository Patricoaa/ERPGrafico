import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useCategories } from "../useCategories"
import { useCategoryMutations } from "../useCategoryMutations"

vi.mock("@/lib/api", () => ({ default: {
    get: vi.fn(async () => ({ data: [] })), put: vi.fn(async () => ({ data: {} })),
    post: vi.fn(async () => ({ data: {} })), patch: vi.fn(async () => ({ data: {} })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("categorías — detalle del drawer (ADR-0170)", () => {
    it.each(["save", "archive"] as const)("%s invalida el detalle por id", async (kind) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/inventory/categories", "3"], { id: 3, name: "Insumos", is_active: true })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => ({ list: useCategories(), mutations: useCategoryMutations() }), { wrapper })
        await act(async () => {
            if (kind === "save") await result.current.mutations.saveCategory({ id: 3, payload: { name: "Insumos", icon: "Package" } })
            else await result.current.list.archiveCategory({ id: 3, is_active: false })
        })
        expect(client.getQueryState(["/inventory/categories", "3"])?.isInvalidated).toBe(true)
    })
})
