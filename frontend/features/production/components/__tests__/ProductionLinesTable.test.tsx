import { render, fireEvent, waitFor } from "@testing-library/react"
import { screen } from "@testing-library/dom"
import { vi, describe, it, expect } from "vitest"
import React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { ProductionLinesTable, type ProductionLineRow } from "../shared/ProductionLinesTable"

// The net price typed is the net price saved; quantities admit two decimals.

vi.mock("@/lib/api", () => ({
    default: {
        get: vi.fn((url: string) => Promise.resolve({
            data: url.includes("uoms") ? [] : url.includes("products/8") ? { id: 8, name: "Barniz", uom: 1 } : url.includes("contacts/2") ? { id: 2, name: "Taller Sur" } : { results: [] },
        })),
        post: vi.fn(),
        patch: vi.fn(),
    },
}))
vi.mock("@/contexts/AuthContext", () => ({
    useAuth: () => ({ user: { id: 1, is_superuser: true, groups: [] }, token: "t" }),
}))
vi.mock("@/hooks/useVatRate", () => ({ useVatRate: () => ({ multiplier: 1.19, rate: 19, isLoading: false }) }))

const row: ProductionLineRow = {
    key: "4", canEdit: true, canDelete: true, productId: "8", productName: "Barniz", qty: "1.0000",
    uomId: "1", uomName: "Un", supplierId: "2", supplierName: "Taller Sur", netPrice: "1218", documentType: "FACTURA",
}

function renderTable(onSave = vi.fn()) {
    render(
        <QueryClientProvider client={new QueryClient()}>
            <ProductionLinesTable kind="outsourced" rows={[row]} editable onSave={onSave} onDelete={vi.fn()} />
        </QueryClientProvider>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Editar Barniz" }))
    return onSave
}

const quantity = () => screen.getByDisplayValue("1")

/** Focus leaving the row: the table waits a moment for a selector to hand focus back. */
const leaveRow = () => fireEvent.blur(quantity())

describe("ProductionLinesTable", () => {
    it("has no confirm or cancel buttons on the line being edited", () => {
        renderTable()

        expect(screen.queryByRole("button", { name: "Guardar línea" })).toBeNull()
        expect(screen.queryByRole("button", { name: "Cancelar" })).toBeNull()
    })

    it("saves the net price as typed when the row is left", async () => {
        const onSave = renderTable()
        expect(quantity()).toBeInTheDocument()

        leaveRow()

        await waitFor(() => expect(onSave).toHaveBeenCalled())
        expect(onSave.mock.calls[0]).toMatchObject([{ netPrice: "1218", qty: "1" }, "4"])
    })

    it("saves on Enter in a number field", async () => {
        const onSave = renderTable()

        fireEvent.keyDown(quantity(), { key: "Enter" })

        await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1))
    })

    it("discards the row on Escape", async () => {
        const onSave = renderTable()
        const field = quantity()
        fireEvent.change(field, { target: { value: "5" } })

        fireEvent.keyDown(field, { key: "Escape" })

        await waitFor(() => expect(screen.queryByDisplayValue("5")).toBeNull())
        expect(onSave).not.toHaveBeenCalled()
    })

    it("closing the variant dialog with Escape keeps the row open", async () => {
        const get = vi.mocked((await import("@/lib/api")).default.get)
        const previous = get.getMockImplementation()
        get.mockImplementation((url: string) => Promise.resolve({
            data: url.includes("uoms") ? [] : {
                results: url.includes("parent_template=20")
                    ? [{ id: 21, name: "Papel (A4)", product_type: "STORABLE" }]
                    : [{ id: 20, name: "Papel", product_type: "STORABLE", has_variants: true }],
            },
        }) as never)
        render(
            <QueryClientProvider client={new QueryClient()}>
                <ProductionLinesTable kind="material" rows={[]} editable onSave={vi.fn()} onDelete={vi.fn()} />
            </QueryClientProvider>,
        )
        fireEvent.click(screen.getByRole("button", { name: /agregar/i }))
        fireEvent.click(screen.getAllByRole("combobox")[0])
        fireEvent.click(await screen.findByText("Papel"))

        // The first Escape hides the tooltip of the focused close button; the second closes the dialog.
        await screen.findByText("Papel (A4)")
        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
        const dialog = screen.queryByRole("dialog")
        if (dialog) fireEvent.keyDown(dialog, { key: "Escape" })

        await waitFor(() => expect(screen.queryByText("Papel (A4)")).toBeNull())
        expect(screen.getByLabelText("Cantidad")).toBeInTheDocument()
        if (previous) get.mockImplementation(previous)
    })

    it("discards an incomplete row, such as a third decimal, instead of saving it", async () => {
        const onSave = renderTable()
        const field = quantity()
        fireEvent.change(field, { target: { value: "1.255" } })

        fireEvent.blur(field)

        await waitFor(() => expect(screen.queryByDisplayValue("1.255")).toBeNull())
        expect(onSave).not.toHaveBeenCalled()
    })

    it("shows the errors when Enter is pressed on an invalid row", async () => {
        const onSave = renderTable()
        const field = quantity()
        fireEvent.change(field, { target: { value: "1.255" } })

        fireEvent.keyDown(field, { key: "Enter" })

        expect(await screen.findByText(/máximo 2 decimales/i)).toBeInTheDocument()
        expect(onSave).not.toHaveBeenCalled()
    })
})
