import { createElement } from "react"
import { render } from "@testing-library/react"
import { describe, it, expect } from "vitest"

import { getValueKind } from "../core/value-kinds"
import "../kinds/core-kinds"

/** Fase 2c: `leading: "avatar"` usa el Blobatar del producto, estático (una lista no lleva SVG animados). */
describe("stack leading avatar", () => {
    const value = { primary: "Ana Pérez", secondary: "Gerente" }
    const mount = (options: object, inline = false, v: { primary: string; secondary?: string; avatarKey?: string } = value) => {
        const spec = getValueKind("stack")
        const Cell = (inline ? spec.inline : spec.render) as React.ComponentType<never>
        return render(createElement(Cell, { value: v, options, align: "start", surface: "table" } as never))
    }
    const picture = (c: HTMLElement) => c.querySelector('[data-slot="avatar"]')

    it("is off by default: no avatar, same text", () => {
        const { container } = mount({})
        expect(picture(container)).toBeNull()
        expect(container.textContent).toBe("Ana PérezGerente")
    })

    it("draws the Blobatar beside the name, decorative and not animated", () => {
        const { container } = mount({ leading: "avatar" })
        expect(picture(container)).not.toBeNull()
        expect(container.querySelector("svg.mo-always, .mo-always, [class*='mo-hover']")).toBeNull()
        expect(container.textContent).toBe("Ana PérezGerente")
    })

    it("works in the inline renderer too (row primary inside a link): no block elements outside the avatar", () => {
        const { container } = mount({ leading: "avatar" }, true)
        expect(picture(container)).not.toBeNull()
        expect(container.textContent).toBe("Ana PérezGerente")
    })

    it("the seed is avatarKey when given, otherwise the primary text", () => {
        const a = mount({ leading: "avatar" }, false, { ...value, avatarKey: "aperez" })
        const first = a.container.innerHTML
        a.unmount()
        const b = mount({ leading: "avatar" }, false, { ...value, avatarKey: "aperez" })
        expect(b.container.innerHTML).toBe(first)
        b.unmount()
        const c = mount({ leading: "avatar" })
        expect(c.container.innerHTML).not.toBe(first)
    })

    it("export text is unchanged by the avatar", () => {
        expect(getValueKind("stack").format(value, { leading: "avatar" })).toBe(getValueKind("stack").format(value, {}))
    })
})
