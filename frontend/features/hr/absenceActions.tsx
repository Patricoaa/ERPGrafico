import { createEntityActions } from '@/components/shared'
import type { Absence } from '@/types/hr'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type AbsenceRecord = Pick<Absence, 'id'>

export interface AbsenceActionsCtx {
    onEdit: (absence: AbsenceRecord) => void
    onDelete: (id: number) => void
}

export const absenceActions = createEntityActions<
    AbsenceRecord,
    AbsenceActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: "delete", onClick: () => ctx.onDelete(item.id) },
])
