import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { DocumentCode } from "../DocumentCode"

describe("DocumentCode", () => {
    it("por defecto dibuja un Code 128 (barras) con el código de una OV", () => {
        const { container, queryByText } = render(<DocumentCode label="sales.saleorder" id={42} />)
        const svg = container.querySelector("svg[data-symbology='code128']")
        expect(svg).not.toBeNull()
        expect(svg?.querySelectorAll("rect").length).toBeGreaterThan(10)
        // Sin texto legible: el código lleva el pk y confundiría con el número del documento.
        expect(queryByText("ERPOV42")).toBeNull()
    })

    it("con symbology qr dibuja el QR", () => {
        const { container } = render(<DocumentCode label="sales.saleorder" id={42} symbology="qr" />)
        expect(container.querySelector("svg[data-symbology='qr']")).not.toBeNull()
        expect(container.querySelector("svg[data-symbology='code128']")).toBeNull()
    })

    it("muestra el texto de ayuda junto al código", () => {
        const { getByText } = render(<DocumentCode label="sales.saleorder" id={42} caption="Escanee para abrir" />)
        expect(getByText("Escanee para abrir")).toBeTruthy()
    })

    it("no dibuja nada sin id", () => {
        const { container } = render(<DocumentCode label="sales.saleorder" id={null} />)
        expect(container.innerHTML).toBe("")
    })

    it("no dibuja nada para un tipo no escaneable", () => {
        const { container } = render(<DocumentCode label="billing.invoice" id={1} />)
        expect(container.innerHTML).toBe("")
    })
})
