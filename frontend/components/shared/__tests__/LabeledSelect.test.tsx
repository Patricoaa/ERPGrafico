import { render } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { LabeledSelect } from "../LabeledSelect"

const options = [{ value: "1", label: "Opción 1" }]

describe("LabeledSelect", () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it("sigue controlado cuando el valor pasa de undefined a un string", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {})
        const error = vi.spyOn(console, "error").mockImplementation(() => {})
        const select = (value: string | undefined) => (
            <LabeledSelect label="Campo" options={options} value={value} onChange={() => {}} />
        )

        const { rerender } = render(select(undefined))
        rerender(select("1"))

        const messages = [...warn.mock.calls, ...error.mock.calls].flat().join(" ")
        expect(messages).not.toMatch(/uncontrolled/i)
    })
})
