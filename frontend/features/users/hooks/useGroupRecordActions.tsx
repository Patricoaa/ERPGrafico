"use client"

import { useState, type ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { ActionConfirmModal, Drawer } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { useConfirmAction } from "@/hooks/useConfirmAction"
import { showApiError } from "@/lib/errors"
import type { GroupActionsCtx, GroupRecord } from "../components/groupActions"
import { RoleCompositionEditor } from "../components/RoleCompositionEditor"
import { useGroupMutations } from "./useGroupMutations"

/** Grupo: confirmation, composition and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useGroupRecordActions({ onDeleted }: { onDeleted?: () => void } = {}): { ctx: GroupActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { can } = useAuth()
    const { deleteGroup } = useGroupMutations()
    const [composing, setComposing] = useState<GroupRecord | null>(null)
    const remove = useConfirmAction<number>(async (id) => {
        try {
            await deleteGroup(id)
            onDeleted?.()
        } catch (error: unknown) {
            showApiError(error, "Error al eliminar el grupo")
        }
    })
    const canChangeGroup = can("auth.change_group")

    const dialogs = (
        <>
            <ActionConfirmModal
                open={remove.isOpen}
                onOpenChange={(open) => { if (!open) remove.cancel() }}
                onConfirm={remove.confirm}
                title="Eliminar grupo"
                description="Esta acción eliminará el grupo permanentemente. Los usuarios asignados a este grupo dejarán de pertenecer a él, pero no serán eliminados."
                variant="destructive"
                confirmText="Eliminar"
            />
            <Drawer
                open={!!composing}
                onOpenChange={(open) => { if (!open) setComposing(null) }}
                title={`Composición: ${composing?.name ?? ""}`}
                side="right"
                defaultSize="480px"
            >
                {composing && (
                    <RoleCompositionEditor group={composing} readOnly={!canChangeGroup} onSuccess={() => setComposing(null)} />
                )}
            </Drawer>
        </>
    )
    return {
        ctx: {
            onEdit: (group) => openEntity("settings.group", group.id),
            onDelete: (id) => remove.requestConfirm(id),
            onCompose: setComposing,
            canChangeGroup,
        },
        dialogs,
    }
}
