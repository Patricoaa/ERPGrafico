import { render, screen } from "@testing-library/react"
import { vi, describe, it, expect } from "vitest"

import { ManualTerminalNotice } from "../ManualTerminalNotice"

const noop = vi.fn()

/** P1-12: el aviso habla del monto recibido, no del total de la venta. */
describe("ManualTerminalNotice — monto recibido", () => {
    it("nombra el monto recibido y desglosa el crédito asignado", () => {
        render(
            <ManualTerminalNotice
                reason="BOLETA_MANUAL"
                amount={2000}
                totalAmount={5950}
                paymentMethodName="CASH"
                onConfirm={noop}
                onCancel={noop}
            />,
        )
        expect(screen.getByText("Efectivo")).toBeInTheDocument()
        expect(screen.queryByText("CASH")).not.toBeInTheDocument()
        const breakdown = screen.getByLabelText("Desglose del pago")
        expect(breakdown).toHaveTextContent("5.950")
        expect(breakdown).toHaveTextContent("2.000")
        expect(breakdown).toHaveTextContent("Crédito asignado")
        expect(breakdown).toHaveTextContent("3.950")
    })

    it("muestra el vuelto cuando se recibió más", () => {
        render(
            <ManualTerminalNotice
                reason="BOLETA_MANUAL"
                amount={5950}
                totalAmount={5950}
                tenderedAmount={10000}
                onConfirm={noop}
                onCancel={noop}
            />,
        )
        expect(screen.getByLabelText("Desglose del pago")).toHaveTextContent("4.050")
    })

    it("sin diferencia no agrega desglose", () => {
        render(<ManualTerminalNotice reason="BOLETA_MANUAL" amount={5950} totalAmount={5950} onConfirm={noop} onCancel={noop} />)
        expect(screen.queryByLabelText("Desglose del pago")).not.toBeInTheDocument()
    })
})
