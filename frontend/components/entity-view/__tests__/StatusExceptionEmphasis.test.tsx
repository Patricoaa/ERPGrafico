import { createElement } from "react"
import { render } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

/** Fase 3a: `emphasis: "exception"` deja el relleno solo para estados de atención; sigue siendo StatusBadge (I7). */
describe("status emphasis=exception", () => {
    const mount = (value: object, options: object = { emphasis: "exception" }) => {
        const Cell = getValueKind("status").render as React.ComponentType<never>
        return render(createElement(Cell, { value, options, align: "center", surface: "table" } as never))
    }
    // The filled badge carries a tinted background (`bg-<intent>/10`); the quiet one only a dot (`bg-<intent>`, no tint).
    const filled = (c: HTMLElement) => /bg-[a-z-]+\/10/.test(c.innerHTML)
    const pulses = (c: HTMLElement) => c.innerHTML.includes("animate-pulse")

    it("default (no option): the usual filled badge, whatever the state", () => {
        expect(filled(mount({ status: "CONFIRMED", label: "Confirmado", intent: "success" }, {}).container)).toBe(true)
    })

    it.each(["success", "info", "neutral"] as const)("a %s state is drawn quiet", (intent) => {
        const { container } = mount({ status: "X", label: "Etiqueta", intent })
        expect(container.textContent).toBe("Etiqueta")
        expect(filled(container)).toBe(false)
        expect(pulses(container)).toBe(false) // a column of pulsing dots would be motion noise (ADR-0075)
    })

    it.each(["warning", "destructive"] as const)("a %s state keeps the filled badge", (intent) => {
        expect(filled(mount({ status: "X", label: "Etiqueta", intent }).container)).toBe(true)
    })

    it("resolves the intent from the status string when none is given (CANCELLED is loud, POSTED is quiet)", () => {
        expect(filled(mount({ status: "CANCELLED", label: "Anulado" }).container)).toBe(true)
        expect(filled(mount({ status: "POSTED", label: "Contabilizado" }).container)).toBe(false)
    })

    it("text for export is the label either way", () => {
        const spec = getValueKind("status")
        expect(spec.format({ status: "POSTED", label: "Contabilizado" }, { emphasis: "exception" })).toBe("Contabilizado")
    })
})
