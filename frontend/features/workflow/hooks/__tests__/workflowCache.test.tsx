import { describe, expect, it, vi } from "vitest"
import { renderHook, waitFor, act } from "@testing-library/react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import type { ReactNode } from "react"

// TaskAssignmentRuleViewSet y NotificationRuleViewSet no paginan: devuelven la lista plana.
const get = vi.hoisted(() => vi.fn(async (url: string) => ({ data: url.includes("settings") ? {} : [{ id: 1, url }] })))

vi.mock("@/lib/api", () => ({ default: { get } }))
vi.mock("@/features/realtime", () => ({ useRealtime: () => ({ markLocalMutation: vi.fn() }) }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), info: vi.fn(), error: vi.fn() } }))
vi.mock("../../api/workflowApi", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../api/workflowApi")>()),
    createAssignmentRule: vi.fn(async () => ({})),
    updateAssignmentRule: vi.fn(async () => ({})),
    updateWorkflowSettings: vi.fn(async () => ({})),
}))

import { useCanApprove, useNotificationRulesQuery, useWorkflowRecurrentSettingsQuery, useWorkflowRulesQuery } from "../useWorkflowQueries"
import { useCreateAssignmentRule, useUpdateAssignmentRule, useUpdateWorkflowSettings } from "../useWorkflowMutations"

const wrapper = () => {
    const client = new QueryClient()
    return function Wrapper({ children }: { children: ReactNode }) {
        return <QueryClientProvider client={client}>{children}</QueryClientProvider>
    }
}
const calls = (url: string) => get.mock.calls.filter(([u]) => u === url).length

describe("caché de reglas y ajustes de workflow", () => {
    it("devuelve las reglas guardadas de la lista plana", async () => {
        const { result } = renderHook(() => ({ a: useWorkflowRulesQuery(), n: useNotificationRulesQuery() }), { wrapper: wrapper() })
        await waitFor(() => expect(result.current.a.rules).toHaveLength(1))
        await waitFor(() => expect(result.current.n.notificationRules).toHaveLength(1))
    })

    it("crear o actualizar una regla de asignación vuelve a pedir las reglas", async () => {
        get.mockClear()
        const { result } = renderHook(() => ({ q: useWorkflowRulesQuery(), c: useCreateAssignmentRule(), u: useUpdateAssignmentRule() }), { wrapper: wrapper() })
        await waitFor(() => expect(calls("workflow/assignment-rules/")).toBe(1))
        await act(() => result.current.c.createAssignmentRule({ task_type: "X" } as never))
        await waitFor(() => expect(calls("workflow/assignment-rules/")).toBe(2))
        await act(() => result.current.u.updateAssignmentRule({ id: 1, data: { task_type: "X" } as never }))
        await waitFor(() => expect(calls("workflow/assignment-rules/")).toBe(3))
    })

    it("ofrece aprobar solo cuando el servidor lo confirma", async () => {
        get.mockResolvedValueOnce({ data: { can_approve: true } } as never)
        const { result } = renderHook(() => useCanApprove("CREDIT_POS_REQUEST"), { wrapper: wrapper() })
        expect(result.current.canApprove).toBe(false)
        await waitFor(() => expect(result.current.canApprove).toBe(true))
        expect(get).toHaveBeenLastCalledWith("workflow/tasks/can-approve/", { params: { task_type: "CREDIT_POS_REQUEST" } })
    })

    it("guardar un ajuste vuelve a pedir los ajustes", async () => {
        get.mockClear()
        const { result } = renderHook(() => ({ q: useWorkflowRecurrentSettingsQuery(), u: useUpdateWorkflowSettings() }), { wrapper: wrapper() })
        await waitFor(() => expect(calls("/workflow/settings/current/")).toBe(1))
        await act(() => result.current.u.updateWorkflowSettings({ low_margin_threshold_percent: 5 }))
        await waitFor(() => expect(calls("/workflow/settings/current/")).toBe(2))
    })
})
