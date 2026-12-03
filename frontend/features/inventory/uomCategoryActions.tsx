import { createEntityActions } from '@/components/shared'
import type { UoMCategory } from './hooks/useUoMs'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type UoMCategoryRecord = Pick<UoMCategory, 'id' | 'name' | 'is_active'>

export interface UoMCategoryActionsCtx {
    onEdit: (item: UoMCategoryRecord) => void
    onArchive: (item: UoMCategoryRecord) => void
}

export const uomCategoryActions = createEntityActions<
    UoMCategoryRecord,
    UoMCategoryActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
])
