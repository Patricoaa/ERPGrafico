"use client"

import type { ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal } from "@/components/shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import type { AbsenceActionsCtx } from "../absenceActions"
import { useAbsenceMutations } from "./useAbsenceMutations"

/** Inasistencia: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useAbsenceRecordActions({ onDeleted }: { onDeleted?: () => void } = {}): { ctx: AbsenceActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { deleteAbsence } = useAbsenceMutations()
    const remove = useConfirmAction<number>(async (id) => {
        try {
            await deleteAbsence(id)
            onDeleted?.()
        } catch { /* reported by useAbsenceMutations */ }
    })
    return {
        ctx: { onEdit: (absence) => openEntity("hr.absence", absence.id), onDelete: (id) => remove.requestConfirm(id) },
        dialogs: (
            <ActionConfirmModal
                open={remove.isOpen}
                onOpenChange={(open) => { if (!open) remove.cancel() }}
                onConfirm={remove.confirm}
                title="Eliminar inasistencia"
                description="¿Eliminar esta inasistencia? Esta acción no se puede deshacer."
                variant="destructive"
                confirmText="Eliminar"
            />
        ),
    }
}
