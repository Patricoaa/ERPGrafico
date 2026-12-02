import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { EmployeeMovement } from "@/types/hr"
import { EmployeeMovementDrawer } from "../EmployeeMovementDrawer"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    relationsCalls: [] as unknown[][], create: vi.fn(), preview: vi.fn(),
    // objeto estable: un mock nuevo en cada render re-dispara los efectos
    output: { preview: () => {}, download: () => {}, print: () => {}, isLoading: false, previewState: {} },
}))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div data-testid="relations-tab">{label}#{id}</div>,
    useDocumentRelations: (...args: unknown[]) => (m.relationsCalls.push(args), { data: { relations: [1, 2, 3] } }),
    useDocumentOutput: () => m.output,
    DocumentPreviewModal: () => null,
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("@/features/comments", () => ({ EntitySidebar: () => null, auditTypeForLabel: () => "employeemovement" }))
vi.mock("@/components/providers", () => ({ useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/features/hr/hooks/useEmployees", () => ({ useEmployees: () => ({ employees: [] }) }))
vi.mock("../../hooks/useEmployeeMovementMutations", () => ({
    useEmployeeMovementMutations: () => ({ createMovement: m.create, isSaving: false, previewSchedule: m.preview, isPreviewing: false }),
}))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-11-23" }) }))
vi.mock("@/components/shared", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/components/shared")>(),
    PeriodValidationDateInput: () => null,
    LabeledSelect: ({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) => (
        <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="" />
            {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
    ),
}))

/** LabeledInput es un fieldset con legend: el campo se ubica por el grupo con ese nombre. */
const numberField = (name: RegExp) => within(screen.getByRole("group", { name })).getByRole("textbox")

const posted = {
    id: 9, display_id: "MOV-9", employee: 5, employee_name: "Ana Pérez", kind: "ADVANCE", amount: "50000", date: "2026-09-10",
    notes: "Nota", status: "POSTED", is_editable: false, installments: [], allocations: [],
    edit_lock: { locked: true, code: "posted", reason: "El movimiento ya fue contabilizado.", mutable_fields: ["notes"], deletable: true, delete_reason: null },
} as unknown as EmployeeMovement

const employees = [{ id: 5, display_id: "EMP-5", is_active: true, contact_detail: { name: "Ana Pérez" } } as never]

beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.relationsCalls = []; m.create.mockReset(); m.preview.mockReset() })

describe("EmployeeMovementDrawer", () => {
    it("creates an advance with kind ADVANCE", async () => {
        const onSaved = vi.fn()
        render(<EmployeeMovementDrawer open onOpenChange={vi.fn()} movement={null} employees={employees} onSaved={onSaved} />)
        await userEvent.selectOptions(screen.getByLabelText("Empleado"), "5")
        await userEvent.type(numberField(/Monto/), "50000")
        await userEvent.click(screen.getByRole("button", { name: /^Crear/ }))
        await waitFor(() => expect(onSaved).toHaveBeenCalled())
        expect(onSaved.mock.calls[0][0]).toMatchObject({ kind: "ADVANCE", employee: 5, amount: "50000" })
    })

    it("shows loan fields and the schedule preview when the type is Préstamo", async () => {
        m.preview.mockResolvedValue([{ number: 1, year: 2026, month: 12, principal: 97529, interest: 6000, amount: 103529 }])
        render(<EmployeeMovementDrawer open onOpenChange={vi.fn()} movement={null} employees={employees} onSaved={vi.fn()} />)
        expect(screen.queryByRole("group", { name: /Tasa/ })).not.toBeInTheDocument()
        await userEvent.selectOptions(screen.getByLabelText("Tipo"), "LOAN")
        expect(numberField(/Tasa/)).toBeInTheDocument()
        await userEvent.type(numberField(/Monto/), "600000")
        await userEvent.type(numberField(/Tasa/), "1")
        await userEvent.click(screen.getByRole("button", { name: /Calcular cuotas/ }))
        await waitFor(() => expect(m.preview).toHaveBeenCalledWith(expect.objectContaining({ amount: 600000, rate: "0.01", rate_period: "MONTHLY" })))
        expect(await screen.findByText(/103\.529/)).toBeInTheDocument()
    })

    it("creation: no tabs, no relations query and the create footer", () => {
        render(<EmployeeMovementDrawer open onOpenChange={vi.fn()} movement={null} employees={employees} onSaved={vi.fn()} />)
        expect(screen.queryByRole("tab", { name: /Relaciones/ })).not.toBeInTheDocument()
        expect(m.relationsCalls.every(([, id]) => id === null)).toBe(true)
        expect(screen.getByRole("button", { name: /^Crear/ })).toBeEnabled()
    })

    it("posted movement: lock notice, only the notes stay editable, Relaciones usable", async () => {
        render(<EmployeeMovementDrawer open onOpenChange={vi.fn()} movement={posted} employees={employees} onSaved={vi.fn()} />)
        expect(m.relationsCalls).toContainEqual(["hr.employeemovement", 9, { window: "recent" }])
        expect(screen.getByText("El movimiento ya fue contabilizado.")).toBeInTheDocument()
        expect(numberField(/Monto/)).toBeDisabled()
        expect(screen.getByDisplayValue("Nota")).toBeEnabled()
        const tab = screen.getByRole("tab", { name: /Relaciones/ })
        expect(tab).toHaveTextContent("3")
        await userEvent.click(tab)
        expect(screen.getByTestId("relations-tab")).toHaveTextContent("hr.employeemovement#9")
    })

    it("without change permission: notice and a read-only form, Relaciones still navigable", () => {
        m.can.mockReturnValue(false)
        render(<EmployeeMovementDrawer open onOpenChange={vi.fn()} movement={{ ...posted, edit_lock: undefined, is_editable: true } as unknown as EmployeeMovement} employees={employees} onSaved={vi.fn()} />)
        expect(screen.getByText("No tienes permiso para editar movimiento con empleado")).toBeInTheDocument()
        expect(numberField(/Monto/)).toBeDisabled()
        expect(screen.getByRole("tab", { name: /Relaciones/ })).toBeEnabled()
    })
})
