import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { financeApi } from "../../api/financeApi"
import { useBIAnalytics } from "../useBIAnalytics"

vi.mock("../../api/financeApi", () => ({ financeApi: { getBIAnalytics: vi.fn() } }))

function wrapper({ children }: { children: ReactNode }) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

describe("useBIAnalytics", () => {
    beforeEach(() => {
        vi.mocked(financeApi.getBIAnalytics).mockReset().mockResolvedValue({})
    })

    it("no consulta sin parámetros (comparación apagada)", () => {
        const { result } = renderHook(() => useBIAnalytics(undefined), { wrapper })
        expect(result.current.fetchStatus).toBe("idle")
        expect(financeApi.getBIAnalytics).not.toHaveBeenCalled()
    })

    it("consulta el período pedido", async () => {
        const params = { end_date: "2026-06-30" }
        const { result } = renderHook(() => useBIAnalytics(params), { wrapper })
        await waitFor(() => expect(result.current.isSuccess).toBe(true))
        expect(financeApi.getBIAnalytics).toHaveBeenCalledWith(params)
    })
})
