import { render } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/contexts/BrandingProvider", () => ({ useBranding: () => ({ logo: null }) }))

import { PrintableReceipt } from "../PrintableReceipt"

describe("PrintableReceipt código de documento", () => {
    it("imprime el código de la OV cuando se indica", () => {
        const { getByText } = render(
            <PrintableReceipt data={{}} currentType="sale_order" mainTitle="Ticket de Venta" subTitle="Cliente" scanOrderId={42} />,
        )
        expect(getByText("ERPOV42")).toBeTruthy()
    })

    it("sin OV no imprime código", () => {
        const { container } = render(
            <PrintableReceipt data={{}} currentType="sale_order" mainTitle="Ticket de Venta" subTitle="Cliente" />,
        )
        expect(container.querySelector("svg")).toBeNull()
    })
})
