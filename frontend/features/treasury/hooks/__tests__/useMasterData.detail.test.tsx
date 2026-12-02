import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useBanks, usePaymentMethods } from "../useMasterData"

vi.mock("../../api/treasuryApi", () => ({ treasuryApi: {
    getBanks: vi.fn(async () => []),
    updateBank: vi.fn(async (id: number) => ({ id })),
    archiveBank: vi.fn(async (id: number) => ({ id })),
    getPaymentMethods: vi.fn(async () => []),
    updatePaymentMethod: vi.fn(async (id: number) => ({ id })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

function setup(endpoint: string) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData([endpoint, "7"], { id: 7 })
    client.setQueryData([endpoint, "8"], { id: 8 })
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, wrapper }
}
const scoped = (client: QueryClient, endpoint: string) => {
    expect(client.getQueryState([endpoint, "7"])?.isInvalidated).toBe(true)
    expect(client.getQueryState([endpoint, "8"])?.isInvalidated).toBe(false)
}

describe("bancos y métodos de pago — detalle del drawer (ADR-0170)", () => {
    it.each(["update", "archive"] as const)("banco: %s invalida solo su detalle", async (kind) => {
        const { client, wrapper } = setup("/treasury/banks")
        const { result } = renderHook(() => useBanks(), { wrapper })
        await act(async () => {
            if (kind === "update") await result.current.updateBank({ id: 7, payload: {} })
            else await result.current.archiveBank(7)
        })
        scoped(client, "/treasury/banks")
    })

    it.each(["update", "archive"] as const)("método de pago: %s invalida solo su detalle", async (kind) => {
        const { client, wrapper } = setup("/treasury/payment-methods")
        const { result } = renderHook(() => usePaymentMethods(), { wrapper })
        await act(async () => {
            if (kind === "update") await result.current.updateMethod({ id: 7, payload: {} })
            else await result.current.archiveMethod({ id: 7, is_active: false })
        })
        scoped(client, "/treasury/payment-methods")
    })
})
