import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductInitialData } from "@/types/forms"

const { saveProduct } = vi.hoisted(() => ({ saveProduct: vi.fn<(args: { id: number | null; payload: FormData }) => Promise<unknown>>() }))
vi.mock("../../hooks/useProducts", async (orig) => ({ ...(await orig<typeof import("../../hooks/useProducts")>()), useProducts: () => ({ saveProduct, fetchProductById: vi.fn(), products: [], isLoading: false }) }))
vi.mock("../../hooks/useUoMs", async (orig) => ({ ...(await orig<typeof import("../../hooks/useUoMs")>()), useUoMs: () => ({ uoms: [{ id: 1, name: "Unidad", category: 1, ratio: "1" }], isUoMsLoading: false }) }))
vi.mock("../../hooks/useWarehouses", async (orig) => ({ ...(await orig<typeof import("../../hooks/useWarehouses")>()), useWarehouses: () => ({ warehouses: [], isLoading: false }) }))
vi.mock("@/hooks/useVariants", () => ({ useVariants: () => ({ isLoading: false, variants: [
    { id: 38, name: "Hereda", own_base: null },
    { id: 39, name: "Propia", own_base: { id: 7, mode: "FIXED", gross: 2000 } },
] }) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
vi.mock("@/components/providers/GlobalModalProvider", async (orig) => ({ ...(await orig<typeof import("@/components/providers/GlobalModalProvider")>()), useOptionalGlobalModalActions: () => null, useGlobalModalActions: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/features/comments", async (orig) => ({ ...(await orig<typeof import("@/features/comments")>()), EntitySidebar: () => null }))
vi.mock("../ProductAnalyticsModal", () => ({ ProductAnalyticsModal: () => null }))
vi.mock("../product/ProductVariantsTab", () => ({ ProductVariantsTab: () => null }))
vi.mock("../product/ProductManufacturingTab", () => ({ ProductManufacturingTab: () => null }))
vi.mock("@/components/selectors", async (orig) => ({ ...(await orig<typeof import("@/components/selectors")>()), CategorySelector: () => null }))

import { ProductDrawer } from "../ProductDrawer"

const template = {
    id: 1, name: "Tarjeta", code: "", internal_code: "PT-0001", product_type: "STORABLE",
    category: 3, uom: 1, sale_uom: 1, purchase_uom: 1, allowed_sale_uoms: [1], receiving_warehouse: null,
    track_inventory: true, can_be_sold: true, can_be_purchased: true, has_bom: false, has_variants: true,
    parent_template: null, attribute_values: [], boms: [], image: null, barcodes: [],
    pricing: { base: { id: 4, mode: "FIXED", gross: 1000, net: 840 }, adjustments: [], inherited_adjustments: [] },
} as unknown as ProductInitialData

async function open() {
    const { baseElement } = render(<QueryClientProvider client={new QueryClient()}><ProductDrawer open onOpenChange={() => {}} initialData={template} onSuccess={() => {}} /></QueryClientProvider>)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    return async (amount?: string) => {
        if (amount !== undefined) fireEvent.change(screen.getByRole("spinbutton", { name: "Precio de Propia" }), { target: { value: amount } })
        fireEvent.submit(baseElement.querySelector("form")!)
        await act(() => new Promise((r) => setTimeout(r, 50)))
    }
}

describe("ProductDrawer · precios de las variantes (#851)", () => {
    beforeEach(() => { saveProduct.mockReset().mockResolvedValue(template) })

    it("guarda junto con la plantilla solo la variante editada", async () => {
        const save = await open()
        await save("2500")
        await waitFor(() => expect(saveProduct).toHaveBeenCalledTimes(1))
        const sent = saveProduct.mock.calls[0][0].payload.get("variant_updates")
        expect(JSON.parse(String(sent))).toEqual([{ id: 39, pricing: { base: { id: 7, mode: "FIXED", gross: 2500 } } }])
    }, 15000)

    it("sin cambios no envía variantes", async () => {
        const save = await open()
        await save()
        expect(saveProduct.mock.calls[0][0].payload.has("variant_updates")).toBe(false)
    }, 15000)

    it("un precio propio en cero no se envía y se marca en su fila", async () => {
        const save = await open()
        await save("0")
        expect(saveProduct).not.toHaveBeenCalled()
        expect(await screen.findByText("El precio debe ser mayor a 0")).toBeInTheDocument()
    }, 15000)

    it("un rechazo del servidor aparece en la fila de esa variante", async () => {
        const details = { "variant_updates.0.pricing.base.gross": ["Precio no permitido"] }
        saveProduct.mockRejectedValue({ response: { status: 400, data: { error: { message: "x", code: "validation_error", details } } } })
        const save = await open()
        await save("2500")
        const row = screen.getByRole("spinbutton", { name: "Precio de Propia" }).closest("tr")
        await waitFor(() => expect(row).toHaveTextContent("Precio no permitido"))
    }, 15000)

    it("un código rechazado lleva a Almacenamiento, en la fila de su variante", async () => {
        const details = { "variant_updates.0.barcodes": ["El código «555» ya pertenece a PT-9 - Otro."] }
        saveProduct.mockRejectedValue({ response: { status: 400, data: { error: { message: "x", code: "validation_error", details } } } })
        const save = await open()
        fireEvent.change(screen.getByLabelText("Código — Propia"), { target: { value: "555" } })
        await save()
        const sent = saveProduct.mock.calls[0][0].payload.get("variant_updates")
        expect(JSON.parse(String(sent))).toEqual([{ id: 39, barcodes: [{ code: "555", description: "" }] }])
        await waitFor(() => expect(screen.getByLabelText("Código — Propia").closest("tr")).toHaveTextContent("ya pertenece a PT-9"))
        expect(screen.getByRole("tab", { name: /Almacenamiento/ })).toHaveAttribute("data-state", "active")
    }, 15000)

    it("un nombre rechazado lleva a la pestaña Variantes", async () => {
        const details = { "variant_updates.0.name": ["Nombre no válido"] }
        saveProduct.mockRejectedValue({ response: { status: 400, data: { error: { message: "x", code: "validation_error", details } } } })
        const save = await open()
        await save("2500")
        await waitFor(() => expect(screen.getByRole("tab", { name: /Variantes/ })).toHaveAttribute("data-state", "active"))
    }, 15000)
})
