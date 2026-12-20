import { render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Button } from "@/components/ui/button"
import { Drawer } from "./Drawer"

describe("Drawer initial focus", () => {
    it("starts on the title, not on the first header button", async () => {
        render(
            <Drawer open onOpenChange={() => {}} title="Ficha" headerActions={<Button>Acciones</Button>}>
                <p>contenido</p>
            </Drawer>,
        )
        await waitFor(() => expect(screen.getByRole("heading", { name: "Ficha" })).toHaveFocus())
    })

    it("leaves the focus on a field with autoFocus", () => {
        render(
            <Drawer open onOpenChange={() => {}} title="Ficha">
                <input aria-label="Nombre" autoFocus />
            </Drawer>,
        )
        expect(screen.getByRole("textbox", { name: "Nombre" })).toHaveFocus()
    })
})
