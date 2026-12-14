import { Undo2 } from 'lucide-react'
import { createEntityActions, type StructuredAction } from '@/components/shared'
import type { ReconciledRow } from '../entity-view/reconciledMatch.entity'

export interface ReconciledActionsCtx {
    /** A confirmed statement is read-only. */
    canRevert: boolean
    onRevert: (lineId: number) => void
}

export const reconciledActions = createEntityActions<ReconciledRow, ReconciledActionsCtx>((row, ctx): StructuredAction[] => [
    {
        action: "reverse",
        icon: Undo2,
        label: "Revertir conciliación",
        onClick: (e) => { e?.stopPropagation(); if (row.lineId !== null) ctx.onRevert(row.lineId) },
        visible: ctx.canRevert && row.lineId !== null,
    },
])
