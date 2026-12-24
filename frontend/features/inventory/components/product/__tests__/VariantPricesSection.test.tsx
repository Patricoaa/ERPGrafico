import { act, fireEvent, render, renderHook, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { describe, expect, it, vi } from "vitest"
import type { ProductFormValues } from "../schema"

const { variants } = vi.hoisted(() => ({
    variants: [
        { id: 11, name: "Tarjeta (Couché)", own_base: null, attribute_values_data: [{ id: 1, value: "Couché" }] },
        { id: 12, name: "Tarjeta (Bond)", own_base: { id: 5, mode: "FIXED", gross: 2380 }, attribute_values_data: [{ id: 2, value: "Bond" }] },
    ],
}))
vi.mock("@/hooks/useVariants", () => ({ useVariants: () => ({ variants, isLoading: false }) }))

import { VariantPricesSection } from "../VariantPricesSection"

/** Monta la sección y devuelve el formulario que la contiene. */
function show() {
    const { result } = renderHook(() => {
        const form = useForm<ProductFormValues>({ defaultValues: { variant_edits: {}, pricing: { base: { mode: "FIXED", gross: 1000 }, adjustments: [] } } })
        return { form, isDirty: form.formState.isDirty }
    })
    render(<VariantPricesSection control={result.current.form.control} templateId={1} />)
    return result
}

const row = (name: string) => screen.getByText(name).closest("tr") as HTMLElement
const amount = (name: string) => within(row(name)).getByRole("spinbutton")
const apply = async (label: string, option: string) => {
    await userEvent.click(within(screen.getByText(label, { selector: "legend *, legend" }).closest("fieldset") as HTMLElement).getByRole("combobox"))
    await userEvent.click(await screen.findByRole("option", { name: option }))
}

// Radix Select usa APIs de puntero que jsdom no implementa.
Object.assign(Element.prototype, { hasPointerCapture: () => false, setPointerCapture: () => {}, releasePointerCapture: () => {}, scrollIntoView: () => {} })

describe("VariantPricesSection (#851)", () => {
    it("muestra el precio propio guardado y no marca nada como editado", () => {
        const result = show()
        expect(amount("Tarjeta (Bond)")).toHaveValue(2380)
        expect(within(row("Tarjeta (Couché)")).queryByRole("spinbutton")).toBeNull()
        expect(result.current.form.getValues("variant_edits")).toEqual({})
        expect(result.current.isDirty).toBe(false)
    })

    it("solo anota la fila editada, y volver al valor guardado la quita", () => {
        const result = show()
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "3000" } })
        expect(result.current.form.getValues("variant_edits")).toEqual({ v12: { base: { mode: "FIXED", id: 5, gross: 3000 } } })
        expect(result.current.isDirty).toBe(true)
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "2380" } })
        expect(result.current.form.getValues("variant_edits")).toEqual({})
        expect(result.current.isDirty).toBe(false)
    })

    it("aplica un recargo a un atributo y recalcula con el precio de la plantilla", async () => {
        const result = show()
        await apply("Aplicar a", "Couché")
        await apply("Precio", "Recargo")
        fireEvent.change(await screen.findByLabelText("Monto c/IVA"), { target: { value: "300" } })
        await userEvent.click(screen.getByRole("button", { name: "Aplicar a 1 variante" }))
        expect(result.current.form.getValues("variant_edits")).toEqual({ v11: { base: { mode: "SURCHARGE", id: null, gross: 300 } } })
        expect(row("Tarjeta (Couché)")).toHaveTextContent("1.300")

        act(() => result.current.form.setValue("pricing.base", { mode: "FIXED", gross: 2000 }))
        await vi.waitFor(() => expect(row("Tarjeta (Couché)")).toHaveTextContent("2.300"))
    }, 15000)

    it("muestra el error en su fila", async () => {
        const result = show()
        fireEvent.change(amount("Tarjeta (Bond)"), { target: { value: "0" } })
        act(() => result.current.form.setError("variant_edits.v12.base.gross" as "variant_edits", { message: "El precio debe ser mayor a 0" }))
        expect(await within(row("Tarjeta (Bond)")).findByRole("alert")).toHaveTextContent("mayor a 0")
    })
})
