import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Absence } from "@/types/hr"
import { AbsenceDrawer } from "../AbsenceDrawer"

const m = vi.hoisted(() => ({ relationsCalls: [] as unknown[][], can: vi.fn<(permission: string) => boolean>(() => true) }))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div data-testid="relations-tab">{label}#{id}</div>,
    useDocumentRelations: (...args: unknown[]) => (m.relationsCalls.push(args), { data: { relations: [1, 2, 3] } }),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "absence" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/features/hr/hooks/useEmployees", () => ({ useEmployees: () => ({ employees: [] }) }))
vi.mock("../../hooks/useAbsenceMutations", () => ({ useAbsenceMutations: () => ({ saveAbsence: vi.fn(), deleteAbsence: vi.fn(), isSaving: false }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-11-23" }) }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/shared")>(),
    PeriodValidationDateInput: () => null,
}))

const record: Absence = {
    id: 9, employee: 5, employee_name: "Ana Pérez", absence_type: "AUSENTISMO", absence_type_display: "Ausentismo",
    start_date: "2026-09-02", end_date: "2026-09-03", days: 2, notes: "Control médico", created_at: "", updated_at: "",
}
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

beforeEach(() => { m.relationsCalls = []; m.can.mockReset(); m.can.mockReturnValue(true) })

describe("AbsenceDrawer sobre EntityDrawer (ADR-0170)", () => {
    it("creación: «Nueva Inasistencia» y pie «Crear Inasistencia», sin pestañas ni consulta de relaciones", () => {
        render(<AbsenceDrawer open onOpenChange={vi.fn()} absence={null} />)
        expect(screen.getByText("Nueva Inasistencia")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Crear Inasistencia" })).toBeInTheDocument()
        expect(screen.queryByRole("tab", { name: /Relaciones/ })).not.toBeInTheDocument()
        expect(m.relationsCalls.every(([, id]) => id === null)).toBe(true)
    })

    it("con registro: «Guardar cambios», ⋮ con Eliminar y pestañas Datos/Relaciones", async () => {
        render(<AbsenceDrawer open onOpenChange={vi.fn()} absence={record} />)
        expect(screen.getByRole("button", { name: "Guardar cambios" })).toBeEnabled()
        expect(screen.getByRole("tab", { name: /Datos/ })).toBeInTheDocument()
        const tab = screen.getByRole("tab", { name: /Relaciones/ })
        expect(tab).toHaveTextContent("3")
        expect(m.relationsCalls).toContainEqual(["hr.absence", 9, { window: "recent" }])
        await userEvent.click(tab)
        expect(screen.getByTestId("relations-tab")).toHaveTextContent("hr.absence#9")
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Eliminar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso, Datos deshabilitado y Relaciones navegable", async () => {
        m.can.mockReturnValue(false)
        render(<AbsenceDrawer open onOpenChange={vi.fn()} absence={record} />)
        expect(screen.getByText("No tienes permiso para editar inasistencia")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Control médico")).toBeDisabled()
        const tab = screen.getByRole("tab", { name: /Relaciones/ })
        expect(tab).not.toBeDisabled()
        await userEvent.click(tab)
        expect(screen.getByTestId("relations-tab")).toBeInTheDocument()
    })

    it("en la pestaña Relaciones el formulario sigue montado: «Guardar cambios» lo envía", async () => {
        render(<AbsenceDrawer open onOpenChange={vi.fn()} absence={record} />)
        await userEvent.click(screen.getByRole("tab", { name: /Relaciones/ }))
        expect(document.getElementById("absence-form")).not.toBeNull()
    })
})
