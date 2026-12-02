"use client"

import { useMemo, type ReactNode } from "react"
import { toast } from "sonner"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { TreasuryAccountActionsCtx, TreasuryAccountRecord } from "../treasuryAccountActions"
import { useTreasuryAccounts } from "./useTreasuryAccounts"

/** Cuenta de tesorería: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useTreasuryAccountRecordActions(): { ctx: TreasuryAccountActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveAccount } = useTreasuryAccounts({ enabled: false })
    const archive = useArchiveRecordAction<TreasuryAccountRecord>({
        label: "treasury.treasuryaccount",
        isActive: (a) => a.is_active,
        name: (a) => a.name,
        toggle: async (a, is_active) => {
            await archiveAccount({ id: a.id, is_active })
            toast.success(`Cuenta ${is_active ? "restaurada" : "archivada"} correctamente`)
        },
    })
    const ctx = useMemo<TreasuryAccountActionsCtx>(
        () => ({ onEdit: (a) => openEntity("treasury.treasuryaccount", a.id, a), onArchive: archive.request }),
        [openEntity, archive.request],
    )
    return { ctx, dialogs: archive.dialog }
}
