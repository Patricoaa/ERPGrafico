import type { Task } from "../api/workflowApi"

interface DecisionUser {
    id?: number
    is_superuser?: boolean
    groups?: Array<{ id: number }>
}

const latestReopenId = (task: Task): number =>
    (task.events_data ?? [])
        .filter(e => e.action === "REOPENED")
        .reduce((max, e) => Math.max(max, e.id), 0)

const isOpen = (task: Task): boolean => task.status === "PENDING" || task.status === "IN_PROGRESS"

/** Aprobaciones registradas desde la última reapertura (una política puede pedir varias). */
export function approvalsInCurrentCycle(task: Task): number {
    const since = latestReopenId(task)
    return (task.events_data ?? []).filter(e => e.action === "COMPLETED" && e.id > since).length
}

export function hasApprovedInCurrentCycle(task: Task, userId: number | undefined): boolean {
    if (!userId) return false
    const since = latestReopenId(task)
    return (task.events_data ?? []).some(e => e.action === "COMPLETED" && e.user === userId && e.id > since)
}

/** Si la persona puede aprobar o rechazar la tarea ahora. El servidor lo vuelve a comprobar. */
export function canDecideTask(task: Task, user: DecisionUser | null): boolean {
    if (!user || !isOpen(task) || hasApprovedInCurrentCycle(task, user.id)) return false
    return (
        !!user.is_superuser ||
        task.assigned_to === user.id ||
        (task.assigned_group != null && (user.groups?.some(g => g.id === task.assigned_group) ?? false))
    )
}

/** Aviso de una aprobación abierta que ya tiene alguna firma y espera otra. */
export function partialApprovalNote(task: Task, userId: number | undefined): string | null {
    const count = approvalsInCurrentCycle(task)
    if (!isOpen(task) || count === 0) return null
    return hasApprovedInCurrentCycle(task, userId)
        ? "Tu aprobación fue registrada; falta otra."
        : `${count} aprobación(es) registrada(s).`
}
