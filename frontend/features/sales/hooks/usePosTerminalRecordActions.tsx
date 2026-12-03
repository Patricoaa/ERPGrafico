"use client"

import { useMemo, type ReactNode } from "react"
import { useGlobalModals } from "@/components/providers"
import type { PosTerminalActionsCtx } from "../posTerminalActions"
import { usePosTerminals } from "./usePosTerminals"

/** Caja POS: confirmation and mutation of its record actions, shared by the row and the drawer (ADR-0171). */
export function usePosTerminalRecordActions(): { ctx: PosTerminalActionsCtx; dialogs: ReactNode } {
    const { openEntity } = useGlobalModals()
    const { toggleActive } = usePosTerminals()

    const ctx = useMemo<PosTerminalActionsCtx>(() => ({
        onEdit: (t) => openEntity("treasury.posterminal", t.id, t),
        onToggleActive: async (t) => {
            try { await toggleActive(t) } catch { /* Error already handled by the hook */ }
        },
    }), [openEntity, toggleActive])

    return { ctx, dialogs: null }
}
