import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductInitialData } from "@/types/forms"

const { saveProduct } = vi.hoisted(() => ({ saveProduct: vi.fn<(args: { id: number | null; payload: FormData }) => Promise<unknown>>() }))
vi.mock("../../hooks/useProducts", async (orig) => ({ ...(await orig<typeof import("../../hooks/useProducts")>()), useProducts: () => ({ saveProduct, fetchProductById: vi.fn(), products: [], isLoading: false }) }))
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

const variant = {
    id: 39, name: "Tarjeta (Rojo)", variant_display_name: null, code: "", internal_code: "PT-0018", product_type: "STORABLE",
    category: 3, uom: 1, sale_uom: 1, purchase_uom: 1, allowed_sale_uoms: [1], receiving_warehouse: null,
    track_inventory: true, can_be_sold: true, can_be_purchased: true, has_bom: false, has_variants: false,
    parent_template: 38, attribute_values: [5], boms: [], image: null, barcodes: [],
    pricing: { base: { id: null, mode: "INHERIT", gross: null, net: null }, adjustments: [], inherited_adjustments: [] },
} as unknown as ProductInitialData

async function saveWith(edit?: string, initialData = variant): Promise<FormData> {
    const { baseElement } = render(<QueryClientProvider client={new QueryClient()}><ProductDrawer open onOpenChange={() => {}} initialData={initialData} onSuccess={() => {}} /></QueryClientProvider>)
    await act(() => new Promise((r) => setTimeout(r, 50)))
    if (edit !== undefined) fireEvent.change(screen.getByPlaceholderText(/Talonarios/), { target: { value: edit } })
    fireEvent.submit(baseElement.querySelector("form")!)
    await waitFor(() => expect(saveProduct).toHaveBeenCalled())
    return saveProduct.mock.calls[0][0].payload
}

describe("ProductDrawer · nombre de una variante (ADR-0238)", () => {
    beforeEach(() => { saveProduct.mockReset().mockResolvedValue(variant) })

    it("no reenvía el nombre si no se editó", async () => {
        const payload = await saveWith()
        expect(payload.has("name")).toBe(false)
        expect(payload.has("variant_display_name")).toBe(false)
    })

    it("envía el nombre escrito a mano", async () => {
        expect((await saveWith("Tarjeta roja")).get("name")).toBe("Tarjeta roja")
    })

    it("vacío pide volver al nombre automático", async () => {
        expect((await saveWith("")).get("name")).toBe("")
    })

    it("no envía los datos que se definen en la plantilla", async () => {
        const payload = await saveWith()
        for (const key of ["category", "product_type", "uom", "sale_uom", "allowed_sale_uoms", "track_inventory", "mfg_enable_press"]) {
            expect(payload.has(key), key).toBe(false)
        }
        expect(payload.get("can_be_sold")).toBe("true")
    })

    it("una de entrega inmediata se puede guardar aunque aún no tenga LdM", async () => {
        const express = { ...variant, product_type: "MANUFACTURABLE", allows_immediate_delivery: true } as ProductInitialData
        expect((await saveWith("Tarjeta roja", express)).get("name")).toBe("Tarjeta roja")
    })
})
