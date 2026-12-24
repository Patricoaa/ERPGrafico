import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { get, copyBom, drawer } = vi.hoisted(() => ({
    get: vi.fn<(url: string, config?: { params?: Record<string, unknown> }) => Promise<{ data: unknown }>>(),
    copyBom: vi.fn(),
    drawer: vi.fn(),
}))
vi.mock("@/lib/api", () => ({ default: { get } }))
vi.mock("../../../hooks/useCopyBom", () => ({ useCopyBom: () => ({ copyBom, isCopying: false }) }))
vi.mock("@/features/production", () => ({
    BOMDrawer: (props: { product: { id: number }; bomToEdit?: { id: number }; onSuccess: () => void }) => {
        drawer({ product: props.product.id, bom: props.bomToEdit?.id })
        return <button type="button" onClick={props.onSuccess}>Guardar LdM</button>
    },
}))

import { VariantBomsSection } from "../VariantBomsSection"

const variant = (id: number, name: string) => ({ id, name, allows_immediate_delivery: true })
const bom = (id: number, product: number, name: string) => ({ id, product, name, active: true, yield_quantity: 1, lines: [], lines_count: 2, total_cost: 350 })

const show = (disabled = false) => render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <VariantBomsSection template={{ id: 1, name: "Tarjeta" }} disabled={disabled} />
    </QueryClientProvider>,
)
const rowOf = (name: string) => within(screen.getByText(name).closest("tr") as HTMLElement)
const bomCalls = () => get.mock.calls.filter(([url]) => url.includes("boms"))

describe("VariantBomsSection (#851)", () => {
    beforeEach(() => {
        copyBom.mockReset()
        drawer.mockReset()
        get.mockReset()
        get.mockImplementation((url) => Promise.resolve({ data: { results: url.includes("boms")
            ? [bom(90, 1, "LdM base"), bom(91, 11, "LdM couché")]
            : [variant(11, "Tarjeta (Couché)"), variant(12, "Tarjeta (Bond)")] } }))
    })

    it("muestra la LdM vigente de cada variante con una sola consulta", async () => {
        show()
        expect(await screen.findByText("LdM couché", {}, { timeout: 5000 })).toBeInTheDocument()
        expect(rowOf("Tarjeta (Couché)").getByText("Vigente")).toBeInTheDocument()
        expect(rowOf("Tarjeta (Bond)").getByText("Falta")).toBeInTheDocument()
        expect(screen.getByText("1 sin LdM")).toBeInTheDocument()
        expect(bomCalls()).toHaveLength(1)
        expect(bomCalls()[0][1]?.params).toEqual({ parent_id: 1, active: true, page_size: 200 })
    }, 15000)

    it("copia la LdM de la plantilla a las que faltan", async () => {
        show()
        await userEvent.click(await screen.findByRole("button", { name: "Elegir las que faltan" }, { timeout: 5000 }))
        await userEvent.click(screen.getByRole("button", { name: "Copiar a 1 variante" }))
        expect(copyBom.mock.calls[0][0]).toEqual({ variant_ids: [12], source_variant: null, replace: false })
    }, 15000)

    it("crea o edita la LdM de la variante y vuelve a leer al guardar", async () => {
        show()
        await userEvent.click(await screen.findByRole("button", { name: "Editar LdM de Tarjeta (Couché)" }, { timeout: 5000 }))
        await waitFor(() => expect(drawer).toHaveBeenLastCalledWith({ product: 11, bom: 91 }))

        await userEvent.click(screen.getByRole("button", { name: "Crear LdM de Tarjeta (Bond)" }))
        await waitFor(() => expect(drawer).toHaveBeenLastCalledWith({ product: 12, bom: undefined }))

        await userEvent.click(screen.getByRole("button", { name: "Guardar LdM" }))
        await waitFor(() => expect(bomCalls()).toHaveLength(2))
    }, 15000)

    it("bloqueada solo se lee", async () => {
        show(true)
        await screen.findByText("LdM couché", {}, { timeout: 5000 })
        expect(screen.queryByRole("checkbox")).toBeNull()
        expect(screen.queryByRole("button", { name: /LdM de/ })).toBeNull()
        expect(screen.queryByRole("button", { name: "Elegir las que faltan" })).toBeNull()
    }, 15000)
})
