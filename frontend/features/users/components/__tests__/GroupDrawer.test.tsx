import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { GroupDrawer } from "../GroupDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "group" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("../RoleCompositionEditor", () => ({ RoleCompositionEditor: () => null }))
vi.mock("../../hooks/useGroupMutations", () => ({ useGroupMutations: () => ({ saveGroup: vi.fn(), deleteGroup: vi.fn() }) }))

const role = { id: 4, name: "Bodega", kind: "ROLE" as const }
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("GroupDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nuevo Grupo» y pie «Crear Grupo»", () => {
        render(<GroupDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nuevo Grupo")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Grupo" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Composición y Eliminar, igual que la fila", () => {
        render(<GroupDrawer open onOpenChange={vi.fn()} initialData={role} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Composición" })).toBeInTheDocument()
        expect(screen.getByRole("menuitem", { name: "Eliminar" })).toBeInTheDocument()
    })

    it("sin permiso (auth.change_group): aviso, campos deshabilitados y Eliminar deshabilitado", () => {
        m.can.mockImplementation((p) => p !== "auth.change_group" && p !== "auth.delete_group")
        render(<GroupDrawer open onOpenChange={vi.fn()} initialData={role} />)
        expect(screen.getByText("No tienes permiso para editar grupo")).toBeInTheDocument()
        expect(screen.getByPlaceholderText("Ej: Bodega, Ventas...")).toBeDisabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: /Eliminar/ })).toHaveAttribute("aria-disabled", "true")
    })
})
