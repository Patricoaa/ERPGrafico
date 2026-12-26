import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { SearchablePopover } from "../SearchablePopover"
import { Button } from "@/components/ui/button"

const items = [
    { id: "1", name: "Caja" },
    { id: "2", name: "Banco" },
]

function setup(onSelect = vi.fn()) {
    render(
        <SearchablePopover
            open
            onOpenChange={() => {}}
            searchValue=""
            onSearchChange={() => {}}
            searchPlaceholder="Buscar código o nombre..."
            items={items}
            selectedId="2"
            getId={(i) => i.id}
            onSelect={onSelect}
            renderItem={(i) => <span>{i.name}</span>}
            trigger={<Button type="button">Abrir</Button>}
        />,
    )
    return onSelect
}

/** P2-22: las opciones del selector las anuncia el lector de pantalla y se operan con teclado. */
describe("SearchablePopover · opciones", () => {
    it("expone un listbox con una option por elemento y marca la seleccionada", () => {
        setup()
        expect(screen.getByRole("listbox", { name: "Buscar código o nombre..." })).toBeInTheDocument()
        const options = screen.getAllByRole("option")
        expect(options).toHaveLength(2)
        expect(screen.getByRole("option", { name: "Banco" })).toHaveAttribute("aria-selected", "true")
        expect(screen.getByRole("option", { name: "Caja" })).toHaveAttribute("aria-selected", "false")
    })

    it("Enter y Espacio seleccionan la opción enfocada", async () => {
        const user = userEvent.setup()
        const onSelect = setup()
        screen.getByRole("option", { name: "Caja" }).focus()
        await user.keyboard("{Enter}")
        await user.keyboard(" ")
        expect(onSelect).toHaveBeenCalledTimes(2)
        expect(onSelect).toHaveBeenCalledWith(items[0])
    })
})
