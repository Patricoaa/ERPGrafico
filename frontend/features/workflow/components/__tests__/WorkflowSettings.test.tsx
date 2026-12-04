import { beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { WorkflowRule } from "@/types/entities"

const mocks = vi.hoisted(() => ({
    rules: [] as unknown[],
    notificationRules: [] as unknown[],
    recurrentSettings: {} as Record<string, number>,
    updateAssignmentRule: vi.fn(),
    createAssignmentRule: vi.fn(),
    updateWorkflowSettings: vi.fn(),
    updateNotificationRule: vi.fn(),
    createNotificationRule: vi.fn(),
}))

vi.mock("../../hooks/useWorkflowQueries", () => ({
    workflowKeys: { rules: () => ["r"], notificationRules: () => ["n"], recurrentSettings: () => ["s"] },
    useWorkflowRulesQuery: () => ({ rules: mocks.rules, isLoading: false }),
    useNotificationRulesQuery: () => ({ notificationRules: mocks.notificationRules, isLoading: false }),
    useWorkflowRecurrentSettingsQuery: () => ({ recurrentSettings: mocks.recurrentSettings, isLoading: false }),
}))
vi.mock("../../hooks/useWorkflowMutations", () => ({
    useUpdateAssignmentRule: () => ({ updateAssignmentRule: mocks.updateAssignmentRule }),
    useCreateAssignmentRule: () => ({ createAssignmentRule: mocks.createAssignmentRule }),
    useUpdateWorkflowSettings: () => ({ updateWorkflowSettings: mocks.updateWorkflowSettings }),
    useUpdateNotificationRule: () => ({ updateNotificationRule: mocks.updateNotificationRule }),
    useCreateNotificationRule: () => ({ createNotificationRule: mocks.createNotificationRule }),
}))
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({}) }))
vi.mock("@/lib/invalidation", () => ({ invalidateCrossFeature: vi.fn() }))
vi.mock("../ApprovalPoliciesView", () => ({ ApprovalPoliciesView: () => null }))
// Los selectores tienen sus propias pruebas; aquí importa qué reciben y qué se guarda.
vi.mock("@/components/selectors/UserSelector", () => ({
    UserSelector: (p: { ariaLabel?: string; onChange: (v: number) => void }) => (
        <button type="button" aria-label={p.ariaLabel} onClick={() => p.onChange(3)}>usuario</button>
    ),
}))
vi.mock("@/components/selectors/GroupSelector", () => ({
    GroupSelector: (p: { ariaLabel?: string; onChange: (v: number) => void }) => (
        <button type="button" aria-label={p.ariaLabel} onClick={() => p.onChange(5)}>grupo</button>
    ),
}))

import { WorkflowSettings } from "../WorkflowSettings"

const STOCK = "Aprobación de Stock"
const userRule: WorkflowRule = { id: 1, task_type: "OT_MATERIAL_APPROVAL", assigned_user: 3, assigned_group: null }

const modeGroup = (label: string) => screen.getByLabelText(`Tipo de responsable: ${label}`)
const mode = (label: string, option: "Usuario" | "Grupo") => within(modeGroup(label)).getByRole("radio", { name: option })
const owner = (label: string) => screen.getByRole("button", { name: `Responsable: ${label}` })
const pause = () => new Promise((resolve) => setTimeout(resolve, 600))

beforeEach(() => {
    vi.clearAllMocks()
    mocks.rules = []
    mocks.notificationRules = []
    mocks.recurrentSettings = { f29_creation_day: 1, f29_payment_day: 12, period_close_day: 5, low_margin_threshold_percent: 10 }
})

describe("WorkflowSettings · asignaciones", () => {
    it("aprobaciones lista 7 filas en una sección", () => {
        render(<WorkflowSettings activeTab="approvals" />)
        expect(screen.getByRole("heading", { name: "Reglas de asignación" })).toBeInTheDocument()
        expect(screen.getAllByRole("listitem")).toHaveLength(7)
    })

    it("cambiar a grupo y elegirlo guarda sin usuario", async () => {
        mocks.rules = [userRule]
        render(<WorkflowSettings activeTab="approvals" />)
        await userEvent.click(mode(STOCK, "Grupo"))
        await userEvent.click(owner(STOCK))
        await waitFor(() => expect(mocks.updateAssignmentRule).toHaveBeenLastCalledWith({
            id: 1, data: { task_type: "OT_MATERIAL_APPROVAL", assigned_user: null, assigned_group: 5 },
        }))
    })

    it("pulsar la opción activa no cambia el modo", async () => {
        mocks.rules = [userRule]
        render(<WorkflowSettings activeTab="approvals" />)
        await userEvent.click(mode(STOCK, "Usuario"))
        expect(mode(STOCK, "Usuario")).toBeChecked()
        expect(owner(STOCK)).toHaveTextContent("usuario")
        await pause()
        expect(mocks.updateAssignmentRule).not.toHaveBeenCalled()
    })

    it("al volver la regla sin responsable conserva la opción elegida", async () => {
        mocks.rules = [{ id: 1, task_type: "OT_MATERIAL_APPROVAL", assigned_user: null, assigned_group: 5 }]
        const view = render(<WorkflowSettings activeTab="approvals" />)
        await userEvent.click(mode(STOCK, "Usuario"))
        await waitFor(() => expect(mocks.updateAssignmentRule).toHaveBeenCalled())
        mocks.rules = [{ id: 1, task_type: "OT_MATERIAL_APPROVAL", assigned_user: null, assigned_group: null }]
        view.rerender(<WorkflowSettings activeTab="approvals" />)
        expect(mode(STOCK, "Usuario")).toBeChecked()
    })

    it("sin regla previa crea una", async () => {
        render(<WorkflowSettings activeTab="approvals" />)
        await userEvent.click(owner(STOCK))
        await waitFor(() => expect(mocks.createAssignmentRule).toHaveBeenCalledWith({
            task_type: "OT_MATERIAL_APPROVAL", assigned_user: null, assigned_group: 5,
        }))
    })

    it("tareas separa HUB y recurrentes", () => {
        render(<WorkflowSettings activeTab="tasks" />)
        expect(screen.getByRole("heading", { name: "Tareas por etapa (HUB)" })).toBeInTheDocument()
        expect(screen.getByRole("heading", { name: "Tareas recurrentes mensuales" })).toBeInTheDocument()
        expect(screen.getAllByRole("listitem")).toHaveLength(8)
        expect(screen.getAllByRole("spinbutton", { name: /^Día de generación: / })).toHaveLength(3)
    })

    it("día válido se guarda, fuera de rango no", async () => {
        render(<WorkflowSettings activeTab="tasks" />)
        const day = screen.getByRole("spinbutton", { name: "Día de generación: Creación F29" })
        await userEvent.tripleClick(day)
        await userEvent.keyboard("15")
        await waitFor(() => expect(mocks.updateWorkflowSettings).toHaveBeenLastCalledWith({ f29_creation_day: 15 }))
        mocks.updateWorkflowSettings.mockClear()
        await userEvent.tripleClick(day)
        await userEvent.keyboard("40")
        await pause()
        expect(mocks.updateWorkflowSettings).not.toHaveBeenCalled()
        await userEvent.clear(day)
        await pause()
        expect(mocks.updateWorkflowSettings).not.toHaveBeenCalled()
    })
})


describe("WorkflowSettings · notificaciones", () => {
    const posRule = { id: 9, notification_type: "POS_CREDIT_APPROVAL", assigned_user: 3, assigned_group: null, notify_creator: true }

    it("muestra 5 filas en una sección", () => {
        render(<WorkflowSettings activeTab="notifications" />)
        expect(screen.getByRole("heading", { name: "Reglas de notificación" })).toBeInTheDocument()
        expect(screen.getAllByRole("listitem")).toHaveLength(5)
        expect(screen.getByRole("switch", { name: "Notificar al creador" })).toBeInTheDocument()
    })

    it("notificar al creador guarda con la regla POS", async () => {
        mocks.notificationRules = [posRule]
        render(<WorkflowSettings activeTab="notifications" />)
        await userEvent.click(screen.getByRole("switch", { name: "Notificar al creador" }))
        await waitFor(() => expect(mocks.updateNotificationRule).toHaveBeenCalledWith({
            id: 9,
            data: { notification_type: "POS_CREDIT_APPROVAL", assigned_user: 3, assigned_group: null, notify_creator: false },
        }))
    })

    it("notificaciones conserva Grupo al volver la regla sin responsable", async () => {
        const label = "Aprobaciones de Crédito (POS)"
        mocks.notificationRules = [posRule]
        const view = render(<WorkflowSettings activeTab="notifications" />)
        await userEvent.click(mode(label, "Grupo"))
        await waitFor(() => expect(mocks.updateNotificationRule).toHaveBeenCalled())
        mocks.notificationRules = [{ ...posRule, assigned_user: null }]
        view.rerender(<WorkflowSettings activeTab="notifications" />)
        expect(mode(label, "Grupo")).toBeChecked()
    })

    // DRF entrega el DecimalField como texto.
    const asServer = (value: string) => ({ ...mocks.recurrentSettings, low_margin_threshold_percent: value as unknown as number })

    it("el eco del servidor no reescribe el umbral mientras se escribe", async () => {
        const view = render(<WorkflowSettings activeTab="notifications" />)
        const threshold = screen.getByRole("spinbutton", { name: "Umbral de margen (%)" })
        await userEvent.tripleClick(threshold)
        await userEvent.keyboard("1")
        await waitFor(() => expect(mocks.updateWorkflowSettings).toHaveBeenLastCalledWith({ low_margin_threshold_percent: 1 }))
        mocks.recurrentSettings = asServer("1.00")
        view.rerender(<WorkflowSettings activeTab="notifications" />)
        await userEvent.type(threshold, "5")
        await waitFor(() => expect(mocks.updateWorkflowSettings).toHaveBeenLastCalledWith({ low_margin_threshold_percent: 15 }))
    })

    it("muestra como número el umbral que llega como texto", () => {
        mocks.recurrentSettings = asServer("10.00")
        render(<WorkflowSettings activeTab="notifications" />)
        expect((screen.getByRole("spinbutton", { name: "Umbral de margen (%)" }) as HTMLInputElement).value).toBe("10")
    })

    it("el umbral de margen se guarda", async () => {
        render(<WorkflowSettings activeTab="notifications" />)
        const threshold = screen.getByRole("spinbutton", { name: "Umbral de margen (%)" })
        await userEvent.tripleClick(threshold)
        await userEvent.keyboard("12.5")
        await waitFor(() => expect(mocks.updateWorkflowSettings).toHaveBeenLastCalledWith({ low_margin_threshold_percent: 12.5 }))
    })
})

describe("WorkflowSettings · regla recién creada", () => {
    it.each([
        ["approvals", STOCK, "createAssignmentRule", "updateAssignmentRule"],
        ["tasks", "Creación F29", "createAssignmentRule", "updateAssignmentRule"],
    ] as const)("%s: el siguiente cambio actualiza en vez de crear otra", async (tab, label, create, update) => {
        mocks[create].mockResolvedValue({ id: 42 })
        render(<WorkflowSettings activeTab={tab} />)
        await userEvent.click(owner(label))
        await waitFor(() => expect(mocks[create]).toHaveBeenCalledTimes(1))
        // La lista aún no se ha vuelto a pedir: la fila sigue sin `rule`.
        // La lista aún no se ha vuelto a pedir: la fila sigue sin `rule`.
        await userEvent.click(mode(label, "Usuario"))
        await userEvent.click(owner(label))
        await waitFor(() => expect(mocks[update]).toHaveBeenCalled())
        expect(mocks[update].mock.lastCall?.[0]).toMatchObject({ id: 42, data: { assigned_user: 3 } })
        expect(mocks[create]).toHaveBeenCalledTimes(1)
    })
})

describe("WorkflowSettings · responsable en una fila", () => {
    it("el segmentado es solo de iconos y comparte fila con el selector", () => {
        render(<WorkflowSettings activeTab="approvals" />)
        const toggle = modeGroup(STOCK)
        expect(toggle.textContent?.trim()).toBe("")
        expect(mode(STOCK, "Usuario")).toHaveAttribute("title", "Usuario")
        expect(mode(STOCK, "Grupo")).toHaveAttribute("title", "Grupo")
        const row = owner(STOCK).closest("[data-assignment-row]")
        expect(row).not.toBeNull()
        expect(row).toContainElement(toggle)
    })
})

