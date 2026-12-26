import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({
    rejectTask: vi.fn(async () => undefined),
    completeTask: vi.fn(async () => undefined),
    openEntity: vi.fn(),
    tasks: [] as unknown[],
}))

vi.mock("../../hooks/useTasks", () => ({
    useTasks: () => ({ approvalTasks: m.tasks, operationalTasks: [], isLoading: false, refetch: vi.fn() }),
}))
vi.mock("../../hooks/useWorkflowMutations", () => ({
    useCompleteTask: () => ({ completeTask: m.completeTask }),
    useRejectTask: () => ({ rejectTask: m.rejectTask }),
}))
vi.mock("../../api/workflowApi", () => ({
    getNotifications: vi.fn().mockResolvedValue([]),
    getUnreadNotificationCount: vi.fn().mockResolvedValue(0),
    markNotificationRead: vi.fn(),
    markAllNotificationsRead: vi.fn(),
}))
vi.mock("@/features/notifications", () => ({ useNotifications: () => undefined }))
vi.mock("@/components/providers/GlobalModalProvider", () => ({ useGlobalModalActions: () => ({ openEntity: m.openEntity }) }))
vi.mock("@/hooks/useOnEntityStackClose", () => ({ useOnEntityStackClose: () => undefined }))
vi.mock("@/hooks/useNavigator", () => ({ useNavigator: () => ({}) }))
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 7, is_superuser: true, groups: [] } }) }))
vi.mock("../../utils/taskDocument", () => ({
    documentForTask: () => ({ label: "production.workorder", id: 5 }),
}))
vi.mock("../../utils/taskAssignees", () => ({ getTaskAssigneeStack: () => ({ users: [], totalCount: 0 }) }))

import { TaskInbox } from "../TaskInbox"

const task = (over: Record<string, unknown>) => ({
    id: 1, title: "Aprobar", description: "", task_type: "CREDIT_POS_REQUEST", status: "PENDING", priority: "MEDIUM",
    assigned_to: 7, created_by: 1, created_at: "2026-12-20T10:00:00Z", events_data: [], data: {}, ...over,
})

describe("TaskInbox — rechazar con motivo (P1-2)", () => {
    beforeEach(() => { m.rejectTask.mockClear(); m.openEntity.mockClear() })

    it("rechazar abre un diálogo y no rechaza hasta escribir el motivo", async () => {
        m.tasks = [task({})]
        render(<TaskInbox />)
        fireEvent.click(await screen.findByRole("button", { name: "Rechazar…" }))
        expect(m.rejectTask).not.toHaveBeenCalled()
        const confirm = await screen.findByRole("button", { name: "Rechazar" })
        expect(confirm).toBeDisabled()
        fireEvent.change(screen.getByRole("textbox"), { target: { value: "Cupo excedido" } })
        fireEvent.click(screen.getByRole("button", { name: "Rechazar" }))
        await waitFor(() => expect(m.rejectTask).toHaveBeenCalledWith({ id: 1, notes: "Cupo excedido" }))
    })

    it("en una OT la acción principal es «Revisar OT» y abre el documento", async () => {
        m.tasks = [task({ id: 2, task_type: "OT_PRESS_APPROVAL" })]
        render(<TaskInbox />)
        expect(screen.queryByRole("button", { name: "Aprobar" })).toBeNull()
        fireEvent.click(await screen.findByRole("button", { name: "Revisar OT" }))
        expect(m.openEntity).toHaveBeenCalledWith("production.workorder", 5)
        expect(m.rejectTask).not.toHaveBeenCalled()
    })
})
