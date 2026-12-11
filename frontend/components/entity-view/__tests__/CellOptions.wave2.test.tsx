import { createElement } from "react"
import { render, screen } from "@testing-library/react"
import { describe, it, expect } from "vitest"

import { formatDateRange, formatDateRangeCompact } from "../core/formatters"
import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

describe("formatDateRangeCompact (display only)", () => {
    it.each([
        [{ from: "2026-10-01", to: "2026-10-31" }, "01 – 31 oct 2026"],
        [{ from: "2026-11-15", to: "2026-12-03" }, "15 nov – 03 dic 2026"],
        [{ from: "2026-12-29", to: "2027-01-05" }, formatDateRange({ from: "2026-12-29", to: "2027-01-05" })],
        [{ from: "2026-10-01", to: null }, formatDateRange({ from: "2026-10-01", to: null })],
        [null, "—"],
    ])("%j", (range, expected) => {
        expect(formatDateRangeCompact(range)).toBe(expected)
    })

    it("keeps the full range for export while the cell shows the compact one", () => {
        const kind = getValueKind("dateRange")
        const range = { from: "2026-10-01", to: "2026-10-31" }
        expect(kind.format(range, {})).toBe(formatDateRange(range))
        render(createElement(kind.render, { value: range, options: {}, align: "start", surface: "table" } as never))
        expect(screen.getByText("01 – 31 oct 2026")).toHaveAttribute("title", formatDateRange(range))
    })
})

describe("money zero option", () => {
    const render0 = (options: object) => {
        const kind = getValueKind("money")
        return render(createElement(kind.render, { value: 0, options, align: "end", surface: "table" } as never))
    }
    it('shows "—" for zero with zero: "dash"', () => {
        render0({ zero: "dash" })
        expect(screen.getByText("—")).toBeInTheDocument()
    })
    it("shows $0 by default (a zero balance is information)", () => {
        const { container } = render0({})
        expect(container.textContent).toBe("$0")
    })
})
