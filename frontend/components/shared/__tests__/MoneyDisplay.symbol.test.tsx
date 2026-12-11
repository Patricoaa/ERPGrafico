import { render, screen } from "@testing-library/react"
import { describe, it, expect } from "vitest"

import { DataCell } from "../DataTableCells"
import { MoneyDisplay } from "../MoneyDisplay"

/** Fase 2b-1: el símbolo atenuado vive solo en las celdas de tabla; MoneyDisplay (58 consumidores) no cambia. */
describe("currency symbol tone", () => {
    it("DataCell.Currency draws the symbol muted and keeps the full amount as text", () => {
        const { container } = render(<DataCell.Currency value={5058095} />)
        const symbol = screen.getByText("$")
        expect(symbol).toHaveClass("text-muted-foreground")
        expect(container.textContent).toBe("$5.058.095")
    })

    it("negative amounts keep exactly the text the plain formatter produces", () => {
        const plain = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 }).format(-1500)
        const { container } = render(<DataCell.Currency value={-1500} />)
        expect(container.textContent).toBe(plain)
        expect(screen.getByText("$")).toHaveClass("text-muted-foreground")
    })

    it("MoneyDisplay alone is unchanged: one text node, no muted symbol", () => {
        render(<MoneyDisplay amount={5058095} />)
        expect(screen.getByText("$5.058.095")).toBeInTheDocument()
        expect(screen.queryByText("$")).toBeNull()
    })

    it("zero shown as dash has no symbol", () => {
        render(<DataCell.Currency value={0} showZeroAsDash />)
        expect(screen.getByText("—")).toBeInTheDocument()
        expect(screen.queryByText("$")).toBeNull()
    })
})
