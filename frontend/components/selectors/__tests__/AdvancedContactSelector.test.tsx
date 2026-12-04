import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

const contact = vi.hoisted(() => ({ id: 7, name: "Gráfica SpA", tax_id: "76.543.210-8", contact_type: "COMPANY" }))

vi.mock("@/features/contacts/hooks/useContactSearch", () => ({
    useContactSearch: () => ({ contacts: [], loading: false }),
    useSingleContact: (id: unknown) => ({ contact: id ? contact : null }),
}))

// jsdom no trae matchMedia y el buscador del popover lo consulta.
vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))

import { AdvancedContactSelector } from "../AdvancedContactSelector"

describe("AdvancedContactSelector", () => {
    it("nombra el disparador inline con ariaLabel", () => {
        render(<AdvancedContactSelector variant="inline" ariaLabel="Contacto vinculado" value={null} onChange={vi.fn()} />)
        expect(screen.getByRole("combobox", { name: "Contacto vinculado" })).toBeInTheDocument()
    })

    it("clearable permite quitar la selección", async () => {
        const onChange = vi.fn()
        render(<AdvancedContactSelector variant="inline" ariaLabel="Contacto" clearable value={7} onChange={onChange} />)
        await userEvent.click(screen.getByRole("combobox", { name: "Contacto" }))
        await userEvent.click(screen.getByRole("button", { name: "Quitar selección" }))
        expect(onChange).toHaveBeenCalledWith(null)
    })

    it("sin clearable no ofrece quitar la selección", async () => {
        render(<AdvancedContactSelector variant="inline" ariaLabel="Contacto" value={7} onChange={vi.fn()} />)
        await userEvent.click(screen.getByRole("combobox", { name: "Contacto" }))
        expect(screen.queryByRole("button", { name: "Quitar selección" })).toBeNull()
    })
})
