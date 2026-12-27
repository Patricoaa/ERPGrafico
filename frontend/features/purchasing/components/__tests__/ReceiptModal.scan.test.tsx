import { createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { purchasingApi } from "../../api/purchasingApi"
import { ReceiptModal } from "../ReceiptModal"

const m = vi.hoisted(() => ({
    getProductByCode: vi.fn(async (code: string): Promise<{ id: number } | null> =>
        code === "7801111111111" ? { id: 11 } : code === "7802222222222" ? { id: 22 } : null),
    order: null as unknown,
    warehouses: [{ id: 1, name: "Central", code: "C" }],
}))

vi.mock("@/features/inventory", () => ({ inventoryApi: { getProductByCode: m.getProductByCode } }))
vi.mock("../../hooks/useReceiptData", () => ({
    useReceiptData: () => ({ order: m.order, warehouses: m.warehouses, isLoading: false }),
}))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-12-14" }) }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/shared")>(),
    PeriodValidationDateInput: () => null,
}))

const line = (id: number, product: number, name: string, pending: number) => ({
    id, product, product_name: name, description: name, quantity: pending, quantity_received: 0,
    quantity_pending: pending, uom_name: "Unidad", unit_cost: 100, subtotal: 0, track_inventory: true,
})
m.order = { id: 1, number: "OC-1", supplier_name: "Ana", lines: [line(1, 11, "Papel", 3), line(2, 22, "Tinta", 2)] }

/** Los tiempos se fijan: en jsdom son los del render, no los de la pulsación. */
let clock = 0
function scan(code: string) {
    clock += 1000
    for (const key of [...code, "Enter"]) {
        const event = createEvent.keyDown(document.body, { key })
        Object.defineProperty(event, "timeStamp", { value: (clock += 5) })
        fireEvent(document.body, event)
    }
}

describe("ReceiptModal con lector (ADR-0221)", () => {
    beforeEach(() => { vi.clearAllMocks() })

    it("cuenta lo leído aunque recibir no tenga tope, sin pasar de lo pendiente", async () => {
        render(<ReceiptModal open onOpenChange={() => {}} orderId={1} />)
        const papel = () => screen.getByLabelText("Cantidad a recibir — Papel")
        const tinta = () => screen.getByLabelText("Cantidad a recibir — Tinta")
        expect(papel()).toHaveValue(3)

        scan("7802222222222")
        await waitFor(() => expect(tinta()).toHaveValue(1))
        expect(papel()).toHaveValue(0)

        scan("7802222222222")
        scan("7802222222222")
        scan("7801111111111")
        await waitFor(() => expect(papel()).toHaveValue(1))
        expect(tinta()).toHaveValue(2)
    })

    it.each([
        ["renueva la clave de idempotencia tras un rechazo del servidor", { response: { status: 400 } }, false],
        ["conserva la clave de idempotencia si no hubo respuesta", new Error("Network Error"), true],
    ])("%s", async (_name, failure, keepsKey) => {
        const receive = vi.spyOn(purchasingApi, "partialReceive").mockRejectedValue(failure)
        render(<ReceiptModal open onOpenChange={() => {}} orderId={1} />)
        const submit = () => screen.getByRole("button", { name: "Confirmar Recepción" })
        fireEvent.click(submit())
        await waitFor(() => expect(receive).toHaveBeenCalledTimes(1))
        await waitFor(() => expect(submit()).toBeEnabled())
        fireEvent.click(submit())
        await waitFor(() => expect(receive).toHaveBeenCalledTimes(2))

        const [first, second] = receive.mock.calls.map((call) => call[2])
        expect(first).toBeTruthy()
        expect(first === second).toBe(keepsKey)
        receive.mockRestore()
    })
})
