import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { vi, describe, it, expect, beforeEach } from "vitest"
import type { Employee } from "@/types/hr"
import { EmployeeDrawer } from "../EmployeeDrawer"

const m = vi.hoisted(() => ({
    can: vi.fn<(permission: string) => boolean>(() => true),
    saveEmployee: vi.fn(async () => undefined),
}))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ can: m.can }) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }), usePathname: () => "/hr/employees", useSearchParams: () => new URLSearchParams() }))
vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({ open: vi.fn(), go: vi.fn() }) }))
vi.mock("@/features/comments", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/comments")>(),
    EntitySidebar: ({ entityType }: { entityType: string }) => <div data-testid="rail">{entityType}</div>,
}))
vi.mock("@/features/documents", async (importOriginal) => ({
    ...await importOriginal<typeof import("@/features/documents")>(),
    useDocumentRelations: () => ({ data: undefined }),
}))
vi.mock("../../hooks/useEmployees", () => ({
    useEmployeeFormDeps: () => ({ employeeFormDeps: { afps: [], concepts: [] }, isLoading: false, isError: false }),
}))
vi.mock("../../hooks/useEmployeeMutations", () => ({ useEmployeeMutations: () => ({ saveEmployee: m.saveEmployee, isSaving: false }) }))
vi.mock("../../hooks/useEmployeeRecordActions", () => ({ useEmployeeRecordActions: () => ({ ctx: { onEdit: vi.fn(), onArchive: vi.fn() }, dialogs: null }) }))
vi.mock("../../hooks/useEmployeeMovementHistory", () => ({ useEmployeeMovementHistory: () => ({ movements: [] }) }))
vi.mock("../EmployeeMovementsHistory", () => ({ EmployeeMovementsHistory: () => null }))
vi.mock("@/components/providers", async (importOriginal) => ({ ...await importOriginal<typeof import("@/components/providers")>(), useGlobalModals: () => ({ openEntity: vi.fn() }) }))
vi.mock("@/hooks/useServerDate", () => ({ useServerDate: () => ({ dateString: "2026-12-01" }) }))
vi.mock("@/components/selectors/AdvancedContactSelector", () => ({ AdvancedContactSelector: () => null }))

const employee = {
    id: 5, display_id: "EMP-1", contact: 1, contact_detail: { name: "Ana Pérez" },
    position: "Cajera", department: "", start_date: "2024-03-01", end_date: null, is_active: true,
    contract_type: "INDEFINIDO", base_salary: "500000", afp: 3, salud_type: "FONASA",
    isapre_amount_uf: "0", jornada_type: "ORDINARIA_22", jornada_hours: "44", trabajo_pesado: false,
    trabajo_agricola: false, gratificacion: true, dias_pactados: 30, asignacion_familiar: "D",
    cargas_familiares: 0, concept_amounts: [],
} as unknown as Employee

const setup = (props: Partial<React.ComponentProps<typeof EmployeeDrawer>> = {}) =>
    render(<QueryClientProvider client={new QueryClient()}><EmployeeDrawer open onOpenChange={vi.fn()} employee={employee} onSaved={vi.fn()} {...props} /></QueryClientProvider>)
const openMenu = () => fireEvent.pointerDown(screen.getByRole("button", { name: "Acciones" }), { button: 0, ctrlKey: false })

describe("EmployeeDrawer sobre EntityDrawer master (ADR-0170)", () => {
    beforeEach(() => { m.can.mockReset(); m.can.mockReturnValue(true); m.saveEmployee.mockClear() })

    it("creación: pie «Confirmar Contratación» y formulario plano sin pestañas", () => {
        setup({ employee: null })
        expect(screen.getByRole("button", { name: "Confirmar Contratación" })).toBeInTheDocument()
        expect(screen.queryByRole("tab")).toBeNull()
        expect(screen.getByText("Contratación")).toBeInTheDocument()
        expect(screen.getByText("Haberes Específicos")).toBeInTheDocument()
    })

    it("con registro: pestaña Ficha con las 4 secciones, «Actualizar Registro», riel y ⋮ con Archivar", () => {
        setup()
        expect(screen.getByRole("tab", { name: /Ficha/ })).toBeInTheDocument()
        expect(screen.getByText("Contratación")).toBeInTheDocument()
        expect(screen.getByText("Detalles de Jornada")).toBeInTheDocument()
        expect(screen.getByText("Previsión y Salud")).toBeInTheDocument()
        expect(screen.getByText("Haberes Específicos")).toBeInTheDocument()
        expect(screen.getByRole("button", { name: "Actualizar Registro" })).toBeInTheDocument()
        expect(screen.getAllByTestId("rail")[0]).toHaveTextContent("employee")
        openMenu()
        expect(screen.getByRole("menuitem", { name: "Archivar" })).toBeInTheDocument()
    })

    it("sin permiso: aviso, campos deshabilitados y movimientos/relaciones navegables", () => {
        m.can.mockReturnValue(false)
        setup()
        expect(screen.getByText("No tienes permiso para editar empleado")).toBeInTheDocument()
        expect(screen.getByDisplayValue("Cajera")).toBeDisabled()
        expect(screen.getByRole("tab", { name: /Movimientos/ })).toBeEnabled()
        expect(screen.getByRole("tab", { name: /Relaciones/ })).toBeEnabled()
    })

    it("con el detalle pendiente el formulario está bloqueado y el ⋮ vacío", () => {
        setup({ recordPending: true })
        expect(screen.getByDisplayValue("Cajera")).toBeDisabled()
        expect(screen.queryByRole("button", { name: "Acciones" })).toBeNull()
    })

    it("guarda con el id y cierra", async () => {
        const onOpenChange = vi.fn()
        setup({ onOpenChange })
        fireEvent.click(screen.getByRole("button", { name: "Actualizar Registro" }))
        await waitFor(() => expect(m.saveEmployee).toHaveBeenCalledWith(expect.objectContaining({ id: 5 })))
        await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    })

    it("el sueldo base se puede editar y se envía", async () => {
        setup()
        fireEvent.change(screen.getByDisplayValue("500000"), { target: { value: "650000" } })
        fireEvent.click(screen.getByRole("button", { name: "Actualizar Registro" }))
        await waitFor(() => expect(m.saveEmployee).toHaveBeenCalled())
        expect(m.saveEmployee.mock.calls[0]).toMatchObject([{ payload: { base_salary: 650000 } }])
    })

    it("sin fecha de ingreso no guarda y lo dice", async () => {
        setup({ employee: { ...employee, start_date: null } })
        fireEvent.click(screen.getByRole("button", { name: "Actualizar Registro" }))
        expect(await screen.findByText("Fecha de ingreso requerida")).toBeInTheDocument()
        expect(m.saveEmployee).not.toHaveBeenCalled()
    })

    it("con un drawer de creación cerrado montado, guardar un registro usa el formulario del registro", async () => {
        render(
            <QueryClientProvider client={new QueryClient()}>
                <EmployeeDrawer open={false} onOpenChange={vi.fn()} employee={null} onSaved={vi.fn()} />
                <EmployeeDrawer open onOpenChange={vi.fn()} employee={employee} onSaved={vi.fn()} />
            </QueryClientProvider>,
        )
        fireEvent.click(screen.getByRole("button", { name: "Actualizar Registro" }))
        await waitFor(() => expect(m.saveEmployee).toHaveBeenCalledWith(expect.objectContaining({ id: 5 })))
    })
})
