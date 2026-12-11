import { createElement } from "react"
import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { progressTone } from "../core/formatters"
import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

describe("progressTone", () => {
    const th = { warn: 80, danger: 100 }
    it.each([
        [{ done: 40, total: 100 }, "default"],
        [{ done: 79, total: 100 }, "default"],
        [{ done: 80, total: 100 }, "warning"],
        [{ done: 99, total: 100 }, "warning"],
        [{ done: 100, total: 100 }, "destructive"],
        [{ done: 120, total: 100 }, "destructive"],
        [{ done: 4, total: 5 }, "warning"],
    ])("%j → %s", (value, expected) => {
        expect(progressTone(value, th)).toBe(expected)
    })
    it("is default without thresholds, without value or with a non-positive total", () => {
        expect(progressTone({ done: 100, total: 100 })).toBe("default")
        expect(progressTone(null, th)).toBe("default")
        expect(progressTone({ done: 5, total: 0 }, th)).toBe("default")
    })
})

describe("progress kind with thresholds (fase 3c)", () => {
    const mount = (done: number, options: object) => {
        const Cell = getValueKind("progress").render as React.ComponentType<never>
        return render(createElement(Cell, { value: { done, total: 100 }, options: { format: "percent", ...options }, align: "start", label: "Ejecución", surface: "table" } as never))
    }
    const bar = (c: HTMLElement) => c.querySelector("[role=progressbar] .h-full") as HTMLElement

    it("without thresholds nothing changes: black while advancing, green when complete", () => {
        expect(bar(mount(40, {}).container)).toHaveClass("bg-primary")
        expect(bar(mount(100, {}).container)).toHaveClass("bg-success")
    })

    it("with thresholds, full is an alert: amber from warn, red from danger, never green", () => {
        expect(bar(mount(40, { thresholds: { warn: 80, danger: 100 } }).container)).toHaveClass("bg-primary")
        expect(bar(mount(85, { thresholds: { warn: 80, danger: 100 } }).container)).toHaveClass("bg-warning")
        const full = mount(100, { thresholds: { warn: 80, danger: 100 } }).container
        expect(bar(full)).toHaveClass("bg-destructive")
        expect(bar(full)).not.toHaveClass("bg-success")
    })

    it("the alert is not colour alone: bold label and accessible text", () => {
        const { container } = mount(95, { thresholds: { warn: 80, danger: 100 } })
        expect(screen.getByText("95 %")).toHaveClass("font-bold")
        expect(container.querySelector("[role=progressbar]")?.getAttribute("aria-valuetext")).toContain("cerca del límite")
        const over = mount(120, { thresholds: { warn: 80, danger: 100 } }).container
        expect(over.querySelectorAll("[role=progressbar]")[0]?.getAttribute("aria-valuetext")).toBeDefined()
    })

    it("export text is the plain percentage", () => {
        expect(getValueKind("progress").format({ done: 95, total: 100 }, { format: "percent", thresholds: { warn: 80, danger: 100 } })).toBe("95 %")
    })
})
