"use client"

import type { ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { WarehouseActionsCtx, WarehouseRecord } from "../warehouseActions"
import { useWarehouseMutations } from "./useWarehouseMutations"

/** Bodega: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useWarehouseRecordActions(): { ctx: WarehouseActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveWarehouse } = useWarehouseMutations()
    const archive = useArchiveRecordAction<WarehouseRecord>({
        label: "inventory.warehouse",
        isActive: (w) => w.is_active,
        name: (w) => w.name,
        toggle: (w, is_active) => archiveWarehouse({ id: w.id, is_active }),
    })
    return {
        ctx: { onEdit: (id) => openEntity("inventory.warehouse", id), onArchive: archive.request },
        dialogs: archive.dialog,
    }
}
