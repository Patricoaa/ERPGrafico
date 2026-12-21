import { render, fireEvent, waitFor } from "@testing-library/react"
import { screen } from "@testing-library/dom"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import api from "@/lib/api"
import { WorkOrderWizard } from "../WorkOrderWizard"

// A manual OT shows what is mandatory and rejects it on the field.

const product = {
    id: 5, name: "Producto X", code: "PX", uom: 1, category_id: 1, product_type: "MANUFACTURABLE", has_bom: false,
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
vi.mock("@/components/selectors/ProductGridPicker", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    // The real grid is virtualized and renders nothing in jsdom.
    ProductGridPicker: ({ products, onProductClick }: { products: { id: number; name: string }[]; onProductClick: (p: unknown) => void }) => (
        <>{products.map((p) => <button key={p.id} type="button" onClick={() => onProductClick(p)}>{p.name}</button>)}</>
    ),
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

beforeEach(() => {
    vi.mocked(api.get).mockReset().mockImplementation((url: string) => {
        if (url.includes("inventory/products/5")) return Promise.resolve({ data: product })
        if (url.includes("inventory/products")) return Promise.resolve({ data: { count: 1, next: null, previous: null, results: [product] } })
        if (url.includes("inventory/uoms")) return Promise.resolve({ data: [{ id: 1, name: "Unidad", category: 1, ratio: 1 }] })
        if (url.includes("production/orders/7")) return Promise.resolve({ data: { id: 7, materials: [], workflow_tasks: [], stage_data: {} } })
        return Promise.resolve({ data: { count: 0, next: null, previous: null, results: [] } })
    })
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { id: 7 } })
})

async function openConfig() {
    render(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <WorkOrderWizard mode={{ kind: "create", defaultOtType: "NONE" }} open onOpenChange={vi.fn()} />
        </QueryClientProvider>,
    )
    fireEvent.click(await screen.findByText("Producción para Stock"))
    fireEvent.click(await screen.findByText("Producto X"))
    await screen.findByText("Configuración de Fabricación")
    await new Promise((resolve) => setTimeout(resolve, 300))
}

const submit = () => fireEvent.submit(document.getElementById("wizard-basic-form")!)
// LabeledInput does not tie its label to the control, so fields are found in the form.
const field = (selector: string) => document.querySelector<HTMLInputElement>(`#wizard-basic-form ${selector}`)!
const quantity = () => field("input")
const type = (element: HTMLElement, value: string) => fireEvent.change(element, { target: { value } })

describe("WorkOrderWizard — manual creation", () => {
    it("rejects a missing quantity on its field and does not ask for the description", async () => {
        await openConfig()

        submit()

        expect(await screen.findByText("La cantidad debe ser mayor que cero")).toBeInTheDocument()
        expect(screen.queryByText(/La descripción es obligatoria/)).toBeNull()
        expect(screen.queryByText("Instrucciones internas")).toBeNull()
        expect(screen.queryByRole("button", { name: "Crear orden" })).toBeNull()
    }, 30000)

    it("warns about no phases and sends the planning", async () => {
        await openConfig()
        type(quantity(), "10")
        type(screen.getByPlaceholderText(/Detalles específicos/), "Tríptico")

        submit()

        expect(await screen.findByText(/no tiene ninguna fase/)).toBeInTheDocument()
        fireEvent.click(screen.getByRole("button", { name: "Crear orden" }))
        await waitFor(() => expect(api.post).toHaveBeenCalled())
        const body = vi.mocked(api.post).mock.calls[0][1] as FormData
        expect(body.get("quantity")).toBe("10")
        expect(body.get("uom_id")).toBe("1")
        expect(body.get("start_date")).toBeTruthy()
        expect(JSON.parse(String(body.get("stage_data")))).toMatchObject({ product_description: "Tríptico" })
    }, 30000)

    it("creates the order without a job description", async () => {
        await openConfig()
        type(quantity(), "10")

        submit()

        await waitFor(() => expect(screen.getByRole("button", { name: "Crear orden" })).toBeInTheDocument())
        expect(screen.queryByText(/La descripción es obligatoria/)).toBeNull()
    }, 30000)

    it("keeps the quantity when coming back and picking the same product", async () => {
        await openConfig()
        type(quantity(), "25")

        fireEvent.click(screen.getAllByRole("button", { name: /Anterior/ })[0])
        fireEvent.click(await screen.findByRole("button", { name: "Producto X" }))

        await screen.findByText("Configuración de Fabricación")
        await waitFor(() => expect(quantity()).toHaveValue("25"))
    }, 30000)
})
