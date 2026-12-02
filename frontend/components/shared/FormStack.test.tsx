import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { FormStack } from "./FormStack"

describe("FormStack", () => {
    it("apila con el gap de campos por defecto (--form-gap-field)", () => {
        render(<FormStack data-testid="s"><span>a</span><span>b</span></FormStack>)
        const el = screen.getByTestId("s")
        expect(el).toHaveClass("flex", "flex-col", "gap-form-field")
        expect(el).not.toHaveClass("gap-form-section")
    })

    it('level="sections" usa el gap de secciones (--form-gap-section)', () => {
        render(<FormStack level="sections" data-testid="s"><span>a</span></FormStack>)
        expect(screen.getByTestId("s")).toHaveClass("gap-form-section")
        expect(screen.getByTestId("s")).not.toHaveClass("gap-form-field")
    })

    it("min-w-0 evita que un hijo largo ensanche el contenedor", () => {
        render(<FormStack data-testid="s"><span>a</span></FormStack>)
        expect(screen.getByTestId("s")).toHaveClass("min-w-0")
    })
})
