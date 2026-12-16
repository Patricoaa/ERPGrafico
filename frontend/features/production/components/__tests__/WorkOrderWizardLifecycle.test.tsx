import { render, fireEvent, waitFor } from "@testing-library/react"
import { screen } from "@testing-library/dom"
import { vi, describe, it, expect, beforeEach } from "vitest"
import React, { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import api from "@/lib/api"
import type { WizardMode } from "../../types"
import { WorkOrderWizard } from "../WorkOrderWizard"

// The wizard must survive what its hosts do to it: close it on create, switch tabs,
// re-render with a new `mode` literal, or mount a second one next to it.

const product = { id: 5, name: "Producto X", code: "PX", uom: 1, category_id: 1, product_type: "MANUFACTURABLE", manufacturable_quantity: null, has_bom: true }
const order = {
    id: 7, number: "7", display_id: "OT-7", status: "IN_PROGRESS", current_stage: "PRESS",
    stage_data: {}, materials: [], workflow_tasks: [], requires_prepress: false, requires_press: true,
    requires_postpress: false, stage_plan: ["MATERIAL_ASSIGNMENT", "PRESS", "RECTIFICATION", "FINISHED"],
}

vi.mock("@/lib/api", () => ({
    default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn() },
}))

// The real grid is virtualized: without layout it renders no card.
vi.mock("@/components/selectors/ProductGridPicker", async (importOriginal) => ({
    ...(await importOriginal<object>()),
    ProductGridPicker: ({ products, onProductClick }: { products: { id: number; name: string }[]; onProductClick: (p: unknown) => void }) => (
        <>{products.map((p) => <button key={p.id} type="button" onClick={() => onProductClick(p)}>{p.name}</button>)}</>
    ),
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

const createMode = (): WizardMode => ({ kind: "create", defaultOtType: "NONE" })

function withClient(children: React.ReactNode) {
    return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

class Boundary extends React.Component<{ children: React.ReactNode; onError: (message: string) => void }, { failed: boolean }> {
    state = { failed: false }
    static getDerivedStateFromError() { return { failed: true } }
    componentDidCatch(error: Error) { this.props.onError(error.message) }
    render() { return this.state.failed ? null : this.props.children }
}

/** A host that closes the creation wizard once the order exists, like the orders page. */
function ClosingHost({ onError }: { onError: (message: string) => void }) {
    const [open, setOpen] = useState(true)
    return (
        <Boundary onError={onError}>
            <WorkOrderWizard mode={createMode()} open={open} onOpenChange={setOpen} onCreated={() => setOpen(false)} />
        </Boundary>
    )
}

async function chooseProduct() {
    fireEvent.click(await screen.findByText("Producción para Stock"))
    fireEvent.click(await screen.findByText("Producto X"))
}

async function fillAndConfirm() {
    await chooseProduct()
    fireEvent.change(await quantityInput(), { target: { value: "10" } })
    await submitAndConfirm()
}

async function quantityInput(): Promise<HTMLInputElement> {
    await screen.findByText("Cantidad a Fabricar")
    return document.querySelector<HTMLInputElement>("#wizard-basic-form input")!
}

async function submitAndConfirm() {
    await new Promise((resolve) => setTimeout(resolve, 200))
    fireEvent.submit(document.getElementById("wizard-basic-form")!)
    fireEvent.click(await screen.findByRole("button", { name: "Crear orden" }))
}

beforeEach(() => {
    vi.mocked(api.get).mockReset().mockImplementation((url: string) => {
        if (url.includes("production/orders/7")) return Promise.resolve({ data: order })
        if (url.includes("inventory/products/5")) return Promise.resolve({ data: product })
        if (url.includes("inventory/products")) return Promise.resolve({ data: { count: 1, next: null, previous: null, results: [product] } })
        if (url.includes("inventory/uoms")) return Promise.resolve({ data: [{ id: 1, name: "Unidad", category: 1, ratio: 1 }] })
        return Promise.resolve({ data: { results: [], lines: [], relations: [] } })
    })
    vi.mocked(api.post).mockReset().mockResolvedValue({ data: { id: 7 } })
    vi.mocked(api.patch).mockReset().mockResolvedValue({ data: order })
    modals.openEntity.mockReset()
})

describe("WorkOrderWizard — lifecycle", () => {
    it("survives a host that closes it on create", async () => {
        const errors: string[] = []
        render(withClient(<ClosingHost onError={(m) => errors.push(m)} />))

        await fillAndConfirm()

        await waitFor(() => expect(api.post).toHaveBeenCalled())
        await new Promise((resolve) => setTimeout(resolve, 300))
        expect(errors).toEqual([])
    }, 30000)

    it("keeps the draft through a tab switch and a host re-render", async () => {
        const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
        const tree = (open: boolean) => (
            <QueryClientProvider client={client}>
                <WorkOrderWizard mode={createMode()} open={open} onOpenChange={vi.fn()} />
            </QueryClientProvider>
        )
        const { rerender } = render(tree(true))
        await chooseProduct()
        fireEvent.change(await quantityInput(), { target: { value: "10" } })

        rerender(tree(true))
        rerender(tree(false))
        rerender(tree(true))

        expect(await quantityInput()).toHaveProperty("value", "10")
    }, 30000)

    it("does not share its state with another mounted wizard", async () => {
        const tree = (withDraft: boolean) => withClient(
            <>
                <WorkOrderWizard mode={{ kind: "manage", orderId: 7 }} open onOpenChange={vi.fn()} />
                {withDraft && <WorkOrderWizard mode={createMode()} open={false} onOpenChange={vi.fn()} />}
            </>,
        )
        const { rerender } = render(tree(true))
        expect(await screen.findByText("Indicaciones técnicas para el operador de prensa.")).toBeTruthy()

        rerender(tree(false))

        expect(screen.getByText("Indicaciones técnicas para el operador de prensa.")).toBeTruthy()
    }, 30000)

    it("sends a new idempotency key after the server rejects the order", async () => {
        vi.mocked(api.post).mockReset()
            .mockRejectedValueOnce({ response: { status: 400, data: { error: "no" } } })
            .mockResolvedValue({ data: { id: 7 } })
        render(withClient(<WorkOrderWizard mode={createMode()} open onOpenChange={vi.fn()} />))

        await fillAndConfirm()
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(1))
        await new Promise((resolve) => setTimeout(resolve, 100))
        await submitAndConfirm()
        await waitFor(() => expect(api.post).toHaveBeenCalledTimes(2))

        const [first, second] = vi.mocked(api.post).mock.calls.map(
            (call) => (call[2] as { headers: Record<string, string> }).headers["Idempotency-Key"],
        )
        expect(second).not.toBe(first)
    }, 30000)

    it("can save the current stage it is editing", async () => {
        render(withClient(<WorkOrderWizard mode={{ kind: "manage", orderId: 7 }} open onOpenChange={vi.fn()} />))

        fireEvent.click(await screen.findByRole("button", { name: /Editar/ }))
        fireEvent.click(await screen.findByRole("button", { name: /Guardar cambios/ }))

        await waitFor(() => expect(api.patch).toHaveBeenCalledWith(
            "/production/orders/7/update_section/", { section: "press", payload: { press_specs: "" } },
        ))
    }, 30000)
})
