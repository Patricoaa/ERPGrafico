import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductFormValues } from "../schema"

const { updateProduct, get } = vi.hoisted(() => ({ updateProduct: vi.fn(), get: vi.fn<(url: string) => Promise<{ data: unknown }>>() }))
vi.mock("@/lib/api", () => ({ default: { get } }))
vi.mock("../../../hooks/useProducts", () => ({ useProducts: () => ({ updateProduct, generateVariants: vi.fn(), isGeneratingVariants: false }) }))
vi.mock("../../../hooks/useAttributes", () => ({ useAttributes: () => ({ attributes: [], createAttributeValue: vi.fn() }) }))
vi.mock("../VariantQuickEditForm", () => ({ VariantQuickEditForm: () => null }))
vi.mock("../BulkVariantEditForm", () => ({ BulkVariantEditForm: () => null }))

import { ProductVariantsTab } from "../ProductVariantsTab"

const row = (id: number, sku: string, is_active: boolean) => ({ id, name: `Tarjeta ${sku}`, internal_code: sku, is_active, attribute_values_data: [], product_type: "STORABLE" })

function Tab() {
    const form = useForm<ProductFormValues>()
    return <ProductVariantsTab form={form} initialData={{ id: 1 }} />
}

describe("ProductVariantsTab · archivadas (#851)", () => {
    beforeEach(() => {
        updateProduct.mockReset().mockResolvedValue({})
        get.mockReset().mockResolvedValue({ data: { results: [row(10, "ACTIVA-1", true), row(11, "ARCH-1", false)] } })
    })

    it("pide todas, las lista aparte y permite restaurarlas", async () => {
        render(<QueryClientProvider client={new QueryClient()}><Tab /></QueryClientProvider>)
        // El SKU se pinta partido en dos elementos: se compara el texto completo.
        await waitFor(() => expect(document.body).toHaveTextContent("ACTIVA-1"), { timeout: 5000 })
        expect(get.mock.calls[0][0]).toContain("is_active=all")
        expect(document.body).not.toHaveTextContent("ARCH-1")

        await userEvent.click(screen.getByRole("button", { name: "Ver archivadas (1)" }))
        await waitFor(() => expect(document.body).toHaveTextContent("ARCH-1"))
        expect(document.body).not.toHaveTextContent("ACTIVA-1")
        expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()

        await userEvent.click(screen.getByRole("button", { name: "Restaurar variante" }))
        await waitFor(() => expect(updateProduct).toHaveBeenCalledWith({ id: 11, payload: { is_active: true } }))
    }, 15000)
})
