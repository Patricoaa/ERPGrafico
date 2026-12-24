import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useProducts } from "../useProducts"

vi.mock("../../api/inventoryApi", () => ({ inventoryApi: {
    getProducts: vi.fn(async () => ({ results: [], count: 0 })),
    saveProduct: vi.fn(async (id: number | null) => ({ id: id ?? 9 })),
    updateProduct: vi.fn(async (id: number) => ({ id })),
    saveVariants: vi.fn(async () => ({ created: [], updated: [], restored: [] })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(["/inventory/products", "7"], { id: 7 })
    client.setQueryData(["/inventory/products", "8"], { id: 8 })
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => useProducts({ enabled: false }), { wrapper }) }
}
const state = (c: QueryClient, id: string) => c.getQueryState(["/inventory/products", id])?.isInvalidated

describe("productos — detalle del drawer (ADR-0170)", () => {
    it.each(["save", "update", "variants"] as const)("%s invalida solo el detalle de ese producto", async (kind) => {
        const { client, result } = setup()
        await act(async () => {
            if (kind === "save") await result.current.saveProduct({ id: 7, payload: new FormData() })
            else if (kind === "update") await result.current.updateProduct({ id: 7, payload: {} })
            else await result.current.saveVariants({ templateId: 7, variants: [] })
        })
        expect(state(client, "7")).toBe(true)
        expect(state(client, "8")).toBe(false)
    })

    it("crear un producto no invalida el detalle de otros", async () => {
        const { client, result } = setup()
        await act(async () => { await result.current.saveProduct({ id: null, payload: new FormData() }) })
        expect(state(client, "7")).toBe(false)
    })
})
