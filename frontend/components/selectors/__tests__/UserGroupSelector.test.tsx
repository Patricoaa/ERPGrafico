import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"

vi.mock("@/features/users/hooks/useUserSearch", () => ({
    useUserSearch: () => ({ users: [], loading: false }),
    useSingleUser: (id: unknown) => ({ user: id ? { id: 1, username: "mgonzalez", email: "maria.gonzalez.perez@graficadelsur.cl" } : null }),
}))
vi.mock("@/features/users/hooks/useGroupSearch", () => ({
    useGroupSearch: () => ({ groups: [], loading: false }),
    useSingleGroup: () => ({ group: null }),
}))

import { GroupSelector } from "../GroupSelector"
import { UserSelector } from "../UserSelector"

describe("selectores inline de usuario y grupo", () => {
    it("UserSelector toma su nombre accesible de ariaLabel", () => {
        render(<UserSelector variant="inline" ariaLabel="Responsable" value={null} onChange={vi.fn()} />)
        expect(screen.getByRole("combobox", { name: "Responsable" })).toBeInTheDocument()
    })

    it("GroupSelector toma su nombre accesible de ariaLabel", () => {
        render(<GroupSelector variant="inline" ariaLabel="Responsable" value={null} onChange={vi.fn()} />)
        expect(screen.getByRole("combobox", { name: "Responsable" })).toBeInTheDocument()
    })

    it("un correo largo cede espacio antes que el nombre", async () => {
        render(<UserSelector variant="inline" ariaLabel="Responsable" value={1} onChange={vi.fn()} />)
        const email = await screen.findByText("maria.gonzalez.perez@graficadelsur.cl")
        expect(email).toHaveClass("min-w-0", "truncate", "shrink-[100]")
        expect(email).not.toHaveClass("shrink-0")
    })
})
