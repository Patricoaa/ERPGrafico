import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { CategoryDrawer } from "../CategoryDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "category" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/components/selectors", () => ({ AccountSelector: () => null, CategorySelector: () => null }))
vi.mock("../../hooks/useCategoryMutations", () => ({ useCategoryMutations: () => ({ saveCategory: vi.fn() }) }))
vi.mock("../../hooks/useCategories", () => ({ useCategories: () => ({ archiveCategory: vi.fn() }) }))

const insumos = { id: 3, name: "Insumos", prefix: "INS", icon: "Package", parent: null, is_active: true }
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("CategoryDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nueva Categoría» y pie «Crear Categoría»", () => {
        render(<CategoryDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nueva Categoría")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Categoría" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Archivar, igual que la fila", () => {
        render(<CategoryDrawer open onOpenChange={vi.fn()} initialData={insumos} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<CategoryDrawer open onOpenChange={vi.fn()} initialData={insumos} />)
        expect(screen.getByText("No tienes permiso para editar categoría")).toBeInTheDocument()
        expect(screen.getByPlaceholderText("Ej: Insumos de Impresión")).toBeDisabled()
    })
})
