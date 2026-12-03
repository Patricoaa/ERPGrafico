"use client"

import type { ReactNode } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { CategoryActionsCtx, CategoryRecord } from "../categoryActions"
import { useCategoryMutations } from "./useCategoryMutations"

/** Categoría: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useCategoryRecordActions(): { ctx: CategoryActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveCategory } = useCategoryMutations()
    const archive = useArchiveRecordAction<CategoryRecord>({
        label: "inventory.category",
        isActive: (c) => c.is_active,
        name: (c) => c.name,
        toggle: async (c, is_active) => {
            await archiveCategory({ id: c.id, is_active })
            toast.success(is_active ? "Categoría restaurada" : "Categoría archivada")
        },
    })
    return {
        ctx: { onEdit: (id) => openEntity("inventory.category", id), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}
