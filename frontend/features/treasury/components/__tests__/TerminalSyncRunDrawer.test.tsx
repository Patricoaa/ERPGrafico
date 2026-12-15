import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TerminalSyncRun } from "../../types"

const m = vi.hoisted(() => ({
    run: undefined as unknown,
    isError: false,
    sales: [] as unknown[],
    salesFilters: [] as { outcome?: string }[],
}))
vi.mock("../../hooks/useTerminalSync", () => ({
    useTerminalSyncRun: () => ({ run: m.run, isLoading: false, isError: m.isError }),
    useTerminalSyncRunSales: (_id: number, filters: { outcome?: string }) => {
        m.salesFilters.push(filters)
        return { page: { count: m.sales.length }, sales: m.sales, isLoading: false, isRefetching: false, isError: false, refetch: vi.fn() }
    },
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: () => null,
}))

import { TerminalSyncRunDrawer } from "../TerminalSyncRunDrawer"

const run = {
    id: 3, provider_name: "TUU Local", status: "SUCCESS", trigger: "MANUAL", start_date: "2026-11-01", end_date: "2026-11-07",
    started_at: "2026-11-08T10:00:00-03:00", finished_at: "2026-11-08T10:01:00-03:00", triggered_by_name: "Ana", attempts: 1,
    fetched_count: 12, created_count: 10, updated_count: 2, error_message: "", warnings: ["Venta sin terminal"],
} as unknown as TerminalSyncRun

describe("TerminalSyncRunDrawer sobre EntityDrawer record (ADR-0170)", () => {
    beforeEach(() => { m.run = run; m.isError = false; m.sales = []; m.salesFilters = [] })

    it("muestra la ficha, los avisos y los conteos, sin pie de guardado", () => {
        render(<TerminalSyncRunDrawer id={3} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Venta sin terminal")).toBeInTheDocument()
        expect(screen.getByRole("group", { name: "Conteos de la importación" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull()
    })

    it("Detalle lista las ventas con su resultado y filtra por él", async () => {
        m.sales = [{ id: 9, display_id: "TCV-13347", transaction_at: "2026-11-02T10:00:00-03:00", total_amount: "3200", outcome: "CREATED" }]
        render(<TerminalSyncRunDrawer id={3} open onOpenChange={vi.fn()} />)
        expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Resumen", "Detalle"])
        await userEvent.click(screen.getByRole("tab", { name: "Detalle" }))
        expect(screen.getByText("13347")).toBeInTheDocument()
        await userEvent.click(screen.getByRole("radio", { name: "Actualizada" }))
        expect(m.salesFilters.at(-1)?.outcome).toBe("UPDATED")
    })

    it("Detalle avisa que las importaciones antiguas no registraban sus ventas", async () => {
        render(<TerminalSyncRunDrawer id={3} open onOpenChange={vi.fn()} />)
        await userEvent.click(screen.getByRole("tab", { name: "Detalle" }))
        expect(screen.getByText("Sin registro por venta")).toBeInTheDocument()
    })

    it("si la carga falla muestra el error", () => {
        m.run = undefined
        m.isError = true
        render(<TerminalSyncRunDrawer id={3} open onOpenChange={vi.fn()} />)
        expect(screen.getByText(/No se pudo cargar/)).toBeInTheDocument()
    })
})
