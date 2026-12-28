import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { Step1_ProductSelection } from "../checkout/Step1_ProductSelection"

// La lista de compra no trae variantes: el costo y la unidad salen del producto elegido.

const getMock = vi.hoisted(() => vi.fn())
vi.mock("@/lib/api", () => ({ default: { get: getMock } }))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ rate: 19, multiplier: 1.19 }) }))
vi.mock("@/components/selectors/UoMSelector", () => ({
    UoMSelector: ({ product }: { product: { name: string } | null }) => <span>unidades de {product?.name ?? "nada"}</span>,
}))

const template = { id: 10, code: "P", name: "Papel", product_type: "STORABLE", has_variants: true, uom: 1 }
const variant = { id: 12, code: "P-A3", name: "Papel (A3)", product_type: "STORABLE", uom: 1, purchase_uom: 2, last_purchase_price: 95, cost_price: 90 }

describe("Step1_ProductSelection", () => {
    beforeEach(() => {
        getMock.mockReset()
        getMock.mockImplementation((url: string) => {
            if (url.includes("/uoms")) return Promise.resolve({ data: [{ id: 1, name: "Hoja" }, { id: 2, name: "Resma" }] })
            if (url.includes("/products/12/")) return Promise.resolve({ data: variant })
            if (url.includes("parent_template=10")) return Promise.resolve({ data: { results: [variant] } })
            return Promise.resolve({ data: { results: [template] } })
        })
    })

    it("al elegir una variante propone su costo y su unidad de compra", async () => {
        const setOrderLines = vi.fn<(lines: unknown) => void>()
        render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <Step1_ProductSelection orderLines={[]} setOrderLines={setOrderLines} selectedWarehouseId="1" selectedSupplierId={null} />
            </QueryClientProvider>,
        )
        fireEvent.click(await screen.findByRole("combobox"))
        fireEvent.click(await screen.findByText("Papel"))
        fireEvent.click(await screen.findByText("Papel (A3)"))

        await waitFor(() => expect(setOrderLines.mock.lastCall?.[0]).toMatchObject([{
            product: "12", product_name: "Papel (A3)", unit_cost: 95, uom: "2", uom_name: "Resma",
        }]))
        expect(await screen.findByText("unidades de Papel (A3)")).toBeInTheDocument()
    })

    it("el conversor copia el neto y el IVA como números sin formato", async () => {
        const writeText = vi.fn().mockResolvedValue(undefined)
        vi.stubGlobal("navigator", Object.assign(Object.create(window.navigator), { clipboard: { writeText } }))
        render(
            <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
                <Step1_ProductSelection orderLines={[]} setOrderLines={vi.fn()} selectedWarehouseId="1" selectedSupplierId={null} />
            </QueryClientProvider>,
        )
        fireEvent.click(await screen.findByRole("button", { name: /bruto → neto/i }))
        fireEvent.change(await screen.findByPlaceholderText("Ej: 11.900"), { target: { value: "11900" } })
        fireEvent.click(screen.getByRole("button", { name: "Copiar Neto" }))
        fireEvent.click(screen.getByRole("button", { name: "Copiar IVA" }))
        expect(writeText.mock.calls).toEqual([["10000"], ["1900"]])
        vi.unstubAllGlobals()
    })
})
