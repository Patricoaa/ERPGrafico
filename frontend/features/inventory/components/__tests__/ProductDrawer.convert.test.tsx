import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductInitialData } from "@/types/forms"
import type { SaveVariantRow } from "../../utils/variantDraft"

const mocks = vi.hoisted(() => ({ can: vi.fn<(p: string) => boolean>(), convert: vi.fn(), openEntity: vi.fn(), warning: vi.fn() }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: mocks.warning, error: vi.fn(), info: vi.fn() } }))
vi.mock("../../hooks/useConvertToVariants", () => ({ useConvertToVariants: () => ({ convertToVariants: mocks.convert }) }))
vi.mock("../../hooks/useProducts", async (orig) => ({ ...(await orig<typeof import("../../hooks/useProducts")>()), useProducts: () => ({ saveProduct: vi.fn(), fetchProductById: vi.fn(), products: [], isLoading: false }) }))
vi.mock("../../hooks/useUoMs", async (orig) => ({ ...(await orig<typeof import("../../hooks/useUoMs")>()), useUoMs: () => ({ uoms: [{ id: 1, name: "Unidad", category: 1, ratio: "1" }], isUoMsLoading: false }) }))
vi.mock("../../hooks/useWarehouses", async (orig) => ({ ...(await orig<typeof import("../../hooks/useWarehouses")>()), useWarehouses: () => ({ warehouses: [], isLoading: false }) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: mocks.can }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
vi.mock("@/components/providers/GlobalModalProvider", async (orig) => ({ ...(await orig<typeof import("@/components/providers/GlobalModalProvider")>()), useOptionalGlobalModalActions: () => ({ openEntity: mocks.openEntity, runGuarded: (action: () => void) => action() }), useGlobalModalActions: () => ({ openEntity: mocks.openEntity }) }))
vi.mock("@/features/comments", async (orig) => ({ ...(await orig<typeof import("@/features/comments")>()), EntitySidebar: () => null }))
vi.mock("../ProductAnalyticsModal", () => ({ ProductAnalyticsModal: () => null }))
vi.mock("../product/ProductVariantsTab", () => ({ ProductVariantsTab: () => null }))
vi.mock("../product/ProductManufacturingTab", () => ({ ProductManufacturingTab: () => null }))
vi.mock("@/components/selectors", async (orig) => ({ ...(await orig<typeof import("@/components/selectors")>()), CategorySelector: () => null }))
const rows: SaveVariantRow[] = [{ id: 38, values: [10] }, { values: [11], name: "Económica" }]
vi.mock("../product/CreateVariantsModal", () => ({
    CreateVariantsModal: ({ open, onSave }: { open: boolean; onSave: (rows: SaveVariantRow[], name: string) => Promise<void> }) =>
        open ? <button type="button" onClick={() => void onSave(rows, "Tarjetas")}>Confirmar conversión</button> : null,
}))

import { ProductDrawer } from "../ProductDrawer"

const product = {
    id: 38, name: "Tarjeta", code: "", internal_code: "PT-0017", product_type: "STORABLE", is_active: true,
    category: 3, uom: 1, sale_uom: 1, purchase_uom: 1, allowed_sale_uoms: [1], receiving_warehouse: null,
    track_inventory: true, can_be_sold: true, can_be_purchased: true, has_bom: false, has_variants: false,
    parent_template: null, attribute_values: [], boms: [], barcodes: [], image: null,
    pricing: { base: { id: 37, mode: "OPEN", gross: null, net: null }, adjustments: [], inherited_adjustments: [] },
} as unknown as ProductInitialData

const onOpenChange = vi.fn()
const onSuccess = vi.fn()
const show = async (change: Partial<ProductInitialData> = {}) => {
    render(<QueryClientProvider client={new QueryClient()}><ProductDrawer open onOpenChange={onOpenChange} initialData={{ ...product, ...change }} onSuccess={onSuccess} /></QueryClientProvider>)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    // LabeledSwitch no nombra su control: se busca por el grupo que lo rotula.
    const group = screen.getAllByText("Variantes").map((label) => label.closest("fieldset")).find(Boolean) as HTMLElement
    return within(group).getByRole("switch")
}

describe("ProductDrawer · convertir en producto con variantes (ADR-0241)", () => {
    beforeEach(() => {
        for (const mock of Object.values(mocks)) mock.mockReset()
        mocks.can.mockReturnValue(true)
        mocks.convert.mockResolvedValue({ template: 90, variant: 38, created: [91] })
        onOpenChange.mockReset()
        onSuccess.mockReset()
    })

    it("encender «Variantes» abre la conversión y, al terminar, la ficha de la plantilla", async () => {
        const toggle = await show()
        fireEvent.click(toggle)
        expect(toggle).not.toBeChecked()
        fireEvent.click(await screen.findByRole("button", { name: "Confirmar conversión" }))
        await waitFor(() => expect(mocks.openEntity).toHaveBeenCalledWith("inventory.product", 90))
        expect(mocks.convert).toHaveBeenCalledWith({ productId: 38, payload: { template_name: "Tarjetas", variants: [{ values: [10] }, { values: [11], name: "Económica" }] } })
        // Primero se cierra esta ficha: al revés, cerrarla quitaría el foco a la plantilla.
        expect(onOpenChange).toHaveBeenCalledWith(false)
        expect(onOpenChange.mock.invocationCallOrder[0]).toBeLessThan(mocks.openEntity.mock.invocationCallOrder[0])
        expect(onSuccess).toHaveBeenCalled()
    })

    it("con cambios sin guardar pide guardarlos antes", async () => {
        const toggle = await show()
        fireEvent.change(screen.getByPlaceholderText(/Talonarios/), { target: { value: "Tarjetón" } })
        fireEvent.click(toggle)
        await waitFor(() => expect(mocks.warning).toHaveBeenCalled())
        expect(screen.queryByRole("button", { name: "Confirmar conversión" })).toBeNull()
    })

    it.each([
        ["una variante", { parent_template: 5 }],
        ["un producto que ya usa variantes", { has_variants: true }],
        ["un producto archivado", { is_active: false }],
    ])("no se ofrece en %s", async (_, change) => {
        expect(await show(change as unknown as Partial<ProductInitialData>)).toBeDisabled()
    })

    it("no se ofrece sin permiso para crear productos", async () => {
        mocks.can.mockImplementation((p) => p !== "inventory.add_product")
        expect(await show()).toBeDisabled()
    })
})
