"use client"

import type { ReactNode } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal } from "@/components/shared"
import { useHrSettings } from "@/features/hr"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { showApiError } from "@/lib/errors"
import type { PayrollConceptActionsCtx } from "../components/payrollConceptActions"

/** Concepto de nómina: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function usePayrollConceptRecordActions({ onDeleted }: { onDeleted?: () => void } = {}): { ctx: PayrollConceptActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { deleteConcept } = useHrSettings()
    const remove = useConfirmAction<number>(async (id) => {
        try {
            await deleteConcept(id)
            toast.success("Concepto eliminado")
            onDeleted?.()
        } catch (error: unknown) {
            showApiError(error, "Error al eliminar concepto")
        }
    })
    const dialogs = (
        <ActionConfirmModal
            open={remove.isOpen}
            onOpenChange={(open) => { if (!open) remove.cancel() }}
            onConfirm={remove.confirm}
            title="Eliminar concepto de nómina"
            description="Esta acción eliminará el concepto permanentemente."
            variant="destructive"
            confirmText="Eliminar"
        />
    )
    return {
        ctx: { onEdit: (concept) => openEntity("hr.payrollconcept", concept.id), onDelete: (id) => remove.requestConfirm(id) },
        dialogs,
    }
}
