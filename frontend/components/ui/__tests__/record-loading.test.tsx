import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { DrawerScope } from "@/components/shared"
import { RecordLoading } from "../record-loading"

describe("RecordLoading", () => {
    it("aparece en el área de los paneles, no donde se monta la ficha", () => {
        const { rerender } = render(<><main id="main-content" /><div data-testid="raiz" /></>)
        rerender(<><main id="main-content" /><div data-testid="raiz"><RecordLoading label="liquidación" /></div></>)
        expect(screen.getByRole("main")).toContainElement(screen.getByRole("status"))
        expect(screen.getByRole("status")).toHaveTextContent("Cargando liquidación")
        expect(screen.getByTestId("raiz")).toBeEmptyDOMElement()
    })

    it("dentro de un panel en línea ocupa su sitio", () => {
        render(<DrawerScope value={{ inline: { onBack: vi.fn() } }}><div data-testid="panel"><RecordLoading label="factura" /></div></DrawerScope>)
        expect(screen.getByTestId("panel")).toContainElement(screen.getByRole("status"))
    })
})
