import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { LayoutGrid, Rows3 } from "lucide-react"
import { describe, expect, it, vi } from "vitest"
import { ColumnsMenu, LayoutToggle } from "../QueryMenus"

const layouts = [
    { value: "table", label: "Tabla", icon: Rows3 },
    { value: "card", label: "Tarjetas", icon: LayoutGrid },
]
const columns = [
    { id: "number", label: "Folio", visible: true, locked: true },
    { id: "customer", label: "Cliente", visible: false },
    { id: "total", label: "Total", visible: true },
]

describe("LayoutToggle", () => {
    it("es un toggle group segmentado con una opción por presentación", async () => {
        const onLayoutChange = vi.fn()
        render(<LayoutToggle layouts={layouts} layout="table" onLayoutChange={onLayoutChange} />)
        const group = screen.getByRole("radiogroup", { name: "Presentación" })
        expect(group).toHaveAttribute("data-variant", "segmented")
        expect(screen.getByRole("radio", { name: "Tabla" })).toHaveAttribute("aria-checked", "true")
        await userEvent.click(screen.getByRole("radio", { name: "Tarjetas" }))
        expect(onLayoutChange).toHaveBeenCalledWith("card")
    })

    it("pulsar la opción activa no la deselecciona", async () => {
        const onLayoutChange = vi.fn()
        render(<LayoutToggle layouts={layouts} layout="table" onLayoutChange={onLayoutChange} />)
        await userEvent.click(screen.getByRole("radio", { name: "Tabla" }))
        expect(onLayoutChange).not.toHaveBeenCalled()
    })

    it("con una sola presentación no se muestra", () => {
        const { container } = render(<LayoutToggle layouts={layouts.slice(0, 1)} layout="table" onLayoutChange={vi.fn()} />)
        expect(container).toBeEmptyDOMElement()
    })
})

describe("ColumnsMenu", () => {
    it("es su propio desplegable, con el número de columnas ocultas como valor", async () => {
        const onColumnToggle = vi.fn()
        render(<ColumnsMenu columns={columns} onColumnToggle={onColumnToggle} />)
        await userEvent.click(screen.getByRole("button", { name: "Columnas: 1 oculta" }))
        expect(screen.getByRole("checkbox", { name: "Folio" })).toBeDisabled()
        await userEvent.click(screen.getByRole("checkbox", { name: "Cliente" }))
        expect(onColumnToggle).toHaveBeenCalledWith("customer", true)
    })

    it("sin columnas ocultables no se muestra", () => {
        const { container } = render(<ColumnsMenu columns={[]} onColumnToggle={vi.fn()} />)
        expect(container).toBeEmptyDOMElement()
    })
})
