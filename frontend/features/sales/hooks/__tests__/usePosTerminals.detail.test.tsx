import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { usePosTerminals } from "../usePosTerminals"

vi.mock("@/features/treasury", () => ({
    TERMINALS_KEYS: { lists: () => ["terminals", "list"], details: () => ["terminals", "detail"] },
    treasuryApi: {
        getTerminals: vi.fn(async () => []),
        updateTerminal: vi.fn(async (id: number) => ({ id })),
        createTerminal: vi.fn(async () => ({ id: 9 })),
        deleteTerminal: vi.fn(async () => undefined),
    },
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

const setup = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(["/treasury/pos-terminals", "7"], { id: 7 })
    client.setQueryData(["/treasury/pos-terminals", "8"], { id: 8 })
    const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    return { client, ...renderHook(() => usePosTerminals(), { wrapper }) }
}
const t = (id: number) => ({ id, is_active: true }) as never

describe("cajas POS — detalle del drawer (ADR-0170)", () => {
    it.each(["toggle", "save"] as const)("%s invalida solo el detalle de esa caja", async (kind) => {
        const { client, result } = setup()
        await act(async () => {
            if (kind === "toggle") await result.current.toggleActive(t(7))
            else await result.current.saveTerminal({ id: 7, payload: { name: "Caja" } as never })
        })
        expect(client.getQueryState(["/treasury/pos-terminals", "7"])?.isInvalidated).toBe(true)
        expect(client.getQueryState(["/treasury/pos-terminals", "8"])?.isInvalidated).toBe(false)
    })

    it("eliminar no invalida el detalle de la caja eliminada", async () => {
        const { client, result } = setup()
        await act(async () => { await result.current.deleteTerminal(t(7)) })
        expect(client.getQueryState(["/treasury/pos-terminals", "7"])?.isInvalidated).toBe(false)
    })
})
