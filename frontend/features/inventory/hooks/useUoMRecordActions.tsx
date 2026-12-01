"use client"

import type { ReactNode } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { UoMActionsCtx, UoMRecord } from "../uomActions"
import { useUoMMutations } from "./useUoMMutations"

/** Unidad de medida: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useUoMRecordActions(): { ctx: UoMActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveUoM } = useUoMMutations()
    const archive = useArchiveRecordAction<UoMRecord>({
        label: "inventory.uom",
        isActive: (u) => u.is_active,
        name: (u) => u.name,
        toggle: async (u, is_active) => {
            await archiveUoM({ id: u.id, is_active })
            toast.success(is_active ? "Unidad restaurada" : "Unidad archivada")
        },
    })
    return {
        ctx: { onEdit: (id) => openEntity("inventory.uom", id), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}
