import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect } from "vitest"

import { FROZEN_FIELD_HINT } from "@/lib/edit-policy"
import { UoMDrawer } from "../UoMDrawer"

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "uom" }))
vi.mock("@/features/inventory/hooks/useUoMs", () => ({
    useUoMs: () => ({ categories: [{ id: 1, name: "Peso" }], isLoading: false, saveUoM: vi.fn(), archiveUoM: vi.fn(), isSaving: false, refetch: vi.fn() }),
}))
vi.mock("@/features/inventory/hooks/useUoMMutations", () => ({ useUoMMutations: () => ({ archiveUoM: vi.fn(), archiveUoMCategory: vi.fn() }) }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))

const kilo = { id: 9, name: "Kilogramo", category: 1, uom_type: "BIGGER" as const, ratio: "1000", frozen_fields: ["ratio", "category", "uom_type"] }

describe("UoMDrawer sobre EntityDrawer (ADR-0170)", () => {
    it("campos congelados: nombre editable, ratio deshabilitado con su hint", () => {
        render(<UoMDrawer open onOpenChange={vi.fn()} initialData={kilo} />)
        expect(screen.getByPlaceholderText("Ej: Kilogramo, Metro, Litro")).toBeEnabled()
        expect(document.querySelector<HTMLInputElement>("input[name=ratio]")).toBeDisabled()
        expect(screen.getByText(FROZEN_FIELD_HINT)).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
    })

    it("creación: pie «Crear Unidad de Medida»", () => {
        render(<UoMDrawer open onOpenChange={vi.fn()} />)
        expect(screen.getByRole("button", { name: "Crear Unidad de Medida" })).toBeInTheDocument()
    })

    it("el subtítulo sale del registry, no del texto fijo anterior", () => {
        render(<UoMDrawer open onOpenChange={vi.fn()} initialData={kilo} />)
        expect(screen.queryByText("Modifique los parámetros de conversión y consulte el historial.")).toBeNull()
    })

    it("detalle pendiente: submit deshabilitado", () => {
        render(<UoMDrawer open onOpenChange={vi.fn()} initialData={kilo} recordPending />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeDisabled()
    })

    it("el ⋮ ofrece Archivar, igual que la fila", () => {
        render(<UoMDrawer open onOpenChange={vi.fn()} initialData={{ ...kilo, is_active: true }} />)
        fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("categoría fijada por el selector: precargada y no editable", () => {
        render(<UoMDrawer open onOpenChange={vi.fn()} lockedCategoryId={1} />)
        const category = screen.getByText("Peso").closest("button")
        expect(category).toBeDisabled()
    })

    it("guardar no envía el formulario que contiene al selector", async () => {
        const outerSubmit = vi.fn()
        render(<form onSubmit={outerSubmit}><UoMDrawer open onOpenChange={vi.fn()} /></form>)
        fireEvent.submit(document.querySelector("#uom-form")!)
        expect(await screen.findByText("El nombre es requerido")).toBeInTheDocument()
        expect(outerSubmit).not.toHaveBeenCalled()
    })
})
