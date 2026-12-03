"use client"

import { useMemo, type ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import { useArchiveRecordAction } from "@/features/_shared"
import type { AccountActionsCtx, AccountRecord } from "../components/accountActions"
import { useAccountMutations } from "./useAccountMutations"

/** Cuenta contable: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function useAccountRecordActions(): { ctx: AccountActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { archiveAccount } = useAccountMutations()
    const archive = useArchiveRecordAction<AccountRecord>({
        label: "accounting.account",
        isActive: (a) => a.is_active,
        name: (a) => a.name,
        toggle: (a, is_active) => archiveAccount({ id: a.id, is_active }),
    })
    // Stable: the fully expanded chart re-renders every row when the row callbacks change.
    const ctx = useMemo<AccountActionsCtx>(
        () => ({ onEdit: (account) => openEntity("accounting.account", account.id, account), onArchive: archive.request }),
        [openEntity, archive.request],
    )
    return { ctx, dialogs: archive.dialog }
}
