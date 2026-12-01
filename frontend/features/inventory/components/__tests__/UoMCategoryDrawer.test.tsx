import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { UoMCategoryDrawer } from "../UoMCategoryDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "uom_category" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("../../hooks/useUoMMutations", () => ({ useUoMMutations: () => ({ saveUoMCategory: vi.fn() }) }))
vi.mock("../../hooks/useUoMs", () => ({ useUoMs: () => ({ archiveUoMCategory: vi.fn() }) }))

const peso = { id: 2, name: "Peso", is_active: true }
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("UoMCategoryDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nueva Categoría de Medida» y pie «Crear Categoría de Medida»", () => {
        render(<UoMCategoryDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nueva Categoría de Medida")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Categoría de Medida" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Archivar, igual que la fila", () => {
        render(<UoMCategoryDrawer open onOpenChange={vi.fn()} initialData={peso} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<UoMCategoryDrawer open onOpenChange={vi.fn()} initialData={peso} />)
        expect(screen.getByText("No tienes permiso para editar categoría de medida")).toBeInTheDocument()
        expect(screen.getByPlaceholderText("Ej: Peso, Volumen, Unidades")).toBeDisabled()
    })
})
