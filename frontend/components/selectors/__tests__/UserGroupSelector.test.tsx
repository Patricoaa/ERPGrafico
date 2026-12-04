import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"

vi.mock("@/features/users/hooks/useUserSearch", () => ({
    useUserSearch: () => ({ users: [], loading: false }),
    useSingleUser: () => ({ user: null }),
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
})
