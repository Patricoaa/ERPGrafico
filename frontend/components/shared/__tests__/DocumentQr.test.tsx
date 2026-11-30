import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { DocumentQr } from "../DocumentQr"

describe("DocumentQr", () => {
    it("dibuja el QR y el código de una OV", () => {
        const { container, getByText } = render(<DocumentQr label="sales.saleorder" id={42} />)
        expect(container.querySelector("svg")).not.toBeNull()
        expect(getByText("ERPOV42")).toBeTruthy()
    })

    it("muestra el texto de ayuda junto al código", () => {
        const { getByText } = render(<DocumentQr label="sales.saleorder" id={42} caption="Escanee para abrir" />)
        expect(getByText("Escanee para abrir")).toBeTruthy()
        expect(getByText("ERPOV42")).toBeTruthy()
    })

    it("no dibuja nada sin id", () => {
        const { container } = render(<DocumentQr label="sales.saleorder" id={null} />)
        expect(container.innerHTML).toBe("")
    })

    it("no dibuja nada para un tipo no escaneable", () => {
        const { container } = render(<DocumentQr label="billing.invoice" id={1} />)
        expect(container.innerHTML).toBe("")
    })
})
