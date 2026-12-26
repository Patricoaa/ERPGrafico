import { fireEvent, render, screen, within } from "@testing-library/react"
import { vi, describe, it, expect } from "vitest"

import { PaymentMethodSelector, type PaymentData } from "../PaymentMethodSelector"

vi.mock("@/hooks/useAllowedPaymentMethods", () => ({
    useAllowedPaymentMethods: () => ({
        methods: [
            {
                id: 1, name: "Efectivo", method_type: "CASH", allow_for_sales: true, allow_for_purchases: true,
                is_active: true, treasury_account: 5, treasury_account_name: "Caja", is_terminal_integration: false,
                linked_terminal_device: null,
            },
        ],
        loading: false,
    }),
}))
vi.mock("../../hooks/useMasterData", () => ({ useBanks: () => ({ banks: [] }) }))

const base: PaymentData = { method: null, amount: 0, treasuryAccountId: null, paymentMethodId: null }

const renderSelector = (paymentData: PaymentData) =>
    render(
        <PaymentMethodSelector operation="sales" total={10000} paymentData={paymentData} onPaymentDataChange={vi.fn()} />,
    )

/** #231: un monto 0 confirmado equivale a todo el total como crédito asignado. */
describe("PaymentMethodSelector — crédito asignado con monto 0", () => {
    it("muestra el crédito asignado por el total cuando se confirma un monto 0", () => {
        renderSelector({ ...base, method: "CASH", amount: 0 })
        expect(screen.getByText("Crédito Asignado")).toBeInTheDocument()
    })

    it("sigue mostrando el crédito por el saldo con un pago parcial", () => {
        renderSelector({ ...base, method: "CASH", amount: 1 })
        expect(screen.getByText("Crédito Asignado")).toBeInTheDocument()
    })

    it("no muestra crédito si todavía no se eligió método", () => {
        renderSelector(base)
        expect(screen.queryByText("Crédito Asignado")).not.toBeInTheDocument()
    })

    it("no muestra crédito cuando el pago cubre el total", () => {
        renderSelector({ ...base, method: "CASH", amount: 10000 })
        expect(screen.queryByText("Crédito Asignado")).not.toBeInTheDocument()
    })
})

/** P1-11: el vuelto se calcula y se ve junto al monto recibido. */
describe("PaymentMethodSelector — vuelto en efectivo", () => {
    it("muestra total, recibido y vuelto cuando se entrega más que el total", () => {
        renderSelector({ ...base, method: "CASH", amount: 10000, tendered: 20000 })
        const status = screen.getByRole("status")
        expect(status).toHaveTextContent("Vuelto")
        expect(status).toHaveTextContent("10.000")
        expect(status).toHaveTextContent("20.000")
    })

    it("no muestra vuelto si se paga exacto", () => {
        renderSelector({ ...base, method: "CASH", amount: 10000 })
        expect(screen.queryByText("Vuelto")).not.toBeInTheDocument()
    })

    it("no muestra vuelto con otro método aunque haya efectivo guardado", () => {
        renderSelector({ ...base, method: "TRANSFER", amount: 10000, tendered: 20000 })
        expect(screen.queryByText("Vuelto")).not.toBeInTheDocument()
    })

    it("en el teclado la fila del vuelto está desde el inicio, para que las teclas no se muevan", () => {
        renderSelector({ ...base, method: "CASH", amount: 0 })
        fireEvent.click(screen.getByText("Efectivo"))
        const dialog = screen.getByRole("dialog")
        const change = within(dialog).getByRole("status")
        expect(change).toHaveTextContent("Vuelto$0")
        fireEvent.click(within(dialog).getByRole("button", { name: "+$1.000" }))
        expect(within(dialog).getByRole("status")).toBe(change)
        expect(change).toHaveTextContent("Vuelto$1.000")
    })
})
