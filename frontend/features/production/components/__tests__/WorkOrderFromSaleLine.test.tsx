import { render, fireEvent, waitFor } from "@testing-library/react"
import { screen } from "@testing-library/dom"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import api from "@/lib/api"
import { WorkOrderWizard } from "../WorkOrderWizard"

// Creating the OT of a sale line by hand keeps what was configured when selling it.

let line: Record<string, unknown> = {}
const product = {
    id: 5, name: "Producto X", code: "PX", uom: 1, category_id: 1, product_type: "MANUFACTURABLE",
    mfg_enable_press: true,
}

vi.mock("@/lib/api", () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() } }))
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

const baseLine = {
    id: 9, product_id: 5, product: 5, product_name: "Producto X", quantity: 10, uom: 1,
    fulfillment_mode: "WORKSHOP", work_order_summary: null,
}

beforeEach(() => {
    vi.mocked(api.get).mockReset().mockImplementation((url: string) => {
        if (url.includes("sales/orders/3")) return Promise.resolve({ data: { id: 3, lines: [line] } })
        if (url.includes("production/orders/7")) return Promise.resolve({ data: { id: 7, materials: [], workflow_tasks: [], stage_data: {} } })
        if (url.includes("inventory/products/5")) return Promise.resolve({ data: product })
        if (url.includes("inventory/uoms")) return Promise.resolve({ data: [{ id: 1, name: "Unidad", category: 1, ratio: 1 }] })
        return Promise.resolve({ data: { count: 0, next: null, previous: null, results: [] } })
    })
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { id: 7 } })
})

const renderFromSaleOrder = () =>
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <WorkOrderWizard
                mode={{ kind: "create", defaultOtType: "LINKED", initialData: { sale_order: "3", sale_line: "9" } }}
                open
                onOpenChange={vi.fn()}
            />
        </QueryClientProvider>,
    )

async function createAndReadStageData(): Promise<Record<string, unknown>> {
    await screen.findByText("Configuración de Fabricación")
    await new Promise((resolve) => setTimeout(resolve, 300))
    fireEvent.submit(document.getElementById("wizard-basic-form")!)
    fireEvent.click(await screen.findByRole("button", { name: "Crear orden" }))
    await waitFor(() => expect(api.post).toHaveBeenCalled())
    const body = vi.mocked(api.post).mock.calls[0][1] as FormData
    return JSON.parse(String(body.get("stage_data"))) as Record<string, unknown>
}

describe("WorkOrderWizard — from a sale line", () => {
    it("sends the configuration made when selling", async () => {
        line = {
            ...baseLine,
            manufacturing_data: {
                phases: { prepress: true, press: true, postpress: false },
                specifications: { prepress: "Sangrado 3mm", press: "4/4", postpress: "" },
                design_needed: true, design_filenames: ["arte.pdf"], folio_enabled: true, folio_start: "100",
                description: "Urgente", product_description: "Tríptico",
                contact: { id: 4, name: "Ana", tax_id: "1-9" },
            },
        }
        renderFromSaleOrder()

        expect(await createAndReadStageData()).toMatchObject({
            phases: { prepress: true, press: true, postpress: false },
            prepress_specs: "Sangrado 3mm", press_specs: "4/4", design_needed: true,
            design_attachments: ["arte.pdf"], folio_enabled: true, folio_start: "100",
            internal_notes: "Urgente", product_description: "Tríptico", contact_id: 4,
        })
    }, 30000)

    it("falls back to the product's phases when the line was not configured", async () => {
        line = { ...baseLine, manufacturing_data: null }
        renderFromSaleOrder()

        expect(await createAndReadStageData()).toMatchObject({ phases: { prepress: false, press: true, postpress: false } })
    }, 30000)

    it("stays on the line selection when coming back to it", async () => {
        line = { ...baseLine, manufacturing_data: null }
        renderFromSaleOrder()
        await screen.findByText("Configuración de Fabricación")

        fireEvent.click(screen.getAllByRole("button", { name: /Anterior/ })[0])
        await new Promise((resolve) => setTimeout(resolve, 400))

        expect(screen.queryByText("Configuración de Fabricación")).toBeNull()
    }, 30000)
})
