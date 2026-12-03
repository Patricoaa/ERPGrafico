"use client"

import type { ReactNode } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { UoMCategoryActionsCtx, UoMCategoryRecord } from "../uomCategoryActions"
import { useUoMMutations } from "./useUoMMutations"

/** Categoría de UdM: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useUoMCategoryRecordActions(): { ctx: UoMCategoryActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveUoMCategory } = useUoMMutations()
    const archive = useArchiveRecordAction<UoMCategoryRecord>({
        label: "inventory.uomcategory",
        isActive: (c) => c.is_active,
        name: (c) => c.name,
        toggle: async (c, is_active) => {
            await archiveUoMCategory({ id: c.id, is_active })
            toast.success(is_active ? "Categoría restaurada" : "Categoría archivada")
        },
    })
    return {
        ctx: { onEdit: (item) => openEntity("inventory.uomcategory", item.id), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}
