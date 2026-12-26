import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { PrepressPanel } from "../PrepressPanel"

/** P2-10: la zona de contenido de la página es el landmark `main`. */
describe("PrepressPanel", () => {
    it("as=main expone el landmark main", () => {
        render(<PrepressPanel as="main" id="main-content">contenido</PrepressPanel>)
        expect(screen.getByRole("main")).toHaveAttribute("id", "main-content")
    })

    it("por defecto es un div sin landmark", () => {
        render(<PrepressPanel>contenido</PrepressPanel>)
        expect(screen.queryByRole("main")).toBeNull()
    })
})
