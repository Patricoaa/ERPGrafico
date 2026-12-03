import { act, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { FieldValues, UseFormReturn } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import type { ProductInitialData } from "@/types/forms"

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
vi.mock("../../hooks/useProducts", async (orig) => ({ ...(await orig<typeof import("../../hooks/useProducts")>()), useProducts: () => ({ saveProduct: vi.fn(), fetchProductById: vi.fn(), products: [], isLoading: false }) }))
vi.mock("../../hooks/useUoMs", async (orig) => ({ ...(await orig<typeof import("../../hooks/useUoMs")>()), useUoMs: () => ({ uoms: [{ id: 1, name: "Unidad", category: 1, ratio: "1" }], isUoMsLoading: false }) }))
vi.mock("../../hooks/useWarehouses", async (orig) => ({ ...(await orig<typeof import("../../hooks/useWarehouses")>()), useWarehouses: () => ({ warehouses: [], isLoading: false }) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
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

describe("ProductDrawer · abrir un producto existente", () => {
    it("no deja el formulario modificado y muestra su precio abierto", async () => {
        render(<QueryClientProvider client={new QueryClient()}><ProductDrawer open onOpenChange={() => {}} initialData={product} onSuccess={() => {}} /></QueryClientProvider>)
        await act(() => new Promise((r) => setTimeout(r, 50)))
        // Los efectos del drawer reescriben campos con su mismo valor y `shouldDirty` (p. ej.
        // track_inventory por el tipo): eso recalcula isDirty contra los valores iniciales.
        act(() => { guard.form!.setValue("track_inventory", true, { shouldDirty: true }) })
        expect(guard.isDirty).toBe(false)
        await userEvent.click(await screen.findByRole("tab", { name: /Precio/ }))
        const toggle = await screen.findByLabelText("Modo del precio base")
        expect(Array.from(toggle.querySelectorAll("[data-state=on]")).map((e) => e.textContent)).toEqual(["Abierto"])
        expect(guard.isDirty).toBe(false)
    })
})
