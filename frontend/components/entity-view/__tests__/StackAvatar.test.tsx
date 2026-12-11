import { createElement } from "react"
import { render } from "@testing-library/react"
import { describe, it, expect } from "vitest"

import { initials } from "../core/formatters"
import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

describe("initials", () => {
    it.each([
        ["Ana María Pérez", "AM"],
        ["admin", "A"],
        ["  Óscar   Núñez  ", "ÓN"],
        ["3M Chile", "MC"],
        ["", ""],
        ["— —", ""],
    ])("%j → %j", (name, expected) => {
        expect(initials(name)).toBe(expected)
    })
})

describe("stack leading avatar (fase 2c)", () => {
    const value = { primary: "Ana Pérez", secondary: "Gerente" }
    const mount = (options: object, inline = false) => {
        const spec = getValueKind("stack")
        const Cell = (inline ? spec.inline : spec.render) as React.ComponentType<never>
        return render(createElement(Cell, { value, options, align: "start", surface: "table" } as never))
    }

    it("is off by default: no avatar, same text", () => {
        const { container } = mount({})
        expect(container.querySelector("[aria-hidden]")).toBeNull()
        expect(container.textContent).toBe("Ana PérezGerente")
    })

    it("draws a decorative initials disc and keeps the name readable in the text", () => {
        const { container } = mount({ leading: "avatar" })
        const disc = container.querySelector("[aria-hidden]") as HTMLElement
        expect(disc.textContent).toBe("AP")
        expect(disc).toHaveClass("rounded-full", "bg-muted")
        expect(container.textContent).toBe("APAna PérezGerente")
    })

    it("works in the inline renderer too (row primary inside a link): spans only", () => {
        const { container } = mount({ leading: "avatar" }, true)
        expect(container.querySelector("div")).toBeNull()
        expect(container.querySelector("[aria-hidden]")?.textContent).toBe("AP")
    })

    it("export text is unchanged by the avatar", () => {
        expect(getValueKind("stack").format(value, { leading: "avatar" })).toBe(getValueKind("stack").format(value, {}))
    })
})
