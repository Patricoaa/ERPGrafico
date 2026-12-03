import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { AttributeDrawer } from "../AttributeDrawer"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: ({ entityType }: { entityType: string }) => <div data-testid="rail">{entityType}</div>,
}))
vi.mock("@/features/inventory/hooks/useAttributeMutations", () => ({ useAttributeMutations: () => ({ archiveAttribute: vi.fn() }) }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/hooks/useSuggestions", () => ({ useSuggestions: () => ({ suggestions: [], isLoading: false }) }))
vi.mock("@/features/inventory/hooks/useAttributes", () => ({
    useAttributes: () => ({ saveAttribute: vi.fn(), createAttributeValue: vi.fn(), archiveAttribute: vi.fn(), isSaving: false }),
}))

const color = { id: 7, name: "Color", values: [{ id: 1, attribute: 7, value: "Rojo", code: "R", extra_price: 0 }], is_active: true }
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("AttributeDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nuevo Atributo» y pie «Crear Atributo»", () => {
        render(<AttributeDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByText("Nuevo Atributo")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Atributo" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Archivar, igual que la fila", () => {
        render(<AttributeDrawer open onOpenChange={vi.fn()} initialData={color} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("con registro muestra el riel de comentarios e historial del atributo", () => {
        render(<AttributeDrawer open onOpenChange={vi.fn()} initialData={color} />)
        expect(screen.getByTestId("rail")).toHaveTextContent("attribute")
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<AttributeDrawer open onOpenChange={vi.fn()} initialData={color} />)
        expect(screen.getByText("No tienes permiso para editar atributo")).toBeInTheDocument()
        expect(screen.getByPlaceholderText("Ej: Color, Talla")).toBeDisabled()
    })
})
