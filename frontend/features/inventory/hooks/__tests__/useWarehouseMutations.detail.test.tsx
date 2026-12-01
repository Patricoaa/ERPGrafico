import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useWarehouseMutations } from "../useWarehouseMutations"

vi.mock("@/lib/api", () => ({ default: { put: vi.fn(async () => ({ data: {} })), patch: vi.fn(async () => ({ data: {} })) } }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("useWarehouseMutations — detalle del drawer (ADR-0170)", () => {
    it.each(["save", "archive"] as const)("%s invalida el detalle cargado por id", async (kind) => {
        const client = new QueryClient()
        client.setQueryData(["/inventory/warehouses", "4"], { id: 4, name: "A" })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useWarehouseMutations(), { wrapper })
        await act(async () => {
            if (kind === "save") await result.current.saveWarehouse({ id: 4, payload: { name: "B", code: "X", address: "" } })
            else await result.current.archiveWarehouse({ id: 4, is_active: false })
        })
        expect(client.getQueryState(["/inventory/warehouses", "4"])?.isInvalidated).toBe(true)
    })
})
