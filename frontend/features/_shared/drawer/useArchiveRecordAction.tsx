"use client"

import { useCallback, type ReactNode } from "react"
import { ActionConfirmModal } from "@/components/shared"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { getEntityMetadata } from "@/lib/entity-registry"
import { showApiError } from "@/lib/errors"

export interface ArchiveRecordActionOptions<T> {
    /** ENTITY_REGISTRY label: the dialog's wording comes from its title. */
    label: string
    isActive: (item: T) => boolean
    name: (item: T) => string
    /** Archive (`nextActive = false`) or restore (`true`): the feature's mutation. */
    toggle: (item: T, nextActive: boolean) => Promise<unknown>
}

/**
 * Archive / restore of one record with its confirmation (ADR-0171): the building block of the
 * feature hooks `use<X>RecordActions`, shared by the row and the drawer's ⋮.
 */
export function useArchiveRecordAction<T>({ label, isActive, name, toggle }: ArchiveRecordActionOptions<T>): {
    request: (item: T) => void
    dialog: ReactNode
} {
    const title = (getEntityMetadata(label)?.title ?? label.split(".").pop() ?? label).toLowerCase()
    const confirm = useConfirmAction<T>(async (item) => {
        const archiving = isActive(item)
        try {
            await toggle(item, !archiving)
        } catch (error: unknown) {
            showApiError(error, `No se puede ${archiving ? "archivar" : "restaurar"} ${title}`)
        }
    })

    const item = confirm.payload
    const archiving = item ? isActive(item) : true
    const dialog = (
        <ActionConfirmModal
            open={confirm.isOpen}
            onOpenChange={(open) => { if (!open) confirm.cancel() }}
            onConfirm={confirm.confirm}
            title={`${archiving ? "Archivar" : "Restaurar"} ${title}`}
            description={archiving
                ? `¿Archivar «${item ? name(item) : ""}»? Dejará de estar disponible para nuevas operaciones. Se puede restaurar más adelante.`
                : `¿Restaurar «${item ? name(item) : ""}»? Volverá a estar disponible para nuevas operaciones.`}
            variant={archiving ? "warning" : "default"}
            confirmText={archiving ? "Archivar" : "Restaurar"}
        />
    )
    const { requestConfirm } = confirm
    // Stable: lists that re-render every row when row callbacks change depend on it.
    const request = useCallback((target: T) => requestConfirm(target), [requestConfirm])
    return { request, dialog }
}
