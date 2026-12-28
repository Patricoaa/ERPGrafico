import { render, fireEvent, waitFor } from "@testing-library/react"
import { screen, within } from "@testing-library/dom"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import api from "@/lib/api"
import { WorkOrderWizard } from "../WorkOrderWizard"

// Stage approvals (ADR-0229): the panel opens by itself, asks for what the server
// demands, and a rejected approval can be started over.

let currentOrder: Record<string, unknown> = {}

vi.mock("@/lib/api", () => ({
    default: {
        get: vi.fn().mockImplementation((url: string) => {
            if (url.includes("production/orders/7")) return Promise.resolve({ data: currentOrder })
            return Promise.resolve({ data: { results: [], lines: [], relations: [] } })
        }),
        post: vi.fn().mockResolvedValue({ data: {} }),
        patch: vi.fn().mockResolvedValue({ data: {} }),
        put: vi.fn(),
    },
}))

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn(), refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams(),
    usePathname: () => "/production/orders",
}))

vi.mock("@/contexts/AuthContext", () => ({
    useAuth: () => ({ user: { id: 1, name: "Test User", is_superuser: true, groups: [] }, token: "t" }),
}))

const modals = {
    openEntity: vi.fn(), closeEntity: vi.fn(), goBackEntity: vi.fn(), setEntityDisplay: vi.fn(),
    registerSheet: vi.fn(), unregisterSheet: vi.fn(), isSubModalActive: false,
    getSheetOffset: () => 0, getSheetIndex: () => 0, isSheetCollapsed: () => false,
    expandedSheetWidth: 0, totalSheetsWidth: 0,
}
vi.mock("@/components/providers/GlobalModalProvider", async (importOriginal) => {
    const actual = await importOriginal<typeof import("@/components/providers/GlobalModalProvider")>()
    return { ...actual, useGlobalModals: () => modals, useGlobalModalActions: () => modals }
})

global.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
}
window.matchMedia = ((query: string) => ({
    matches: false, media: query, onchange: null,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
})) as typeof window.matchMedia
window.HTMLElement.prototype.scrollIntoView = function () {}
window.HTMLElement.prototype.hasPointerCapture = function () { return false }
window.HTMLElement.prototype.releasePointerCapture = function () {}

const orderWithApproval = (status: string) => ({
    id: 7, number: "7", display_id: "OT-7", status: "IN_PROGRESS", current_stage: "PREPRESS",
    stage_data: { design_needed: true }, materials: [], requires_prepress: true, requires_press: false,
    requires_postpress: false, stage_plan: ["MATERIAL_ASSIGNMENT", "PREPRESS", "RECTIFICATION", "FINISHED"],
    workflow_tasks: [{
        id: 3, task_type: "OT_PREPRESS_APPROVAL", status, events_data: [], attachments_data: [], created_at: "2026-01-01T00:00:00Z",
        requirements: { comment: "Escriba un comentario sobre la aprobación del diseño.", evidence: "Adjunte la evidencia." },
    }],
})

const renderWizard = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <WorkOrderWizard mode={{ kind: "manage", orderId: 7 }} open onOpenChange={vi.fn()} />
        </QueryClientProvider>,
    )

beforeEach(() => {
    vi.mocked(api.post).mockClear()
})

describe("WorkOrderWizard — stage approvals", () => {
    it("shows the approval at the end of the stage and asks for comment and evidence, without a checkbox", async () => {
        currentOrder = orderWithApproval("PENDING")
        renderWizard()

        expect(await screen.findByText("Comentario y evidencia")).toBeTruthy()
        expect(screen.queryByRole("checkbox")).toBeNull()
        expect(screen.getByText("Escriba un comentario sobre la aprobación del diseño.")).toBeTruthy()
        // The approval closes the stage's content (center), not the right rail.
        const section = screen.getByRole("region", { name: "Aprobación" })
        expect(within(section).getByText("Pendiente")).toBeTruthy()
        expect(within(section).getByText("Comentario y evidencia")).toBeTruthy()
    }, 30000)

    it("rejects the approval from the work order, with a reason (ADR-0262)", async () => {
        currentOrder = orderWithApproval("PENDING")
        renderWizard()

        fireEvent.click(await screen.findByRole("button", { name: "Rechazar…" }))
        expect(await screen.findByRole("button", { name: "Rechazar" })).toBeDisabled()
        fireEvent.change(screen.getByPlaceholderText("Indique por qué se rechaza…"), { target: { value: "Color errado" } })
        fireEvent.click(screen.getByRole("button", { name: "Rechazar" }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith("workflow/tasks/3/reject/", { notes: "Color errado" }))
    }, 30000)

    it("starts a rejected approval over, with a reason", async () => {
        currentOrder = orderWithApproval("REJECTED")
        renderWizard()

        fireEvent.click(await screen.findByRole("button", { name: /Reiniciar aprobación/ }))
        fireEvent.change(await screen.findByPlaceholderText("Ej.: se corrigió lo observado"), { target: { value: "Corregido" } })
        fireEvent.click(screen.getByRole("button", { name: "Reiniciar" }))

        await waitFor(() => expect(api.post).toHaveBeenCalledWith(
            "/production/orders/7/restart_approval/", { reason: "Corregido" },
        ))
    }, 30000)

    it("starts with the stages rail collapsed, and the toggle expands it", async () => {
        currentOrder = orderWithApproval("PENDING")
        window.localStorage.clear()
        renderWizard()

        await screen.findByText("Comentario y evidencia")
        const rail = document.querySelector("[data-rail-header]")!.closest("[data-collapsed]")
        expect(rail).not.toBeNull()

        fireEvent.click(screen.getByRole("button", { name: "Expandir etapas" }))
        expect(document.querySelector("[data-rail-header]")!.closest("[data-collapsed]")).toBeNull()
    }, 30000)
})
