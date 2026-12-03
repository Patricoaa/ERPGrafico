import { createEntityActions } from '@/components/shared'
import type { Attribute } from '@/features/inventory/hooks/useAttributes'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type AttributeRecord = Pick<Attribute, 'id' | 'name' | 'is_active'>

export interface AttributeActionsCtx {
    onEdit: (id: number) => void
    onArchive: (item: AttributeRecord) => void
}

export const attributeActions = createEntityActions<AttributeRecord, AttributeActionsCtx>((item, ctx) => [
    {
        action: "edit",
        onClick: () => ctx.onEdit(item.id),
    },
    {
        action: item.is_active ? "archive" : "restore",
        onClick: () => ctx.onArchive(item),
    },
])
