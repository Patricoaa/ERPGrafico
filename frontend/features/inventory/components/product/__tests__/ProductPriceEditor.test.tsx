import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi, beforeEach } from "vitest"
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { useEffect } from "react"
import { useForm, type UseFormReturn } from "react-hook-form"
import { Form } from "@/components/ui/form"
import type { PricingAdjustmentRead } from "@/types/entities"
import type { PricingAdjustmentFormValues, ProductFormValues } from "../schema"
import { ProductPriceEditor } from "../ProductPriceEditor"

vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19 }) }))
const updateProduct = vi.hoisted(() => vi.fn())
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver

const uoms = [{ id: 1, name: "Unidad", category: 1, ratio: 1 }]

function adj(overrides: Partial<PricingAdjustmentFormValues> = {}): PricingAdjustmentFormValues {
    return {
        id: 11, name: "Mayorista", uom: 1, operator: "GE", min_quantity: "10", max_quantity: null,
        rule_type: "FIXED", fixed_price_gross: "1200", discount_percentage: null,
        start_date: null, end_date: null, priority: 0, active: true, ...overrides,
    }
}

const inherited: PricingAdjustmentRead[] = [{
    id: 20, name: "Papelería", uom: 1, operator: "GE", min_quantity: "100", max_quantity: null,
    rule_type: "DISCOUNT_PERCENTAGE", fixed_price_gross: null, discount_percentage: "5", scope: "category",
}]

const holder: { form: UseFormReturn<ProductFormValues> | null } = { form: null }

function Harness({ adjustments = [adj()] }: { adjustments?: PricingAdjustmentFormValues[] }) {
    const f = useForm<ProductFormValues>({ defaultValues: { pricing: { base: { mode: "FIXED", gross: 1450 }, adjustments } } })
    useEffect(() => { holder.form = f }, [f])
    return (
        <Form {...f}>
            <ProductPriceEditor control={f.control} uoms={uoms} productUomId={1} inherited={inherited} />
        </Form>
    )
}

const values = () => holder.form!.getValues("pricing")

describe("ProductPriceEditor", () => {
    beforeEach(() => { updateProduct.mockClear() })

    it("base y reglas de precio viven en una sola tabla: la base es su primera fila", () => {
        render(<Harness />)
        expect(screen.getAllByRole("table")).toHaveLength(1)
        const rows = within(screen.getByRole("table")).getAllByRole("row").filter((r) => r.closest("tbody"))
        const cells = within(rows[0]).getAllByRole("cell")
        expect(within(cells[0]).getByText("Precio base")).toBeTruthy()
        expect(within(cells[0]).queryByRole("radio")).toBeNull()
        // El modo vive en la columna Condición, como toggle group segmentado.
        const mode = within(cells[1]).getByRole("radiogroup", { name: "Modo del precio base" })
        expect(mode).toHaveAttribute("data-variant", "segmented")
        expect(within(mode).getByRole("radio", { name: "Fijo" })).toBeTruthy()
        expect(within(rows[1]).getByText("Mayorista")).toBeTruthy()
        expect(screen.getByText("1 regla")).toBeTruthy()
        expect(screen.queryByText(/ajuste/i)).toBeNull()
    })

    it("el bruto de la base se edita en su fila", () => {
        render(<Harness />)
        fireEvent.change(screen.getByRole("spinbutton", { name: "Precio base bruto" }), { target: { value: "2000" } })
        expect(values().base).toMatchObject({ mode: "FIXED", gross: 2000 })
    })

    it("el neto y el IVA de la base se ven solo al pasar sobre el precio", async () => {
        render(<Harness />)
        expect(screen.queryByText(/IVA/)).toBeNull()
        await userEvent.hover(screen.getByRole("spinbutton", { name: "Precio base bruto" }))
        expect(await screen.findByRole("tooltip")).toHaveTextContent(/Neto .* · IVA \d+%/)
    })

    it("Abierto oculta las reglas, deshabilita agregar y muestra el texto de venta", () => {
        render(<Harness adjustments={[]} />)
        fireEvent.click(screen.getByRole("radio", { name: "Abierto" }))
        expect(values().base).toMatchObject({ mode: "OPEN" })
        expect(screen.getByText("El precio se pide en la venta. Un precio abierto no admite reglas de precio.")).toBeTruthy()
        expect(screen.queryByRole("spinbutton", { name: "Precio base bruto" })).toBeNull()
        expect((screen.getByRole("button", { name: "Regla de precio" }) as HTMLButtonElement).disabled).toBe(true)
    })

    it("pasar a Abierto con reglas activas pide confirmación y al aceptar las desactiva", async () => {
        render(<Harness adjustments={[adj(), adj({ id: 12, name: "Promo", min_quantity: "20" })]} />)
        fireEvent.click(screen.getByRole("radio", { name: "Abierto" }))
        const dialog = await screen.findByRole("dialog")
        fireEvent.click(within(dialog).getByRole("button", { name: /Desactivar reglas/ }))
        await waitFor(() => expect(values().base).toMatchObject({ mode: "OPEN" }))
        expect(values().adjustments).toHaveLength(2)
        expect(values().adjustments.map((a) => a.active)).toEqual([false, false])
        expect(screen.queryByText("Mayorista")).toBeNull()
    })

    it("cancelar la confirmación deja Fijo", async () => {
        render(<Harness />)
        fireEvent.click(screen.getByRole("radio", { name: "Abierto" }))
        const dialog = await screen.findByRole("dialog")
        fireEvent.click(within(dialog).getByRole("button", { name: /Cancelar/ }))
        await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
        expect(values().base).toMatchObject({ mode: "FIXED", gross: 1450 })
        expect(values().adjustments[0].active).toBe(true)
    })

    it("Desactivar alterna active y no elimina la fila", () => {
        render(<Harness />)
        fireEvent.click(screen.getByRole("button", { name: /Desactivar Mayorista/ }))
        expect(values().adjustments).toHaveLength(1)
        expect(values().adjustments[0].active).toBe(false)
        fireEvent.click(screen.getByRole("button", { name: /Reactivar Mayorista/ }))
        expect(values().adjustments[0].active).toBe(true)
        expect(screen.queryByRole("button", { name: /Eliminar|Borrar/ })).toBeNull()
    })

    it("agregar una regla usa la unidad base", () => {
        render(<Harness adjustments={[]} />)
        fireEvent.click(screen.getByRole("button", { name: "Regla de precio" }))
        expect(values().adjustments).toHaveLength(1)
        expect(values().adjustments[0]).toMatchObject({ uom: 1, operator: "GE", min_quantity: "1", rule_type: "FIXED", priority: 0, active: true })
    })

    it("heredadas son de solo lectura y no enlazan a una vista de reglas", () => {
        render(<Harness />)
        expect(screen.getByText("Papelería")).toBeTruthy()
        expect(screen.queryByRole("button", { name: /Abrir regla/ })).toBeNull()
    })

    it("fila con error se expande", async () => {
        render(<Harness />)
        expect(screen.queryByRole("group", { name: /Precio \(Bruto\)/ })).toBeNull()
        act(() => { holder.form!.setError("pricing.adjustments.0.min_quantity", { type: "server", message: "Se solapa" }) })
        expect(await screen.findByRole("group", { name: /Precio \(Bruto\)/ })).toBeTruthy()
        expect(screen.getByText("Se solapa")).toBeTruthy()
    })

    it("el editor no dispara mutaciones", async () => {
        render(<Harness />)
        fireEvent.click(screen.getByRole("button", { name: /Desactivar Mayorista/ }))
        fireEvent.click(screen.getByRole("button", { name: "Regla de precio" }))
        fireEvent.click(screen.getByRole("radio", { name: "Abierto" }))
        const dialog = await screen.findByRole("dialog")
        fireEvent.click(within(dialog).getByRole("button", { name: /Desactivar reglas/ }))
        await waitFor(() => expect(values().base).toMatchObject({ mode: "OPEN" }))
        expect(updateProduct).not.toHaveBeenCalled()
    })

    it("error en pricing.base.mode se muestra", async () => {
        render(<Harness />)
        act(() => { holder.form!.setError("pricing.base.mode", { type: "server", message: "Modo inválido" }) })
        expect(await screen.findByText("Modo inválido")).toBeTruthy()
    })

    it("error raíz de pricing se muestra", async () => {
        render(<Harness />)
        act(() => { holder.form!.setError("pricing", { type: "server", message: "Precio inconsistente" }) })
        expect(await screen.findByText("Precio inconsistente")).toBeTruthy()
    })

    it("dos reglas nuevas quedan expandidas y contraer una no contrae la otra", () => {
        render(<Harness adjustments={[]} />)
        fireEvent.click(screen.getByRole("button", { name: "Regla de precio" }))
        fireEvent.click(screen.getByRole("button", { name: "Regla de precio" }))
        expect(screen.getAllByRole("group", { name: /Precio \(Bruto\)/ })).toHaveLength(2)
        fireEvent.click(screen.getByRole("button", { name: "Contraer Regla 1" }))
        expect(screen.getAllByRole("group", { name: /Precio \(Bruto\)/ })).toHaveLength(1)
        expect(screen.getByRole("button", { name: "Contraer Regla 2" })).toBeTruthy()
    })
})
