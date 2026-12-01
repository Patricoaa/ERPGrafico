"use client"

import type { ReactNode } from "react"
import { ActionConfirmModal } from "@/components/shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { showApiError } from "@/lib/errors"
import type { CreditLineActionsCtx, CreditLineRecord } from "../credit-lines/creditLineActions"
import { useCreditLineMutations } from "./useCreditLines"

interface Options {
    /** Credit lines have no record tab: the list opens its own drawer. Absent in the drawer (row-only action). */
    onEdit?: (line: CreditLineRecord) => void
    onArchived?: () => void
}

/** Línea de crédito: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useCreditLineRecordActions({ onEdit, onArchived }: Options = {}): { ctx: CreditLineActionsCtx; dialogs: ReactNode } {
    const { remove } = useCreditLineMutations()
    const archive = useConfirmAction<number>(async (id) => {
        try {
            await remove.mutateAsync(id)
            onArchived?.()
        } catch (error: unknown) {
            showApiError(error, "No se puede archivar la línea de crédito")
        }
    })
    return {
        ctx: { onEdit: (line) => onEdit?.(line), onArchive: (id) => archive.requestConfirm(id) },
        dialogs: (
            <ActionConfirmModal
                open={archive.isOpen}
                onOpenChange={(open) => { if (!open) archive.cancel() }}
                onConfirm={archive.confirm}
                title="Archivar línea de crédito"
                description="¿Archivar esta línea de crédito? Dejará de estar disponible para nuevos giros."
                variant="destructive"
            />
        ),
    }
}
