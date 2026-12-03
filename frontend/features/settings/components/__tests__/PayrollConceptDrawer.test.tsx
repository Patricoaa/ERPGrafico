import { fireEvent, render, screen } from "@testing-library/react"
import { vi, describe, it, expect, beforeEach } from "vitest"
import { PayrollConceptDrawer } from "../PayrollConceptDrawer"
import type { PayrollConcept } from "@/types/hr"

const m = vi.hoisted(() => ({ can: vi.fn<(permission: string) => boolean>(() => true) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => null }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/components/selectors/AccountSelector", () => ({ AccountSelector: () => null }))
vi.mock("@/features/hr", () => ({
    FormulaBuilder: () => null,
    useHrSettings: () => ({ createConcept: vi.fn(), updateConcept: vi.fn(), deleteConcept: vi.fn() }),
}))

const bono = {
    id: 9, name: "Bono colación", category: "HABER_NO_IMPONIBLE", category_display: "Haber No Imponible", account: 12, formula_type: "FIXED", formula_type_display: "Monto Fijo",
    formula: "", default_amount: "0", is_system: false, frozen_fields: ["category"],
} satisfies PayrollConcept
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("PayrollConceptDrawer sobre EntityDrawer (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true) })

    it("creación: «Nuevo Concepto de Nómina» y pie «Crear Concepto de Nómina»", () => {
        render(<PayrollConceptDrawer open onOpenChange={vi.fn()} concept={null} />)
        expect(screen.getByText("Nuevo Concepto de Nómina")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Concepto de Nómina" })).toBeInTheDocument()
    })

    it("con registro: «Guardar cambios» y el ⋮ ofrece Eliminar, igual que la fila", () => {
        render(<PayrollConceptDrawer open onOpenChange={vi.fn()} concept={bono} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Eliminar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso y campos deshabilitados", () => {
        m.can.mockReturnValue(false)
        render(<PayrollConceptDrawer open onOpenChange={vi.fn()} concept={bono} />)
        expect(screen.getByText("No tienes permiso para editar concepto de nómina")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Bono colación")).toBeDisabled()
    })
})
