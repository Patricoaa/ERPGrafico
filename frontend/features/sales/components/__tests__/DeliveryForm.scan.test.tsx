import type { ReactNode } from "react"
import { createEvent, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { DeliveryForm } from "../DeliveryModal"

const m = vi.hoisted(() => ({
    getProductByCode: vi.fn(async (code: string): Promise<{ id: number } | null> =>
        code === "7801111111111" ? { id: 11 } : code === "7802222222222" ? { id: 22 } : code === "7809999999999" ? { id: 99 } : null),
    dispatchOrder: vi.fn(async () => ({})),
    dispatchOrderPartial: vi.fn(async () => ({})),
}))

vi.mock("@/features/inventory", () => ({ inventoryApi: { getProductByCode: m.getProductByCode } }))
vi.mock("../../hooks/useSalesOrders", () => ({
    useSalesOrders: () => ({ dispatchOrder: m.dispatchOrder, dispatchOrderPartial: m.dispatchOrderPartial }),
}))
vi.mock("../../hooks/useDeliveryData", () => {
    const stock = new Map<number, number>()
    return { useDeliveryData: () => ({}), useDeliveryStock: () => ({ stock, isLoading: false }) }
})
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-12-14" }) }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/shared")>(),
    PeriodValidationDateInput: () => null,
}))

const line = (id: number, product: number, name: string, pending: number) => ({
    id, product, product_name: name, description: name, quantity: pending, quantity_delivered: 0,
    quantity_pending: pending, uom_name: "Unidad", price_unit: 0, subtotal: 0, track_inventory: false,
})
const order = {
    id: 1, number: "OV-1", customer_name: "Ana", delivery_status: "PENDING",
    lines: [line(1, 11, "Papel", 3), line(2, 22, "Tinta", 2)],
}

const wrapper = ({ children }: { children: ReactNode }) => <div>{children}</div>
const setup = () => render(<DeliveryForm orderId={1} order={order} warehouses={[]} />, { wrapper })

/** Los tiempos se fijan: en jsdom son los del render, no los de la pulsación. */
let clock = 0
function scan(code: string, target: Element = document.body, type?: (typed: string) => void) {
    clock += 1000
    const press = (key: string) => {
        const event = createEvent.keyDown(target, { key })
        Object.defineProperty(event, "timeStamp", { value: (clock += 5) })
        fireEvent(target, event)
    }
    let typed = ""
    for (const key of code) {
        press(key)
        typed += key
        type?.(typed)
    }
    press("Enter")
}

describe("DeliveryForm con lector (ADR-0221)", () => {
    beforeEach(() => { vi.clearAllMocks() })

    const papel = () => screen.getByLabelText("Cantidad a despachar — Papel")
    const tinta = () => screen.getByLabelText("Cantidad a despachar — Tinta")

    it("el primer escaneo deja todo en 0 y cada lectura suma 1 sin pasar de lo pendiente", async () => {
        setup()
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

    it("un código ajeno al documento o desconocido no cambia nada", async () => {
        setup()
        scan("7809999999999")
        scan("000000000000")
        await waitFor(() => expect(m.getProductByCode).toHaveBeenCalledTimes(2))
        expect(papel()).toHaveValue(3)
        expect(tinta()).toHaveValue(2)
    })

    it("con el cursor en una cantidad, lo que escribe el lector se deshace", async () => {
        setup()
        scan("7801111111111")
        await waitFor(() => expect(papel()).toHaveValue(1))

        const input = tinta()
        input.focus()
        scan("7801111111111", input, (typed) => fireEvent.change(input, { target: { value: typed } }))
        await waitFor(() => expect(papel()).toHaveValue(2))
        expect(tinta()).toHaveValue(0)
    })
})

describe("DeliveryForm: despacho completo", () => {
    it("envía una Idempotency-Key, que el servidor exige en /dispatch/", async () => {
        vi.clearAllMocks()
        const { container } = render(
            <DeliveryForm orderId={1} order={order} warehouses={[{ id: 7, name: "Bodega", code: "B" } as never]} />,
            { wrapper },
        )

        fireEvent.submit(container.querySelector("form")!)

        await waitFor(() => expect(m.dispatchOrder).toHaveBeenCalledWith({
            orderId: 1,
            payload: { warehouse_id: 7, delivery_date: "2026-12-14" },
            idempotencyKey: expect.stringMatching(/^[0-9a-f-]{36}$/) as unknown,
        }))
    })
})
