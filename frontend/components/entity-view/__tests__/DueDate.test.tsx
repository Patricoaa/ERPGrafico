import { createElement } from "react"
import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { dueHint } from "../core/formatters"
import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

/** ADR-0208: vencimiento con su lectura en palabras, solo mientras el ítem sigue abierto. */
const NOW = new Date(2026, 11, 11, 15, 0) // 11 dic 2026

describe("dueHint", () => {
    it.each([
        ["2026-12-03", "vencido hace 8 d", "overdue"],
        ["2026-12-10", "vencido hace 1 d", "overdue"],
        ["2026-12-11", "vence hoy", "soon"],
        ["2026-12-12", "vence en 1 d", "soon"],
        ["2026-12-18", "vence en 7 d", "soon"],
        ["2026-12-19", "en 8 d", "later"],
        ["2027-02-28", "en 79 d", "later"],
    ])("%s → %s", (date, text, tone) => {
        expect(dueHint(date, true, NOW)).toEqual({ text, tone })
    })

    it("a settled item has no hint, however late its date", () => {
        expect(dueHint("2026-12-03", false, NOW)).toBeNull()
    })

    it("a missing or invalid date has no hint", () => {
        expect(dueHint(null, true, NOW)).toBeNull()
        expect(dueHint(undefined, true, NOW)).toBeNull()
        expect(dueHint("no-es-fecha", true, NOW)).toBeNull()
    })

    it("counts calendar days, not 24-hour spans (late evening still reads today)", () => {
        expect(dueHint("2026-12-11", true, new Date(2026, 11, 11, 23, 59))).toEqual({ text: "vence hoy", tone: "soon" })
    })
})

describe("dueDate kind", () => {
    beforeEach(() => vi.useFakeTimers({ now: NOW, toFake: ["Date"] }))
    afterEach(() => vi.useRealTimers())

    const mount = (value: { date: string | null; open: boolean }) => {
        const Cell = getValueKind("dueDate").render as React.ComponentType<never>
        return render(createElement(Cell, { value, options: {}, align: "start", surface: "table" } as never))
    }

    it("open and past due: the words say it, in the destructive tone", () => {
        const { getByText } = mount({ date: "2026-12-03", open: true })
        expect(getByText("vencido hace 8 d")).toHaveClass("text-destructive-text")
    })

    it("open and within a week: warning tone; later: muted", () => {
        expect(mount({ date: "2026-12-15", open: true }).getByText("vence en 4 d")).toHaveClass("text-warning-text")
        expect(mount({ date: "2027-02-28", open: true }).getByText("en 79 d")).toHaveClass("text-muted-foreground")
    })

    it("settled: the date alone, no hint", () => {
        const { container } = mount({ date: "2026-12-03", open: false })
        expect(container.textContent).not.toMatch(/vencido|vence|en \d+ d/)
        expect(container.textContent).toBeTruthy()
    })

    it("missing date renders the empty marker", () => {
        expect(mount({ date: null, open: true }).container.textContent).toBe("—")
    })

    it("text, sort and export keep the plain date", () => {
        const kind = getValueKind("dueDate")
        expect(kind.sortValue?.({ date: "2026-12-03", open: true }, {})).toBe("2026-12-03")
        expect(kind.format({ date: "2026-12-03", open: true }, {})).not.toMatch(/vencido/)
        expect(kind.sortValue?.({ date: null, open: true }, {})).toBeNull()
    })
})
