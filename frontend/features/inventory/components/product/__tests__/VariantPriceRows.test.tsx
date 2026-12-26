import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import { Form } from "@/components/ui/form"
import type { ProductFormValues } from "../schema"

const { variants } = vi.hoisted(() => ({
    variants: [
        { id: 11, name: "Tarjeta (Couché)", internal_code: "TAR-1", own_base: null, can_be_sold: true, attribute_values_data: [{ id: 1, value: "Couché" }] },
        { id: 12, name: "Tarjeta (Bond)", internal_code: "TAR-2", own_base: { id: 5, mode: "FIXED", gross: 2380 }, can_be_sold: true, attribute_values_data: [{ id: 2, value: "Bond" }] },
    ],
}))
vi.mock("@/hooks/useVariants", () => ({ useVariants: () => ({ variants, isLoading: false }) }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver

import { ProductPriceEditor } from "../ProductPriceEditor"

const rule = { id: 3, name: "Mayorista", uom: 1, operator: "GE", min_quantity: "10", max_quantity: null, rule_type: "FIXED", fixed_price_gross: "900", discount_percentage: null, start_date: null, end_date: null, priority: 0, active: true }

/** Monta el editor y devuelve el formulario que lo contiene. */
function show(base: ProductFormValues["pricing"]["base"] = { mode: "FIXED", gross: 1000 }) {
    const { result } = renderHook(() => {
        const form = useForm<ProductFormValues>({ defaultValues: { variant_edits: {}, pricing: { base, adjustments: [rule] } } as unknown as ProductFormValues })
        return { form, isDirty: form.formState.isDirty }
    })
    render(
        <Form {...result.current.form}>
            <ProductPriceEditor control={result.current.form.control} uoms={[{ id: 1, name: "Unidad", category: 1, ratio: 1 }]} productUomId={1} inherited={[]} templateId={1} />
        </Form>,
    )
    return result
}

const row = (name: string) => screen.getByText(name).closest("tr") as HTMLElement
const amount = (name: string) => within(row(name)).getByRole("spinbutton")
const mode = (name: string, label: string) => within(within(row(name)).getByRole("radiogroup", { name: `Precio de ${name}` })).getByRole("radio", { name: label })

describe("variantes en «Precio de venta» (#851)", () => {
    it("las variantes van en la misma tabla que el precio base y sus reglas", () => {
        show()
        const rows = screen.getAllByRole("row").map((r) => r.textContent ?? "")
        const at = (text: string) => rows.findIndex((r) => r.includes(text))
        expect(at("Precio base")).toBeLessThan(at("Tarjeta (Couché)"))
        expect(at("Tarjeta (Bond)")).toBeLessThan(at("Mayorista"))
    })

    it("muestra el precio propio guardado y no marca nada como editado", () => {
        const result = show()
        expect(mode("Tarjeta (Bond)", "Propio")).toBeChecked()
        expect(amount("Tarjeta (Bond)")).toHaveValue(2380)
        expect(within(row("Tarjeta (Couché)")).queryByRole("spinbutton")).toBeNull()
        expect(row("Tarjeta (Couché)")).toHaveTextContent("1.000")
        expect(result.current.form.getValues("variant_edits")).toEqual({})
        expect(result.current.isDirty).toBe(false)
    })

    it("solo anota la fila editada, y volver al valor guardado la quita", () => {
        const result = show()
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "3000" } })
        expect(result.current.form.getValues("variant_edits")).toEqual({ v12: { base: { mode: "FIXED", id: 5, gross: 3000 } } })
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "2380" } })
        expect(result.current.form.getValues("variant_edits")).toEqual({})
    })

    it("cambia a recargo en la misma fila y recalcula con el precio de la plantilla", async () => {
        const result = show()
        await userEvent.click(mode("Tarjeta (Couché)", "Recargo"))
        fireEvent.change(amount("Tarjeta (Couché)"), { target: { value: "300" } })
        expect(result.current.form.getValues("variant_edits")).toEqual({ v11: { base: { mode: "SURCHARGE", id: null, gross: 300 } } })
        expect(row("Tarjeta (Couché)")).toHaveTextContent("1.300")
        act(() => result.current.form.setValue("pricing.base", { mode: "FIXED", gross: 2000 }))
        await vi.waitFor(() => expect(row("Tarjeta (Couché)")).toHaveTextContent("2.300"))
    })

    it("aplica un precio a las variantes elegidas", async () => {
        const result = show()
        await userEvent.click(screen.getByRole("checkbox", { name: "Elegir Tarjeta (Couché)" }))
        await userEvent.click(screen.getByRole("checkbox", { name: "Elegir Tarjeta (Bond)" }))
        expect(screen.getByText("2 variantes")).toBeInTheDocument()
        const bar = screen.getByRole("group", { name: "Precio de las variantes elegidas" })
        await userEvent.click(within(bar).getByRole("radio", { name: "Propio" }))
        fireEvent.change(within(bar).getByLabelText("Monto para las elegidas"), { target: { value: "1500" } })
        await userEvent.click(within(bar).getByRole("button", { name: "Aplicar" }))
        expect(result.current.form.getValues("variant_edits")).toEqual({
            v11: { base: { mode: "FIXED", id: null, gross: 1500 } },
            v12: { base: { mode: "FIXED", id: 5, gross: 1500 } },
        })
        expect(screen.queryByRole("group", { name: "Precio de las variantes elegidas" })).toBeNull()
    })

    it("cada regla de la plantilla dice a qué variantes no vale", () => {
        show()
        expect(row("Mayorista")).toHaveTextContent("No vale para Tarjeta (Bond): precio propio")
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "2380" } })
        void userEvent.click(mode("Tarjeta (Bond)", "Hereda"))
    })

    it("con la plantilla en precio abierto no se puede sumar un recargo", () => {
        show({ mode: "OPEN" })
        expect(mode("Tarjeta (Couché)", "Recargo")).toBeDisabled()
        expect(row("Tarjeta (Couché)")).toHaveTextContent("Se pide en la venta")
    })

    it("muestra el error en su fila", async () => {
        const result = show()
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "0" } })
        act(() => result.current.form.setError("variant_edits.v12.base.gross" as "variant_edits", { message: "El precio debe ser mayor a 0" }))
        expect(await within(row("Tarjeta (Bond)")).findByRole("alert")).toHaveTextContent("mayor a 0")
    })

    it("separa con títulos los precios de las variantes de las reglas, y una variante no parece una regla", () => {
        show()
        const rows = screen.getAllByRole("row").map((r) => r.textContent ?? "")
        const at = (text: string) => rows.findIndex((r) => r.includes(text))
        expect(at("Precio de cada variante")).toBeLessThan(at("Tarjeta (Couché)"))
        expect(at("Tarjeta (Bond)")).toBeLessThan(at("Reglas de precio"))
        expect(at("Reglas de precio")).toBeLessThan(at("Mayorista"))
        expect(row("Tarjeta (Couché)")).not.toHaveTextContent("Siempre")
        expect(row("Tarjeta (Couché)")).not.toHaveTextContent("Activa")
        expect(row("Mayorista")).toHaveTextContent("Activa")
    })

    it("una regla puede valer solo para algunas variantes, también con precio propio", async () => {
        const result = show()
        await userEvent.click(within(row("Mayorista")).getByRole("button", { name: "Editar Mayorista" }))
        await userEvent.click(screen.getByRole("radio", { name: "Solo estas" }))
        expect(result.current.form.getValues("pricing.adjustments.0.variants")).toEqual([])
        expect(row("Mayorista")).toHaveTextContent("Sin variantes elegidas")

        act(() => result.current.form.setValue("pricing.adjustments.0.variants", [12]))
        await vi.waitFor(() => expect(row("Mayorista")).toHaveTextContent("Solo para Tarjeta (Bond)"))

        await userEvent.click(screen.getByRole("radio", { name: "Todas las que heredan" }))
        expect(result.current.form.getValues("pricing.adjustments.0.variants")).toBeNull()
    })
})
