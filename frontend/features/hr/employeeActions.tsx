import { createEntityActions } from '@/components/shared'
import type { Employee } from '@/types/hr'

/** What the actions read from an employee: the list row and the detail both satisfy it. */
export type EmployeeRecord = Pick<Employee, "id" | "is_active" | "end_date" | "contact_detail">

export interface EmployeeActionsCtx {
    onEdit: (id: number) => void
    onArchive: (employee: EmployeeRecord) => void
}

export const employeeActions = createEntityActions<
    EmployeeRecord,
    EmployeeActionsCtx
>((item, ctx) => [
    { action: "edit", label: "Editar Empleado", onClick: () => ctx.onEdit(item.id) },
    { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
])
