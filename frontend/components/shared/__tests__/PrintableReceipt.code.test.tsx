import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/contexts/BrandingProvider", () => ({ useBranding: () => ({ logo: null }) }))

import { PrintableReceipt } from "../PrintableReceipt"

describe("PrintableReceipt código de documento", () => {
    it("imprime el código de la OV cuando se indica", () => {
        const { container, queryByText } = render(
            <PrintableReceipt data={{}} currentType="sale_order" mainTitle="Ticket de Venta" subTitle="Cliente" scanOrderId={42} />,
        )
        const barcode = container.querySelector("svg[data-symbology='code128']")
        expect(barcode).not.toBeNull()
        expect(barcode?.querySelectorAll("rect").length).toBeGreaterThan(10)
        // Sin texto legible: el código lleva el pk y confundiría con el número de la OV (ADR-0167).
        expect(queryByText("ERPOV42")).toBeNull()
    })

    it("sin OV no imprime código", () => {
        const { container } = render(
            <PrintableReceipt data={{}} currentType="sale_order" mainTitle="Ticket de Venta" subTitle="Cliente" />,
        )
        expect(container.querySelector("svg")).toBeNull()
    })
})
