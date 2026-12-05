import type { ReactNode } from "react"
import { act, renderHook } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { describe, expect, it, vi } from "vitest"
import { useInventoryCountMutations } from "../useInventoryCounts"

vi.mock("../../api/inventoryApi", () => ({ inventoryApi: { removeInventoryCountLine: vi.fn(async () => ({ id: 5 })),
    addInventoryCountLine: vi.fn(async () => { throw new Error("El producto ya está en el conteo.") }),
} }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("useInventoryCountMutations: líneas", () => {
    it("quitar una línea no termina hasta que el conteo se volvió a cargar", async () => {
        const client = new QueryClient()
        let refetched = () => {}
        const pending = new Promise<void>((resolve) => { refetched = resolve })
        vi.spyOn(client, "invalidateQueries").mockReturnValue(pending)
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useInventoryCountMutations(), { wrapper })

        let done = false
        let mutation: Promise<unknown> = Promise.resolve()
        await act(async () => {
            mutation = result.current.removeLine({ id: 5, lineId: 1 }).then(() => { done = true })
            await new Promise((resolve) => setTimeout(resolve, 20))
        })
        expect(done).toBe(false)
        await act(async () => { refetched(); await mutation })
        expect(done).toBe(true)
    })

    it("si la acción falla (otra pestaña cambió el conteo) igual se vuelve a cargar", async () => {
        const client = new QueryClient()
        const invalidate = vi.spyOn(client, "invalidateQueries")
        const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useInventoryCountMutations(), { wrapper })

        await act(async () => {
            await expect(result.current.addLine({ id: 5, productId: 9 })).rejects.toThrow()
        })
        expect(invalidate).toHaveBeenCalledWith({ queryKey: ["inventory", "counts", "detail", 5] })
    })
})
