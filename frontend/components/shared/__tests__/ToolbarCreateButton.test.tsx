import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { ToolbarCreateButton } from "../ToolbarCreateButton"

/** P2-11: un enlace no lleva un botón dentro (dos paradas de Tab, HTML inválido). */
describe("ToolbarCreateButton", () => {
    it("con href es un solo enlace, sin botón anidado", () => {
        const { container } = render(<ToolbarCreateButton label="Nuevo contacto" href="/contacts/new" />)
        const link = screen.getByRole("link", { name: "Nuevo contacto" })
        expect(link).toHaveAttribute("href", "/contacts/new")
        expect(container.querySelector("a button, button a")).toBeNull()
        expect(screen.queryByRole("button")).toBeNull()
    })

    it("sin href es un botón", () => {
        render(<ToolbarCreateButton label="Nuevo" />)
        expect(screen.getByRole("button", { name: "Nuevo" })).toBeInTheDocument()
    })
})
