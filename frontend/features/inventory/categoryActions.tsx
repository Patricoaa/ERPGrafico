import { createEntityActions } from '@/components/shared'
import type { Category } from './hooks/useCategories'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type CategoryRecord = Pick<Category, 'id' | 'name' | 'is_active'>

export interface CategoryActionsCtx {
    onEdit: (id: number) => void
    onArchive: (category: CategoryRecord) => void
}

export const categoryActions = createEntityActions<
    CategoryRecord,
    CategoryActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item.id) },
    { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
])
