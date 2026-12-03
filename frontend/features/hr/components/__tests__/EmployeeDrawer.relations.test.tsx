import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Employee } from "@/types/hr"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { EmployeeDrawer } from "../EmployeeDrawer"

const wrap = (ui: React.ReactElement) => <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/hr/employees", useSearchParams: () => new URLSearchParams() }))

vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({ open: vi.fn(), go: vi.fn() }) }))

const m = vi.hoisted(() => ({ relationsCalls: [] as unknown[][] }))

vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    DocumentRelationsTab: ({ label, id }: { label: string; id: number }) => <div data-testid="relations-tab">{label}#{id}</div>,
    useDocumentRelations: (...args: unknown[]) => (m.relationsCalls.push(args), { data: { relations: [1, 2, 3] } }),
}))
vi.mock("@/features/comments", async (importOriginal) => ({ ...await importOriginal<typeof import("@/features/comments")>(), EntitySidebar: () => null }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: () => true }) }))
vi.mock("../../hooks/useEmployees", () => ({
    useEmployeeFormDeps: () => ({ employeeFormDeps: { afps: [], concepts: [] }, isLoading: false, isError: false }),
}))
vi.mock("../../hooks/useEmployeeMutations", () => ({
    useEmployeeMutations: () => ({ saveEmployee: vi.fn(), isSaving: false }),
}))
vi.mock("../EmployeeMovementsHistory", () => ({ EmployeeMovementsHistory: ({ employeeId }: { employeeId: number }) => <div data-testid="movements-tab">hist#{employeeId}</div> }))
vi.mock("@/components/providers", async (importOriginal) => ({ ...await importOriginal<typeof import("@/components/providers")>(), useGlobalModals: () => ({ openEntity: vi.fn() }), useGlobalModalActions: () => ({ openEntity: vi.fn() }) }))
vi.mock("../../hooks/useEmployeeRecordActions", () => ({ useEmployeeRecordActions: () => ({ ctx: { onEdit: vi.fn(), onArchive: vi.fn() }, dialogs: null }) }))
vi.mock("../../hooks/useEmployeeMovementHistory", () => ({ useEmployeeMovementHistory: () => ({ movements: [{ balance: 10 }, { balance: 0 }, { balance: "5" }] }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-11-23" }) }))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: () => null }))

const employee = {
    id: 5, code: "1", display_id: "EMP-1", contact: 1, contact_detail: { name: "Ana Pérez" },
    position: "", department: "", start_date: null, end_date: null, is_active: true,
    contract_type: "INDEFINIDO", base_salary: "500000", afp: null, salud_type: "FONASA",
    isapre_amount_uf: "0", jornada_type: "ORDINARIA_22", jornada_hours: "44", trabajo_pesado: false,
    trabajo_agricola: false, gratificacion: true, dias_pactados: 30, asignacion_familiar: "D",
    cargas_familiares: 0, concept_amounts: [],
} as unknown as Employee

beforeEach(() => { m.relationsCalls = [] })

describe("EmployeeDrawer — pestaña Relaciones", () => {
    it("shows a Relaciones tab with the relations count and opens it", async () => {
        render(wrap(<EmployeeDrawer open onOpenChange={vi.fn()} employee={employee} onSaved={vi.fn()} />))
        const tab = screen.getByRole("tab", { name: /Relaciones/ })
        expect(tab).toHaveTextContent("3")
        await userEvent.click(tab)
        expect(tab).toHaveAttribute("aria-selected", "true")
    })

    it("asks for the same recent window the tab uses (one shared request)", () => {
        render(wrap(<EmployeeDrawer open onOpenChange={vi.fn()} employee={employee} onSaved={vi.fn()} />))
        expect(m.relationsCalls).toContainEqual(["hr.employee", 5, { window: "recent" }])
    })

    it("has no Relaciones tab when creating a new employee", () => {
        render(wrap(<EmployeeDrawer open onOpenChange={vi.fn()} employee={null} onSaved={vi.fn()} />))
        expect(screen.queryByRole("tab", { name: /Relaciones/ })).not.toBeInTheDocument()
        expect(m.relationsCalls.every(([, id]) => id === null)).toBe(true)
    })

    it("shows a Movimientos tab (badge = movements with pending balance) that stays clickable in view mode", async () => {
        render(wrap(<EmployeeDrawer open onOpenChange={vi.fn()} employee={employee} onSaved={vi.fn()} />))
        const tab = screen.getByRole("tab", { name: /Movimientos/ })
        expect(tab).toHaveTextContent("2")
        await userEvent.click(tab)
        expect(screen.getByTestId("movements-tab")).toHaveTextContent("hist#5")
    })

    it("has no Movimientos tab when creating a new employee", () => {
        render(wrap(<EmployeeDrawer open onOpenChange={vi.fn()} employee={null} onSaved={vi.fn()} />))
        expect(screen.queryByRole("tab", { name: /Movimientos/ })).not.toBeInTheDocument()
    })
})
