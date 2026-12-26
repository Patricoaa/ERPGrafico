import { fireEvent, render, renderHook, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useForm } from "react-hook-form"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { ProductFormValues } from "../schema"

const { variants, findByCode } = vi.hoisted(() => ({
    findByCode: vi.fn<(code: string) => Promise<{ id: number; name: string } | null>>(),
    variants: [
        { id: 11, name: "Couché", barcodes: [], current_stock: 10, qty_reserved: 2 },
        { id: 12, name: "Bond", barcodes: [{ code: "222", description: "Caja" }], current_stock: 5, qty_reserved: 0, receiving_warehouse: 3, preferred_supplier: { id: 8, name: "Papelera" } },
        { id: 13, name: "Kraft", barcodes: [], current_stock: 0 },
    ],
}))
const loading = vi.hoisted(() => ({ value: false }))
vi.mock("@/hooks/useVariants", () => ({ useVariants: () => (loading.value ? { variants: [], isLoading: true } : { variants, isLoading: false }) }))
vi.mock("../../../hooks/useProductByCode", () => ({ useProductByCode: () => findByCode }))
const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }))
vi.mock("@/components/selectors", () => ({
    WarehouseSelector: ({ label, value, onChange }: { label: string; value: number | null; onChange: (v: string | null) => void }) => (
        <button type="button" aria-label={label} data-value={String(value)} onClick={() => onChange("7")}>{label}</button>
    ),
    AdvancedContactSelector: ({ label, value, onChange }: { label: string; value: number | string; onChange: (v: string | null) => void }) => (
        <button type="button" aria-label={label} data-value={String(value)} onClick={() => onChange(null)}>{label}</button>
    ),
}))
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn() } }))

import { VariantStorageTable } from "../VariantStorageTable"

const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
function show() {
    const { result } = renderHook(() => useForm<ProductFormValues>({ defaultValues: { variant_edits: {} } }))
    render(<form onSubmit={onSubmit}><VariantStorageTable control={result.current.control} templateId={1} /><button type="submit">Guardar</button></form>)
    return result.current
}
const cell = (name: string) => screen.getByLabelText(`Código — ${name}`)

describe("VariantStorageTable (#851)", () => {
    beforeEach(() => { findByCode.mockReset().mockResolvedValue(null); toastError.mockReset(); onSubmit.mockClear() })

    it("escanea en cadena: cada Enter salta a la siguiente sin código y no envía el formulario", async () => {
        const form = show()
        await userEvent.click(screen.getByRole("button", { name: "Escanear las que faltan" }))
        expect(cell("Couché")).toHaveFocus()
        await userEvent.keyboard("111{Enter}")
        expect(cell("Kraft")).toHaveFocus()
        await userEvent.keyboard("333{Enter}")
        expect(cell("Kraft")).not.toHaveFocus()
        expect(onSubmit).not.toHaveBeenCalled()
        expect(form.getValues("variant_edits")).toEqual({
            v11: { barcodes: [{ code: "111", description: "" }] },
            v13: { barcodes: [{ code: "333", description: "" }] },
        })
        expect(screen.queryByRole("button", { name: "Escanear las que faltan" })).not.toBeInTheDocument()
    }, 15000)

    it("un código de otro producto se marca en su fila con el dueño", async () => {
        findByCode.mockResolvedValue({ id: 99, name: "Talonario" })
        show()
        await userEvent.type(cell("Couché"), "999{Enter}")
        const row = cell("Couché").closest("tr") as HTMLElement
        expect(await within(row).findByRole("alert")).toHaveTextContent("Ya es de Talonario")
        expect(toastError).toHaveBeenCalledWith("El código «999» ya es de Talonario")
    }, 15000)

    it("un código de otra variante de la ficha se marca, y deja de estarlo al moverlo", async () => {
        findByCode.mockResolvedValue({ id: 12, name: "Bond" })
        const form = show()
        await userEvent.type(cell("Kraft"), "222{Enter}")
        await waitFor(() => expect(cell("Kraft").closest("tr")).toHaveTextContent("Repetido: ya está en Bond"))
        await userEvent.click(screen.getByRole("button", { name: "Códigos, bodega y proveedor de Bond" }))
        await userEvent.click(screen.getByRole("button", { name: "Quitar el código 1 de Bond" }))
        expect(cell("Kraft").closest("tr")).not.toHaveTextContent("Repetido")
        expect(form.getValues("variant_edits")).toEqual({ v12: { barcodes: [] }, v13: { barcodes: [{ code: "222", description: "" }] } })
    }, 15000)

    it("muestra las existencias de cada variante y el total del producto", () => {
        show()
        const row = cell("Couché").closest("tr") as HTMLElement
        expect(row).toHaveTextContent("10")
        expect(row).toHaveTextContent("8")
        expect(screen.getByText(/Total del producto: 15 a mano, 13 disponibles/)).toBeInTheDocument()
        // La que ya tiene código lo muestra sin campo, con los demás como «+N».
        expect(screen.queryByLabelText("Código — Bond")).toBeNull()
        expect(screen.getByText("222")).toBeInTheDocument()
    })

    it("agrega un segundo código en la fila extendida, y volver a lo guardado quita el cambio", async () => {
        const form = show()
        await userEvent.click(screen.getByRole("button", { name: "Códigos, bodega y proveedor de Bond" }))
        await userEvent.click(screen.getByRole("button", { name: "Agregar código" }))
        fireEvent.change(screen.getByLabelText("Código 2 — Bond"), { target: { value: "223" } })
        expect(form.getValues("variant_edits.v12.barcodes")).toEqual([{ code: "222", description: "Caja" }, { code: "223", description: "" }])
        expect(screen.getByText("+1")).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: "Quitar el código 2 de Bond" }))
        expect(form.getValues("variant_edits")).toEqual({})
    }, 15000)

    it("cambia la bodega y el proveedor de una variante, y volver a lo guardado los quita", async () => {
        const form = show()
        await userEvent.click(screen.getByRole("button", { name: "Códigos, bodega y proveedor de Bond" }))
        expect(screen.getByRole("button", { name: "Bodega de recepción" })).toHaveAttribute("data-value", "3")
        expect(screen.getByRole("button", { name: "Proveedor preferencial" })).toHaveAttribute("data-value", "8")
        await userEvent.click(screen.getByRole("button", { name: "Bodega de recepción" }))
        await userEvent.click(screen.getByRole("button", { name: "Proveedor preferencial" }))
        expect(form.getValues("variant_edits")).toEqual({ v12: { receiving_warehouse: 7, preferred_supplier: null } })
    }, 15000)

    it("mientras cargan las variantes, la silueta es la propia tabla", () => {
        loading.value = true
        show()
        loading.value = false
        const shell = screen.getByLabelText("Cargando existencias y códigos de las variantes")
        expect(within(shell).getByText("Existencias y códigos")).toBeInTheDocument()
        expect(shell.querySelectorAll("tr[data-row-key]")).toHaveLength(3)
    })
})
