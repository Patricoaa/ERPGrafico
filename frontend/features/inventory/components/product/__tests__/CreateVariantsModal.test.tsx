import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { PersistentPanelContext } from "@/components/ui/persistent-panel-context"
import type { Product } from "@/types/entities"
import type { SaveVariantRow } from "../../../utils/variantDraft"

const { attributes } = vi.hoisted(() => ({ attributes: [
    { id: 1, name: "Papel", values: [{ id: 10, value: "Couché" }, { id: 11, value: "Bond" }] },
    { id: 2, name: "Tamaño", values: [{ id: 20, value: "A4" }] },
] }))
vi.mock("../../../hooks/useAttributes", () => ({ useAttributes: () => ({ attributes, isLoading: false, createAttributeValue: vi.fn() }) }))

import { CreateVariantsModal } from "../CreateVariantsModal"

// Radix Select usa APIs de puntero que jsdom no implementa.
Object.assign(Element.prototype, { hasPointerCapture: () => false, setPointerCapture: () => {}, releasePointerCapture: () => {}, scrollIntoView: () => {} })

const variant = (id: number, value: number, is_active = true) => ({
    id, name: `Tarjeta ${id}`, is_active,
    attribute_values_data: [{ id: value, attribute: 1, attribute_name: "Papel", value: value === 10 ? "Couché" : "Bond" }],
}) as unknown as Product

const onSave = vi.fn<(rows: SaveVariantRow[], templateName: string) => Promise<void>>()
const onOpenChange = vi.fn()
const show = (props: Partial<React.ComponentProps<typeof CreateVariantsModal>> = {}) =>
    render(<CreateVariantsModal open onOpenChange={onOpenChange} templateName="Tarjeta" variants={[]} onSave={onSave} {...props} />)
const pendingBoth = [{ values: [10], name: "" }, { values: [11], name: "" }]

describe("CreateVariantsModal (#851)", () => {
    beforeEach(() => { onSave.mockReset().mockResolvedValue(); onOpenChange.mockReset() })

    it("propone los nombres, permite editarlos y quitar combinaciones", async () => {
        show({ pending: pendingBoth })
        expect(screen.getByLabelText("Nombre — Couché")).toHaveValue("Tarjeta (Couché)")
        fireEvent.change(screen.getByLabelText("Nombre — Couché"), { target: { value: "Tarjeta premium" } })
        await userEvent.click(screen.getByRole("button", { name: "Quitar Bond" }))
        expect(screen.queryByLabelText("Nombre — Bond")).not.toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Incluir 1 combinación omitida" })).toBeInTheDocument()

        await userEvent.click(screen.getByRole("button", { name: "Crear 1 variante" }))
        await waitFor(() => expect(onSave).toHaveBeenCalledWith([{ values: [10], name: "Tarjeta premium" }], "Tarjeta"))
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    }, 15000)

    it("ofrece restaurar una archivada en vez de crearla otra vez", async () => {
        show({ variants: [variant(1, 10), variant(2, 11, false)], pending: [{ values: [11], name: "" }] })
        expect(screen.getByText("Se restaura")).toBeInTheDocument()
        await userEvent.click(screen.getByRole("button", { name: "Restaurar 1 variante" }))
        await waitFor(() => expect(onSave).toHaveBeenCalledWith([{ values: [11] }], "Tarjeta"))
    }, 15000)

    it("un atributo nuevo exige el valor de las variantes actuales", async () => {
        show({ variants: [variant(1, 10)] })
        expect(screen.queryByRole("button", { name: "Quitar Papel" })).not.toBeInTheDocument()
        await userEvent.click(screen.getAllByRole("combobox").at(-1) as HTMLElement)
        await userEvent.click(await screen.findByRole("option", { name: "Tamaño" }))
        expect(await screen.findByText("La variante actual es")).toBeInTheDocument()
        // Sin valor para las actuales no hay nada que guardar.
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
    }, 15000)

    it("muestra el rechazo del servidor en su fila y sigue abierto", async () => {
        const details = { "variants.1.name": ["Nombre no permitido"] }
        onSave.mockRejectedValue({ isAxiosError: true, response: { status: 400, data: { error: { message: "x", code: "validation_error", details } } } })
        show({ pending: pendingBoth })
        await userEvent.click(screen.getByRole("button", { name: "Crear 2 variantes" }))
        const row = screen.getByLabelText("Nombre — Bond").closest("tr") as HTMLElement
        expect(await within(row).findByRole("alert")).toHaveTextContent("Nombre no permitido")
        expect(onOpenChange).not.toHaveBeenCalled()
    }, 15000)

    describe("al convertir un producto existente (ADR-0241)", () => {
        const product = { id: 7, name: "Tarjeta", attribute_values_data: [] } as unknown as Product
        const pick = async (combobox: HTMLElement, option: string) => {
            await userEvent.click(combobox)
            await userEvent.click(await screen.findByRole("option", { name: option }))
        }
        const convert = async () => {
            show({ converting: true, variants: [product] })
            await pick(screen.getAllByRole("combobox").at(-1) as HTMLElement, "Papel")
            const field = (await screen.findByText("El producto actual es")).closest("fieldset") as HTMLElement
            await pick(within(field).getByRole("combobox"), "Couché")
        }

        it("pide qué versión es el producto y explica qué cambia antes de confirmar", async () => {
            await convert()
            expect(screen.getByText(/pasa a ser la variante «Tarjeta \(Couché\)»/)).toBeInTheDocument()
            expect(screen.getByText("La conversión no se puede deshacer.")).toBeInTheDocument()
            await userEvent.click(screen.getByRole("button", { name: "Convertir producto" }))
            await waitFor(() => expect(onSave).toHaveBeenCalledWith([{ id: 7, values: [10] }], "Tarjeta"))
        }, 20000)

        it("acepta otros nombres y muestra el rechazo del servidor en su campo", async () => {
            const details = { "variants.0.name": ["Nombre repetido"], template_name: ["Plantilla no válida"] }
            onSave.mockRejectedValue({ isAxiosError: true, response: { status: 400, data: { error: { message: "x", code: "validation_error", details } } } })
            await convert()
            fireEvent.change(screen.getByLabelText("Nombre de la plantilla"), { target: { value: "Tarjetas" } })
            expect(screen.getByLabelText("Nombre del producto actual")).toHaveAttribute("placeholder", "Tarjetas (Couché)")
            fireEvent.change(screen.getByLabelText("Nombre del producto actual"), { target: { value: "Clásica" } })
            await userEvent.click(screen.getByRole("button", { name: "Convertir producto" }))
            await waitFor(() => expect(onSave).toHaveBeenCalledWith([{ id: 7, values: [10], name: "Clásica" }], "Tarjetas"))
            expect(await screen.findByText("Nombre repetido")).toBeInTheDocument()
            expect(screen.getByText("Plantilla no válida")).toBeInTheDocument()
            expect(onOpenChange).not.toHaveBeenCalled()
        }, 20000)
    })

    it("es una ventana también dentro de una pestaña del espacio de trabajo", () => {
        render(
            <PersistentPanelContext.Provider value={true}>
                <CreateVariantsModal open onOpenChange={onOpenChange} templateName="Tarjeta" variants={[]} onSave={onSave} />
            </PersistentPanelContext.Provider>,
        )
        expect(screen.getByRole("dialog", { name: "Crear variantes" })).toHaveAttribute("data-slot", "dialog-content")
    })
})
