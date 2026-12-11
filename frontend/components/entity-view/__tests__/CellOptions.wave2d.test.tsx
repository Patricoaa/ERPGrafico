import { createElement } from "react"
import { render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { formatRelativeDay } from "../core/formatters"
import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

const NOW = new Date(2026, 11, 11, 15, 30) // 11 dic 2026, 15:30 local

describe("formatRelativeDay", () => {
    it.each([
        ["2026-12-11", "hoy"],
        ["2026-12-10", "ayer"],
        ["2026-12-08", "hace 3 d"],
        ["2026-12-04", "hace 7 d"],
        ["2026-12-03", null],
        ["2026-12-12", null],
        ["no-es-fecha", null],
        [null, null],
    ])("%s → %s", (value, expected) => {
        expect(formatRelativeDay(value, NOW)).toBe(expected)
    })

    it("counts calendar days, not 24-hour spans (late evening yesterday is still «ayer»)", () => {
        expect(formatRelativeDay(new Date(2026, 11, 10, 23, 59).toISOString(), NOW)).toBe("ayer")
        expect(formatRelativeDay(new Date(2026, 11, 11, 0, 1).toISOString(), NOW)).toBe("hoy")
    })
})

describe("date.relative (fase 2d)", () => {
    beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(NOW) })
    afterEach(() => { vi.useRealTimers() })
    const mount = (options: object, value = "2026-12-09T10:00:00") => {
        const Cell = getValueKind("date").render as React.ComponentType<never>
        return render(createElement(Cell, { value, options, align: "start", surface: "table" } as never))
    }

    it("is off by default: just the date", () => {
        const { container } = mount({ time: true })
        expect(container.textContent).not.toMatch(/hace|hoy|ayer/)
    })

    it("adds the relative line under a recent date, keeping the absolute date", () => {
        const { container } = mount({ time: true, relative: true })
        expect(container.textContent).toContain("09/12/2026")
        expect(container.textContent).toContain("hace 2 d")
    })

    it("adds nothing for an old date", () => {
        const { container } = mount({ time: true, relative: true }, "2026-10-01T10:00:00")
        expect(container.textContent).not.toMatch(/hace|hoy|ayer/)
    })

    it("export text never carries the relative line", () => {
        expect(getValueKind("date").format("2026-12-09T10:00:00", { time: true, relative: true })).not.toMatch(/hace|hoy|ayer/)
    })
})

describe("money.emphasis (fase 2d)", () => {
    const mount = (options: object) => {
        const Cell = getValueKind("money").render as React.ComponentType<never>
        return render(createElement(Cell, { value: 150000, options, align: "end", surface: "table" } as never))
    }
    it("total is drawn bold", () => {
        const { container } = mount({ emphasis: "total" })
        expect(container.innerHTML).toContain("font-bold")
    })
    it("default keeps the regular weight", () => {
        const { container } = mount({})
        expect(container.innerHTML).not.toContain("font-bold")
    })
})
