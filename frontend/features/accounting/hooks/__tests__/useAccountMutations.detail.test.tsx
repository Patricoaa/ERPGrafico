import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useAccountMutations } from "../useAccountMutations"

vi.mock("../../api/accountingApi", () => ({ accountingApi: {
    updateAccount: vi.fn(async (id: number) => ({ id })),
    archiveAccount: vi.fn(async (id: number) => ({ id })),
} }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("cuentas contables — detalle del drawer (ADR-0170)", () => {
    it.each(["update", "archive"] as const)("%s invalida solo el detalle de esa cuenta", async (kind) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/accounting/accounts", "7"], { id: 7 })
        client.setQueryData(["/accounting/accounts", "8"], { id: 8 })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useAccountMutations(), { wrapper })
        await act(async () => {
            if (kind === "update") await result.current.updateAccount({ id: 7, payload: { name: "Caja" } })
            else await result.current.archiveAccount({ id: 7, is_active: false })
        })
        expect(client.getQueryState(["/accounting/accounts", "7"])?.isInvalidated).toBe(true)
        expect(client.getQueryState(["/accounting/accounts", "8"])?.isInvalidated).toBe(false)
    })
})
