import { createElement } from "react"
import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

/** Fase 3b: el kind hubStatus nombra la etapa siguiente solo en tabla y solo si la entidad lo pide. */
describe("hubStatus next step", () => {
    // Confirmed order, nothing invoiced, collected or dispatched yet.
    const order = { status: "CONFIRMED", total: 1000, pending_amount: 1000, payment_status: "UNPAID", lines: [], invoices: [] }
    const caption = { status: "PROCESSING", label: "En Proceso" }
    const mount = (options: object, surface: "table" | "card") => {
        const Cell = getValueKind("hubStatus").render as React.ComponentType<never>
        return render(createElement(Cell, { value: order, options: { entity: "sales.saleorder", caption, ...options }, align: "start", surface } as never))
    }
    const NEXT = /Por (facturar|cobrar|despachar|confirmar)|En producción|Falta crear OT|Completo/

    it("off by default: icons alone, the caption stays screen-reader only", () => {
        const { container } = mount({}, "table")
        expect(container.textContent).not.toMatch(NEXT)
        expect(container.querySelector(".sr-only")?.textContent).toBe("En Proceso")
    })

    it("with next, the table names the step in words", () => {
        const { container } = mount({ next: "sales" }, "table")
        expect(container.textContent).toMatch(NEXT)
    })

    it("cards never get the text (their state reads in the rail)", () => {
        const { container } = mount({ next: "sales" }, "card")
        expect(container.textContent).not.toMatch(NEXT)
    })

    it("export text is still the caption", () => {
        expect(getValueKind("hubStatus").format(order, { entity: "sales.saleorder", caption, next: "sales" })).toBe("En Proceso")
    })
})
