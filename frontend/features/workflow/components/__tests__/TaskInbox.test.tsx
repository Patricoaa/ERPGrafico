import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    rejectTask: vi.fn(async () => undefined),
    completeTask: vi.fn(async () => undefined),
    openEntity: vi.fn(),
    tasks: [] as unknown[],
    operational: [] as unknown[],
    notifications: [] as unknown[],
}))

vi.mock("../../hooks/useTasks", () => ({
    useTasks: () => ({ approvalTasks: m.tasks, operationalTasks: m.operational, isLoading: false, refetch: vi.fn() }),
}))
vi.mock("../../hooks/useWorkflowMutations", () => ({
    useCompleteTask: () => ({ completeTask: m.completeTask, isCompletingTask: false }),
    useRejectTask: () => ({ rejectTask: m.rejectTask, isRejectingTask: false }),
}))
vi.mock("../../api/workflowApi", () => ({
    getNotifications: vi.fn(async () => m.notifications),
    getUnreadNotificationCount: vi.fn().mockResolvedValue(0),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
}))
vi.mock("@/features/notifications", () => ({ useNotifications: () => undefined }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({ useGlobalModalActions: () => ({ openEntity: m.openEntity }), useGlobalModals: () => ({ openEntity: m.openEntity }) }))
vi.mock("@/hooks/useOnEntityStackClose", () => ({ useOnEntityStackClose: () => undefined }))
vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({}) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 7, is_superuser: true, groups: [] } }) }))
vi.mock("../../utils/taskAssignees", () => ({ getTaskAssigneeStack: () => ({ users: [], totalCount: 0 }) }))

import { TaskInbox } from "../TaskInbox"

const task = (over: Record<string, unknown>) => ({
    id: 1, title: "Aprobar", description: "", task_type: "CREDIT_POS_REQUEST", status: "PENDING", priority: "MEDIUM",
    assigned_to: 7, created_by: 1, created_at: "2026-12-20T10:00:00Z", events_data: [], data: {}, ...over,
})

const OT = { label: "production.workorder", id: 5, display_id: "OT-31" }

beforeEach(() => {
    vi.clearAllMocks()
    m.tasks = []
    m.operational = []
    m.notifications = []
})

describe("TaskInbox — tarjetas (ADR-0262)", () => {
    it("tareas, aprobaciones y avisos muestran el código del registro con el mismo formato", async () => {
        m.tasks = [task({ id: 1, task_type: "OT_PRESS_APPROVAL", target: OT })]
        m.operational = [task({ id: 2, task_type: "HUB_BILLING", data: { stage: "billing" }, target: { label: "purchasing.purchaseorder", id: 9, display_id: "OCS-4", reference: "Papelera Sur" } })]
        m.notifications = [{ id: 3, title: "Cheque por vencer", message: "", type: "INFO", read: false, created_at: "2026-12-20T10:00:00Z", target: { label: "treasury.check", id: 7, display_id: "CHQ-7", reference: "Ana Díaz" } }]
        render(<TaskInbox />)
        for (const code of ["OT-31", "OCS-4", "Papelera Sur", "CHQ-7", "Ana Díaz"]) expect(await screen.findByText(code)).toBeInTheDocument()
    })

    it("la aprobación no lleva acciones: la tarjeta abre el documento", async () => {
        m.tasks = [task({ id: 2, task_type: "OT_PRESS_APPROVAL", target: OT })]
        render(<TaskInbox />)
        const card = await screen.findByRole("button", { name: /Abrir aprobación.*OT-31/ })
        for (const name of [/^Rechazar/, /^Aprobar$/, /Revisar OT/]) expect(screen.queryByRole("button", { name })).toBeNull()
        fireEvent.click(card)
        expect(m.openEntity).toHaveBeenCalledWith("production.workorder", 5)
    })
})

describe("TaskInbox — solicitud de crédito del POS", () => {
    const open = async (over: Record<string, unknown> = {}) => {
        m.tasks = [task({ data: { customer_id: 12, customer_name: "Ana", required_credit: "5000" }, ...over })]
        render(<TaskInbox />)
        fireEvent.click(await screen.findByRole("button", { name: /Abrir aprobación/ }))
        await screen.findByText("Crédito solicitado")
    }

    it("se aprueba en su ficha", async () => {
        await open()
        fireEvent.click(screen.getByRole("button", { name: "Aprobar" }))
        await waitFor(() => expect(m.completeTask).toHaveBeenCalledWith({ id: 1, notes: "Aprobado desde Bandeja" }))
    })

    it("rechazar pide un motivo antes (P1-2)", async () => {
        await open()
        fireEvent.click(screen.getByRole("button", { name: "Rechazar…" }))
        expect(await screen.findByRole("button", { name: "Rechazar" })).toBeDisabled()
        expect(m.rejectTask).not.toHaveBeenCalled()
        fireEvent.change(screen.getByPlaceholderText("Indique por qué se rechaza…"), { target: { value: "Cupo excedido" } })
        fireEvent.click(screen.getByRole("button", { name: "Rechazar" }))
        await waitFor(() => expect(m.rejectTask).toHaveBeenCalledWith({ id: 1, notes: "Cupo excedido" }))
    })

    it("ya decidida, solo se consulta", async () => {
        await open({ status: "IN_PROGRESS", events_data: [{ id: 1, action: "COMPLETED", user: 7 }] })
        expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull()
        expect(screen.queryByRole("button", { name: "Rechazar…" })).toBeNull()
    })
})
