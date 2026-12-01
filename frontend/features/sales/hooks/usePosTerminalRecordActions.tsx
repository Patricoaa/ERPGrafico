"use client"

import { useMemo, type ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal } from "@/components/shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import type { PosTerminalActionsCtx, PosTerminalRecord } from "../posTerminalActions"
import { usePosTerminals } from "./usePosTerminals"

/** Caja POS: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function usePosTerminalRecordActions(opts: { onDeleted?: () => void } = {}): { ctx: PosTerminalActionsCtx; dialogs: ReactNode } {
    const { onDeleted } = opts
    const { openEntity } = useGlobalModals()
    const { terminals, toggleActive, deleteTerminal } = usePosTerminals()

    // Mutations take the whole terminal; the record here is the slim row, so look it up.
    const full = (r: PosTerminalRecord) => terminals.find((t) => t.id === r.id) ?? (r as never)
    const deleteConfirm = useConfirmAction<PosTerminalRecord>(async (terminal) => {
        try {
            await deleteTerminal(full(terminal))
            onDeleted?.()
        } catch {
            // Error already handled by the hook
        }
    })
    const { requestConfirm } = deleteConfirm

    const ctx = useMemo<PosTerminalActionsCtx>(() => ({
        onEdit: (t) => openEntity("treasury.posterminal", t.id, t),
        onToggleActive: async (t) => {
            try { await toggleActive(full(t)) } catch { /* Error already handled by the hook */ }
        },
        onDelete: requestConfirm,
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }), [openEntity, toggleActive, requestConfirm, terminals])

    const dialogs = (
        <ActionConfirmModal
            open={deleteConfirm.isOpen}
            onOpenChange={(open: boolean) => { if (!open) deleteConfirm.cancel() }}
            onConfirm={deleteConfirm.confirm}
            title="Eliminar Punto de Venta"
            description={`¿Está seguro de eliminar el punto de venta "${deleteConfirm.payload?.name || ""}"? Esta acción no se puede deshacer.`}
            variant="destructive"
        />
    )
    return { ctx, dialogs }
}
