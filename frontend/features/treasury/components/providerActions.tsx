import { createEntityActions } from '@/components/shared'
import type { PaymentTerminalProvider } from '../hooks/useTerminalProviders'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type ProviderRecord = Pick<PaymentTerminalProvider, 'id' | 'name'>

export interface ProviderActionsCtx {
    onEdit: (provider: ProviderRecord) => void
    onDelete: (provider: ProviderRecord) => void
}

export const providerActions = createEntityActions<
    ProviderRecord,
    ProviderActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: "delete", onClick: () => ctx.onDelete(item) },
])
