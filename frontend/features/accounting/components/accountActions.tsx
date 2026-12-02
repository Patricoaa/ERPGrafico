import { createEntityActions } from '@/components/shared'
import type { Account } from '@/features/accounting/types'

/** What the actions read from an account: the list row and the detail both satisfy it. */
export type AccountRecord = Pick<Account, "id" | "name" | "is_active"> & { pos_session_locked?: boolean }

export interface AccountActionsCtx {
    onEdit: (account: AccountRecord) => void
    onArchive: (account: AccountRecord) => void
}

export const accountActions = createEntityActions<AccountRecord, AccountActionsCtx>(
    (item, ctx) => [
        { action: "edit", onClick: () => ctx.onEdit(item) },
        {
            action: item.is_active ? "archive" : "restore",
            // The backend refuses it with an open POS session; saying so beats a failed request.
            ...(item.pos_session_locked ? { disabled: true, disabledReason: "Hay una sesión POS abierta con esta cuenta" } : {}),
            onClick: () => ctx.onArchive(item),
        },
    ]
)
