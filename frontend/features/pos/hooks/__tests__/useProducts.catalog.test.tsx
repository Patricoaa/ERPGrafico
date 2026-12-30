import type { ReactNode } from "react"
import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { Page } from "@/lib/pagination"
import type { Product } from "../../types"
import { useProducts } from "../useProducts"

const { getProducts, setLoading } = vi.hoisted(() => ({
    getProducts: vi.fn<(filters: { page?: number; page_size?: number; fields?: string }) => Promise<Page<Partial<Product>>>>(),
    setLoading: vi.fn(),
}))
vi.mock("../../contexts/POSProvider", () => ({ usePOS: () => ({ setProducts: vi.fn(), setLoading }) }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }), useEntitySubscription: vi.fn() }))
vi.mock("@/features/inventory", () => ({ inventoryApi: { getProducts, getCategories: () => Promise.resolve([]) } }))
vi.mock("../../api/posApi", () => ({ posApi: { getUoms: () => Promise.resolve([]), toggleFavorite: vi.fn() } }))

const page = (pageIndex: number, ids: number[], hasNextPage: boolean): Page<Partial<Product>> => ({
    results: ids.map(id => ({ id, name: `P${id}` })), count: 4, pageSize: 100, pageIndex, hasNextPage, hasPrevPage: pageIndex > 1,
})

function setup() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return renderHook(() => useProducts(), { wrapper })
}

describe("useProducts · grilla del POS (ADR-0274)", () => {
    beforeEach(() => {
        getProducts.mockReset()
        setLoading.mockReset()
        getProducts.mockImplementation(({ page: n = 1 }) => Promise.resolve(n === 1 ? page(1, [1, 2], true) : page(2, [2, 3], false)))
    })

    it("trae la página siguiente al llegar al final, sin repetir productos, y se detiene en la última", async () => {
        const { result } = setup()
        await waitFor(() => { expect(result.current.products.map(p => p.id)).toEqual([1, 2]) })
        act(() => { result.current.loadMoreProducts() })
        await waitFor(() => { expect(result.current.products.map(p => p.id)).toEqual([1, 2, 3]) })
        act(() => { result.current.loadMoreProducts() })
        expect(getProducts.mock.calls.map(([f]) => f.page)).toEqual([1, 2])
    })

    it("pide solo los campos que usa el POS", async () => {
        const { result } = setup()
        await waitFor(() => { expect(result.current.products).toHaveLength(2) })
        const fields = getProducts.mock.calls[0][0].fields?.split(",") ?? []
        expect(fields).toEqual(expect.arrayContaining(["current_stock", "has_variants", "variants_count", "effective_price", "price_mode", "has_bom"]))
        expect(fields).not.toContain("last_purchase_price")
    })

    it("termina la carga en cuanto están los datos", async () => {
        const { result } = setup()
        await waitFor(() => { expect(result.current.products).toHaveLength(2) })
        await waitFor(() => { expect(setLoading).toHaveBeenCalledWith(false) }, { timeout: 100 })
    })
})
