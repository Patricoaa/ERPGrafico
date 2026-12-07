import { afterEach, describe, expect, it } from "vitest"
import { cleanup, render } from "@testing-library/react"
import { createRef } from "react"
import { Linter, type ESLint } from "eslint"
import tsParser from "@typescript-eslint/parser"
import { Button } from "@/components/ui/button"
import typography from "../../eslint-rules/typography-token-first.mjs"

afterEach(cleanup)

describe("Button variant='unstyled' (ADR-0184)", () => {
    it("renderiza el mismo DOM que un <button> nativo", () => {
        const native = render(<button type="button" className="flex w-full p-1" aria-expanded>x</button>).container.firstElementChild
        const unstyled = render(<Button variant="unstyled" type="button" className="flex w-full p-1" aria-expanded>x</Button>).container.firstElementChild

        // isEqualNode ignora el orden de los atributos, que no cambia el DOM.
        expect(unstyled?.isEqualNode(native)).toBe(true)
    })

    it("no añade type ni class cuando no se pasan, y entrega el ref", () => {
        const ref = createRef<HTMLButtonElement>()
        const { container } = render(<Button variant="unstyled" ref={ref}>x</Button>)

        expect(container.innerHTML).toBe("<button>x</button>")
        expect(ref.current).toBe(container.firstChild)
    })
})

describe("typography/token-first y unstyled", () => {
    const count = (code: string) =>
        new Linter().verify(
            code,
            [{
                files: ["**/*.tsx"],
                languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } },
                plugins: { typography: { rules: { "token-first": typography } } } as unknown as Record<string, ESLint.Plugin>,
                rules: { "typography/token-first": "error" },
            }],
            "components/x/Thing.tsx",
        ).length

    it("exige el peso de acción en Button pero no en la variante sin estilos", () => {
        expect(count('const a = <Button><span className="font-bold">x</span></Button>')).toBe(1)
        expect(count('const a = <Button variant="unstyled" className="font-bold">x</Button>')).toBe(0)
        expect(count('const a = <Button><Button variant="unstyled">x</Button><i className="font-bold" /></Button>')).toBe(1)
    })
})
