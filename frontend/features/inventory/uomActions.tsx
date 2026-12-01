import { createEntityActions } from '@/components/shared'
import type { UoM } from './hooks/useUoMs'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type UoMRecord = Pick<UoM, 'id' | 'name' | 'is_active'>

export interface UoMActionsCtx {
    onEdit: (id: number) => void
    onArchive: (item: UoMRecord) => void
}

export const uomActions = createEntityActions<
    UoMRecord,
    UoMActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item.id) },
    { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
])
