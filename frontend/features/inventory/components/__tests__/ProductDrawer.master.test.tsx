import { act, render, screen, waitFor } from "@testing-library/react"
import { fireEvent } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { FieldValues, UseFormReturn } from "react-hook-form"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductInitialData } from "@/types/forms"

const { saveProduct } = vi.hoisted(() => ({ saveProduct: vi.fn<(args: { id: number | null; payload: FormData }) => Promise<unknown>>() }))
const guard = vi.hoisted(() => ({ form: null as UseFormReturn<FieldValues> | null, isDirty: false }))
// Como la guarda real: observa isDirty (RHF solo lo calcula si alguien lo lee).
vi.mock("@/hooks/useDirtyGuard", async () => {
    const { useFormState } = await import("react-hook-form")
    return {
        useDirtyGuard: ({ form }: { form: UseFormReturn<FieldValues> }) => {
            guard.form = form
            guard.isDirty = useFormState({ control: form.control }).isDirty
        },
    }
})
vi.mock("../../hooks/useProducts", async (orig) => ({ ...(await orig<typeof import("../../hooks/useProducts")>()), useProducts: () => ({ saveProduct, fetchProductById: vi.fn(), products: [], isLoading: false }) }))
vi.mock("../../hooks/useUoMs", async (orig) => ({ ...(await orig<typeof import("../../hooks/useUoMs")>()), useUoMs: () => ({ uoms: [{ id: 1, name: "Unidad", category: 1, ratio: "1" }], isUoMsLoading: false }) }))
vi.mock("../../hooks/useWarehouses", async (orig) => ({ ...(await orig<typeof import("../../hooks/useWarehouses")>()), useWarehouses: () => ({ warehouses: [], isLoading: false }) }))
const auth = vi.hoisted(() => ({ can: vi.fn<(p: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: auth.can }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
vi.mock("@/components/providers/GlobalModalProvider", async (orig) => ({ ...(await orig<typeof import("@/components/providers/GlobalModalProvider")>()), useOptionalGlobalModalActions: () => null, useGlobalModalActions: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/features/comments", async (orig) => ({ ...(await orig<typeof import("@/features/comments")>()), EntitySidebar: () => null }))
vi.mock("../ProductAnalyticsModal", () => ({ ProductAnalyticsModal: () => null }))
vi.mock("../product/ProductVariantsTab", () => ({ ProductVariantsTab: () => null }))
vi.mock("../product/ProductManufacturingTab", () => ({ ProductManufacturingTab: () => null }))
vi.mock("@/components/selectors", async (orig) => ({ ...(await orig<typeof import("@/components/selectors")>()), CategorySelector: () => null }))

import { ProductDrawer } from "../ProductDrawer"

// Detalle real (GET /inventory/products/38/) reducido a lo que lee el formulario.
const product = {
    id: 38, name: "Producto Alamacenable Nuevo", code: "", internal_code: "PT-0017", product_type: "STORABLE",
    category: 3, uom: 1, sale_uom: 1, purchase_uom: null, allowed_sale_uoms: [1], receiving_warehouse: null,
    track_inventory: true, can_be_sold: true, can_be_purchased: true, has_bom: false, has_variants: false,
    parent_template: null, attribute_values: [], boms: [], image: null,
    pricing: { base: { id: 37, mode: "OPEN", gross: null, net: null }, adjustments: [], inherited_adjustments: [] },
} as unknown as ProductInitialData


const setup = (props: Partial<React.ComponentProps<typeof ProductDrawer>> = {}) =>
    render(<QueryClientProvider client={new QueryClient()}><ProductDrawer open onOpenChange={() => {}} initialData={product} onSuccess={() => {}} {...props} /></QueryClientProvider>)
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("ProductDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { auth.can.mockReset(); auth.can.mockReturnValue(true) })

    it("creación: pie «Crear Producto» y sin ⋮", async () => {
        setup({ initialData: undefined })
        expect(await screen.findByRole("button", { name: "Crear Producto" })).toBeInTheDocument()
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("creación: envía las variantes elegidas, salvo que se apaguen", async () => {
        saveProduct.mockReset().mockRejectedValue(new Error("no guardar"))
        const { baseElement } = setup({ initialData: undefined })
        await screen.findByRole("button", { name: "Crear Producto" })
        const form = guard.form!
        const newVariants = [{ values: [10], name: "" }]
        const submit = async (hasVariants: boolean) => {
            await act(async () => {
                for (const [name, value] of Object.entries({ name: "Tarjeta", category: "3", product_type: "STORABLE", uom: "1", sale_uom: "1", can_be_sold: false, has_variants: hasVariants, new_variants: newVariants })) form.setValue(name, value)
            })
            fireEvent.submit(baseElement.querySelector("form")!)
        }
        await submit(true)
        await waitFor(() => expect(saveProduct).toHaveBeenCalledTimes(1))
        expect(JSON.parse(String(saveProduct.mock.calls[0][0].payload.get("new_variants")))).toEqual(newVariants)
        await submit(false)
        await waitFor(() => expect(saveProduct).toHaveBeenCalledTimes(2))
        expect(saveProduct.mock.calls[1][0].payload.has("new_variants")).toBe(false)
    }, 15000)

    it("con registro: «Guardar Cambios» y ⋮ con el análisis del producto", async () => {
        setup()
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Análisis del producto" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y nombre deshabilitado", async () => {
        auth.can.mockReturnValue(false)
        setup()
        expect(await screen.findByText("No tienes permiso para editar producto")).toBeInTheDocument()
        await act(() => new Promise((r) => setTimeout(r, 50)))
        expect(screen.getByDisplayValue("Producto Alamacenable Nuevo")).toBeDisabled()
    })

    it("con el detalle pendiente el nombre está bloqueado y el ⋮ vacío", async () => {
        setup({ recordPending: true })
        await act(() => new Promise((r) => setTimeout(r, 50)))
        expect(screen.getByDisplayValue("Producto Alamacenable Nuevo")).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("abre una plantilla con variantes (sus códigos van en cada variante)", async () => {
        setup({ initialData: { ...product, has_variants: true, barcodes: [] } })
        expect(await screen.findByRole("button", { name: "Guardar Cambios" })).toBeInTheDocument()
    })
})
