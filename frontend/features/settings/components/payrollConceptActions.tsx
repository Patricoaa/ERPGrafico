import { createEntityActions } from '@/components/shared'
import type { PayrollConcept } from '@/types/hr'

/** What the record actions read (ADR-0171): a list row and the drawer's record both fit. */
export type PayrollConceptRecord = Pick<PayrollConcept, 'id' | 'is_system'>

export interface PayrollConceptActionsCtx {
    onEdit: (concept: PayrollConceptRecord) => void
    onDelete: (id: number) => void
}

export const payrollConceptActions = createEntityActions<
    PayrollConceptRecord,
    PayrollConceptActionsCtx
>((item, ctx) => [
    { action: "edit", onClick: () => ctx.onEdit(item) },
    { action: "delete", onClick: () => ctx.onDelete(item.id), visible: !item.is_system },
])
