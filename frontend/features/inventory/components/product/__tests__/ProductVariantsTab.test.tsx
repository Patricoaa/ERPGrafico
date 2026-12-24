import { fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductFormValues } from "../schema"

const { updateProduct, saveVariants, get } = vi.hoisted(() => ({ updateProduct: vi.fn(), saveVariants: vi.fn(), get: vi.fn<(url: string) => Promise<{ data: unknown }>>() }))
vi.mock("@/lib/api", () => ({ default: { get } }))
vi.mock("../../../hooks/useProducts", () => ({ useProducts: () => ({ updateProduct, saveVariants }) }))
vi.mock("../../../hooks/useAttributes", () => ({ useAttributes: () => ({ attributes: [{ id: 1, name: "Papel", values: [{ id: 10, value: "Couché" }] }], isLoading: false, createAttributeValue: vi.fn() }) }))

import { ProductVariantsTab } from "../ProductVariantsTab"

const row = (id: number, sku: string, is_active: boolean) => ({ id, name: `Tarjeta ${sku}`, internal_code: sku, is_active, attribute_values_data: [], product_type: "STORABLE" })

/** Monta la pestaña y devuelve el formulario del producto. */
function show(id?: number, onTabChange?: (tab: string) => void) {
    const { result } = renderHook(() => useForm<ProductFormValues>({ defaultValues: { name: "Tarjeta", variant_edits: {}, new_variants: id ? [] : [{ values: [10], name: "" }] } }))
    render(<QueryClientProvider client={new QueryClient()}><ProductVariantsTab form={result.current} initialData={{ id, name: "Tarjeta" }} onTabChange={onTabChange} /></QueryClientProvider>)
    return result.current
}

describe("ProductVariantsTab · archivadas (#851)", () => {
    beforeEach(() => {
        updateProduct.mockReset().mockResolvedValue({})
        get.mockReset().mockResolvedValue({ data: { results: [row(10, "ACTIVA-1", true), row(11, "ARCH-1", false)] } })
    })

    it("pide todas, las lista aparte y permite restaurarlas", async () => {
        show(1)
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

describe("ProductVariantsTab · nombres y faltantes (#851)", () => {
    beforeEach(() => { get.mockReset().mockResolvedValue({ data: { results: [{ ...row(10, "ACTIVA-1", true), can_be_sold: true, list_price_gross: 0, barcodes: [{ code: "1", description: "" }] }] } }) })

    it("avisa qué falta y anota el nombre editado para guardarlo con el producto", async () => {
        const form = show(1)
        expect(await screen.findByRole("button", { name: "1 sin precio" }, { timeout: 5000 })).toBeInTheDocument()
        expect(screen.queryByLabelText("Nombre — ACTIVA-1")).not.toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: "Cambiar nombre" }))
        const input = screen.getByLabelText("Nombre — ACTIVA-1")
        expect(input).toHaveValue("Tarjeta ACTIVA-1")
        expect(input).toHaveFocus()
        fireEvent.change(input, { target: { value: "Premium" } })
        expect(form.getValues("variant_edits")).toEqual({ v10: { name: "Premium" } })
        await userEvent.keyboard("{Enter}")
        expect(await screen.findByText("Premium")).toBeInTheDocument()

        // Cancelar vuelve a lo anotado antes, no al nombre guardado.
        await userEvent.click(screen.getByRole("button", { name: "Cambiar nombre" }))
        fireEvent.change(screen.getByLabelText("Nombre — ACTIVA-1"), { target: { value: "Otro" } })
        await userEvent.keyboard("{Escape}")
        expect(form.getValues("variant_edits")).toEqual({ v10: { name: "Premium" } })

        await userEvent.click(screen.getByRole("button", { name: "Cambiar nombre" }))
        fireEvent.change(screen.getByLabelText("Nombre — ACTIVA-1"), { target: { value: "Tarjeta ACTIVA-1" } })
        expect(form.getValues("variant_edits")).toEqual({})
    }, 15000)

    it("lo que falta lleva a la pestaña donde se completa", async () => {
        get.mockResolvedValue({ data: { results: [{ ...row(10, "A", true), can_be_sold: true, list_price_gross: 0, allows_immediate_delivery: true }] } })
        const onTabChange = vi.fn()
        show(1, onTabChange)
        await userEvent.click(await screen.findByRole("button", { name: "1 sin LdM" }, { timeout: 5000 }))
        await userEvent.click(screen.getByRole("button", { name: "1 sin precio" }))
        await userEvent.click(screen.getByRole("button", { name: "1 sin código" }))
        expect(onTabChange.mock.calls.flat()).toEqual(["manufacturing", "pricing", "logistics"])
    }, 15000)

    it("en un producto nuevo las variantes se eligen antes de guardar", async () => {
        const form = show()
        const input = await screen.findByLabelText("Nombre — Couché")
        expect(input).toHaveValue("Tarjeta (Couché)")
        fireEvent.change(input, { target: { value: "Premium" } })
        expect(form.getValues("new_variants")).toEqual([{ values: [10], name: "Premium" }])
        await userEvent.click(screen.getByRole("button", { name: "Quitar Couché" }))
        expect(form.getValues("new_variants")).toEqual([])
    }, 15000)
})
