import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { TerminalSyncRun } from "../../types"

const m = vi.hoisted(() => ({ run: undefined as unknown, isError: false }))
vi.mock("../../hooks/useTerminalSync", () => ({
    useTerminalSyncRun: () => ({ run: m.run, isLoading: false, isError: m.isError }),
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
    beforeEach(() => { m.run = run; m.isError = false })

    it("muestra la ficha, los avisos y los conteos, sin pie de guardado", () => {
        render(<TerminalSyncRunDrawer id={3} open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Venta sin terminal")).toBeInTheDocument()
        expect(screen.getByText("Conteos")).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: /Guardar/ })).toBeNull()
    })

    it("si la carga falla muestra el error", () => {
        m.run = undefined
        m.isError = true
        render(<TerminalSyncRunDrawer id={3} open onOpenChange={vi.fn()} />)
        expect(screen.getByText(/No se pudo cargar/)).toBeInTheDocument()
    })
})
