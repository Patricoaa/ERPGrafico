"use client"

import type { ReactNode } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { AttributeActionsCtx, AttributeRecord } from "../components/attributeActions"
import { useAttributeMutations } from "./useAttributeMutations"

/** Atributo: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useAttributeRecordActions(): { ctx: AttributeActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveAttribute } = useAttributeMutations()
    const archive = useArchiveRecordAction<AttributeRecord>({
        label: "inventory.attribute",
        isActive: (a) => a.is_active,
        name: (a) => a.name,
        toggle: async (a, is_active) => {
            await archiveAttribute({ id: a.id, is_active })
            toast.success(is_active ? "Atributo restaurado" : "Atributo archivado")
        },
    })
    return {
        ctx: { onEdit: (id) => openEntity("inventory.attribute", id), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}
