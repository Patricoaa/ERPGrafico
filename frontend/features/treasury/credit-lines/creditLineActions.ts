import { createEntityActions } from '@/components/shared'
import type { CreditLine } from './types'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type CreditLineRecord = Pick<CreditLine, 'id' | 'status'>

export interface CreditLineActionsCtx {
    onEdit: (line: CreditLineRecord) => void
    onArchive: (id: number) => void
}

export const creditLineActions = createEntityActions<
    CreditLineRecord,
    CreditLineActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: "archive", onClick: () => ctx.onArchive(item.id), visible: item.status === "ACTIVE" },
])
