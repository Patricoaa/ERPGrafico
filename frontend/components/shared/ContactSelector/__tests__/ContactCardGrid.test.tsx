import { render, screen } from "@testing-library/react"
import { expect, it, vi } from "vitest"
import { ContactCardGrid } from "../ContactCardGrid"

const contact = (id: number, name: string) => ({ id, name, tax_id: "", contact_type: "COMPANY" })

vi.mock("@/hooks/useDeviceContext", () => ({ useDeviceContext: () => ({ isTouchPOS: false }) }))
vi.mock("@/hooks/useContactSearch", () => ({
    useContactSearch: () => ({ contacts: [contact(1, "Papelera"), contact(2, "Tintas")], loading: false }),
    useSingleContact: (id: string | null) => ({ contact: id === "42" ? contact(42, "Arrendador") : id ? contact(1, "Papelera") : null }),
}))

it("shows the selected contact first when the search page does not include it", () => {
    render(<ContactCardGrid selectedId="42" onSelect={vi.fn()} />)
    const cards = screen.getAllByRole("radio")
    expect(cards).toHaveLength(3)
    expect(cards[0]).toHaveTextContent("Arrendador")
    expect(cards[0]).toBeChecked()
})

it("does not repeat a selected contact that is already listed", () => {
    render(<ContactCardGrid selectedId="1" onSelect={vi.fn()} />)
    expect(screen.getAllByRole("radio")).toHaveLength(2)
})
