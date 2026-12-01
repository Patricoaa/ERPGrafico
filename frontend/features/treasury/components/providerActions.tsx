import { createEntityActions } from '@/components/shared'
import type { PaymentTerminalProvider } from '../hooks/useTerminalProviders'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type ProviderRecord = Pick<PaymentTerminalProvider, 'id' | 'name' | 'is_active'>

export interface ProviderActionsCtx {
    onEdit: (provider: ProviderRecord) => void
    /** Archive or restore: the backend refuses hard deletes of providers (405). */
    onArchive: (provider: ProviderRecord) => void
}

export const providerActions = createEntityActions<
    ProviderRecord,
    ProviderActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: item.is_active ? "archive" : "restore", onClick: () => ctx.onArchive(item) },
])
