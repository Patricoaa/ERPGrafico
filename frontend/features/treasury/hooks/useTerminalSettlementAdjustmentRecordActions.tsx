"use client"

import { useMemo, useState, type ReactNode } from "react"
import { Ban } from "lucide-react"
import { ActionConfirmModal, type BulkAction } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { ResolveReversedSaleModal } from "../components/ResolveReversedSaleModal"
import type { TerminalSettlementAdjustment } from "../types"
import type { TerminalSettlementAdjustmentActionsCtx } from "../terminalSettlementAdjustmentActions"
import { useTerminalSettlementAdjustmentMutations, useTerminalSettlementMutations } from "./useTerminalSettlements"

type Single = { kind: "reopen" | "resolve" | "dismiss"; adjustment: TerminalSettlementAdjustment }

/**
 * Ajuste de abono: diálogos de sus acciones, compartidos por la fila, el drawer y la barra masiva
 * (ADR-0171). Devuelve el contexto de las acciones y los diálogos que hay que montar una vez.
 */
export function useTerminalSettlementAdjustmentRecordActions(): {
    ctx: TerminalSettlementAdjustmentActionsCtx
    dialogs: ReactNode
    bulkActions: BulkAction<TerminalSettlementAdjustment>[]
} {
    const { can } = useAuth()
    const { reopenSettlement } = useTerminalSettlementMutations()
    const { dismissAdjustment } = useTerminalSettlementAdjustmentMutations()
    const [single, setSingle] = useState<Single | null>(null)
    const [bulk, setBulk] = useState<TerminalSettlementAdjustment[] | null>(null)

    const canReopen = can("treasury.reopen_terminalsettlement")
    const canResolve = can("treasury.resolve_terminalsettlementadjustment")

    const ctx = useMemo<TerminalSettlementAdjustmentActionsCtx>(
        () => ({
            onReopen: (adjustment) => setSingle({ kind: "reopen", adjustment }),
            onResolve: (adjustment) => setSingle({ kind: "resolve", adjustment }),
            onDismiss: (adjustment) => setSingle({ kind: "dismiss", adjustment }),
            canReopen,
            canResolve,
        }),
        [canReopen, canResolve],
    )

    const bulkActions = useMemo<BulkAction<TerminalSettlementAdjustment>[]>(
        () => [
            {
                key: "dismiss",
                label: "Descartar",
                icon: Ban,
                intent: "destructive",
                hidden: (items) => items.length === 0 || !canResolve || !items.every((a) => a.status === "OPEN"),
                onClick: (items) => setBulk(items),
            },
        ],
        [canResolve],
    )

    const dismiss = async (items: TerminalSettlementAdjustment[], notes: string) => {
        for (const a of items) {
            try {
                await dismissAdjustment({ id: a.id, notes })
            } catch {
                // The hook toasts the error; the rest of the selection goes on.
            }
        }
    }

    const close = (open: boolean) => { if (!open) setSingle(null) }
    const dialogs = (
        <>
            {single?.kind === "resolve" && single.adjustment.kind === "REVERSED_SALE" && (
                <ResolveReversedSaleModal adjustment={single.adjustment} open onOpenChange={close} />
            )}
            {single?.kind === "reopen" && (
                <ActionConfirmModal
                    open
                    onOpenChange={close}
                    title={`Reabrir abono ${single.adjustment.settlement_display_id}`}
                    description="Se anula el ingreso al banco y se revierte el asiento; el abono vuelve a borrador, se recalcula con lo que informa TUU y hay que confirmarlo de nuevo."
                    variant="warning"
                    confirmText="Reabrir abono"
                    requireReason
                    onConfirm={async (reason) => {
                        const { adjustment } = single
                        setSingle(null)
                        try {
                            await reopenSettlement({ id: adjustment.settlement, reason: reason ?? "" })
                        } catch {
                            // The hook toasts the error.
                        }
                    }}
                />
            )}
            {single?.kind === "dismiss" && (
                <ActionConfirmModal
                    open
                    onOpenChange={close}
                    title={`Descartar ${single.adjustment.display_id}`}
                    description="El ajuste se cierra sin contabilidad. Indique por qué."
                    variant="destructive"
                    confirmText="Descartar ajuste"
                    requireReason
                    onConfirm={async (reason) => {
                        const { adjustment } = single
                        setSingle(null)
                        await dismiss([adjustment], reason ?? "")
                    }}
                />
            )}
            {bulk && (
                <ActionConfirmModal
                    open
                    onOpenChange={(open) => { if (!open) setBulk(null) }}
                    title={`Descartar ${bulk.length} ajustes`}
                    description="Los ajustes se cierran sin contabilidad. Indique por qué: el motivo queda en todos."
                    variant="destructive"
                    confirmText="Descartar ajustes"
                    requireReason
                    onConfirm={async (reason) => {
                        const items = bulk
                        setBulk(null)
                        await dismiss(items, reason ?? "")
                    }}
                />
            )}
        </>
    )

    return { ctx, dialogs, bulkActions }
}
