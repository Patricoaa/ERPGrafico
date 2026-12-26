import { renderHook, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

const m = vi.hoisted(() => ({ countTasks: vi.fn<(...args: unknown[]) => Promise<number>>() }))

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 1 } }) }))
vi.mock("@/features/notifications", () => ({ useNotifications: () => {} }))
vi.mock("../../api/workflowApi", () => ({ countTasks: (...args: unknown[]) => m.countTasks(...args) }))

import { usePendingTasksCount } from "../usePendingTasksCount"

/** P2-20: la insignia de la Bandeja suma el total real, no la primera página (tope de 50). */
describe("usePendingTasksCount", () => {
    it("suma los totales del servidor, aunque pasen de una página", async () => {
        m.countTasks.mockImplementation(async (params) => ((params as { category: string }).category === "APPROVAL" ? 4 : 84))
        const { result } = renderHook(() => usePendingTasksCount())
        await waitFor(() => expect(result.current).toBe(88))
        expect(m.countTasks).toHaveBeenCalledWith({ category: "APPROVAL", status: "PENDING" })
        expect(m.countTasks).toHaveBeenCalledWith({ category: "TASK", status: "PENDING" })
    })
})
