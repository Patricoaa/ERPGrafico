import { createEntityActions } from '@/components/shared'
import type { Account } from '@/features/accounting/types'

/** What the actions read from an account: the list row and the detail both satisfy it. */
export type AccountRecord = Pick<Account, "id" | "name" | "is_active">

export interface AccountActionsCtx {
    onEdit: (account: AccountRecord) => void
    onArchive: (account: AccountRecord) => void
}

export const accountActions = createEntityActions<AccountRecord, AccountActionsCtx>(
    (item, ctx) => [
        { action: "edit", onClick: () => ctx.onEdit(item) },
        { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
    ]
)
