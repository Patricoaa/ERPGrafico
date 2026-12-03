import { createEntityActions } from '@/components/shared'
import type { TreasuryAccount } from '@/features/treasury'

/** What the actions read from a treasury account: the list row and the detail both satisfy it. */
export type TreasuryAccountRecord = Pick<TreasuryAccount, "id" | "name" | "is_active" | "is_system_managed">

export interface TreasuryAccountActionsCtx {
    onEdit: (item: TreasuryAccountRecord) => void
    onArchive: (item: TreasuryAccountRecord) => void
}

export const treasuryAccountActions = createEntityActions<
    TreasuryAccountRecord,
    TreasuryAccountActionsCtx
>((item, ctx) => {
    if (item.is_system_managed) {
        return [
            {
                action: "lock",
                label: "Gestionada por sistema",
                className: "text-muted-foreground cursor-default opacity-50",
                onClick: () => ctx.onEdit(item),
            },
        ]
    }
    return [
        { action: "edit", onClick: () => ctx.onEdit(item) },
        { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
    ]
})
