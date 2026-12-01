import { renderHook, act } from "@testing-library/react"
import { describe, it, expect, vi } from "vitest"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import React from "react"
import { useEmployeeMutations } from "../useEmployeeMutations"

vi.mock("../../api/hrApi", () => ({
    createEmployee: vi.fn(async () => ({ id: 9 })),
    updateEmployee: vi.fn(async (id: number) => ({ id })),
    archiveEmployee: vi.fn(async (id: number) => ({ id })),
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))

describe("empleados — detalle del drawer (ADR-0170)", () => {
    it.each(["save", "archive"] as const)("%s invalida solo el detalle de ese empleado", async (kind) => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        client.setQueryData(["/hr/employees", "7"], { id: 7 })
        client.setQueryData(["/hr/employees", "8"], { id: 8 })
        const wrapper = ({ children }: { children: React.ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
        const { result } = renderHook(() => useEmployeeMutations(), { wrapper })
        await act(async () => {
            if (kind === "save") await result.current.saveEmployee({ id: 7, payload: {} })
            else await result.current.archiveEmployee({ id: 7, is_active: false, end_date: "2026-12-01" })
        })
        expect(client.getQueryState(["/hr/employees", "7"])?.isInvalidated).toBe(true)
        expect(client.getQueryState(["/hr/employees", "8"])?.isInvalidated).toBe(false)
    })
})
