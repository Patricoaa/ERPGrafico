"use client"

import { useMemo, useState, type ReactNode } from "react"
import { Ban, Check, RotateCcw } from "lucide-react"
import { ActionConfirmModal, MoneyDisplay, type BulkAction } from "@/components/shared"
import { useAuth } from "@/contexts/AuthContext"
import { ConfirmTerminalSettlementModal } from "../components/ConfirmTerminalSettlementModal"
import {
    isCancellable,
    isConfirmed,
    type TerminalSettlementActionsCtx,
    type TerminalSettlementRecord,
} from "../terminalSettlementActions"
import { useTerminalSettlementMutations } from "./useTerminalSettlements"

type Kind = "confirm" | "reopen" | "cancel"

/**
 * Abono: confirmación y mutación de sus acciones, compartidas por la fila, el drawer y la barra masiva
 * (ADR-0171). Devuelve el contexto de las acciones y los diálogos que hay que montar una vez.
 */
export function useTerminalSettlementRecordActions(): {
    ctx: TerminalSettlementActionsCtx
    dialogs: ReactNode
    bulkActions: BulkAction<TerminalSettlementRecord>[]
} {
    const { can } = useAuth()
    const { cancelSettlement, reopenSettlement } = useTerminalSettlementMutations()
    const [single, setSingle] = useState<{ kind: Kind; settlement: TerminalSettlementRecord } | null>(null)
    const [bulk, setBulk] = useState<{ kind: Kind; items: TerminalSettlementRecord[] } | null>(null)

    const canConfirm = can("treasury.confirm_terminalsettlement")
    const canReopen = can("treasury.reopen_terminalsettlement")
    const canCancel = can("treasury.cancel_terminalsettlement")

    const ctx = useMemo<TerminalSettlementActionsCtx>(
        () => ({
            onConfirm: (settlement) => setSingle({ kind: "confirm", settlement }),
            onReopen: (settlement) => setSingle({ kind: "reopen", settlement }),
            onCancel: (settlement) => setSingle({ kind: "cancel", settlement }),
            canConfirm,
            canReopen,
            canCancel,
        }),
        [canConfirm, canReopen, canCancel],
    )

    const bulkActions = useMemo<BulkAction<TerminalSettlementRecord>[]>(
        () => [
            {
                key: "confirm",
                label: "Confirmar",
                icon: Check,
                intent: "success",
                hidden: (items) => items.length === 0 || !canConfirm || !items.every((s) => s.status === "DRAFT"),
                disabled: (items) => !items.every((s) => s.is_complete),
                onClick: (items) => setBulk({ kind: "confirm", items }),
            },
            {
                key: "reopen",
                label: "Reabrir",
                icon: RotateCcw,
                intent: "warning",
                hidden: (items) => items.length === 0 || !canReopen || !items.every(isConfirmed),
                disabled: (items) => items.some((s) => s.supplier_invoice),
                onClick: (items) => setBulk({ kind: "reopen", items }),
            },
            {
                key: "cancel",
                label: "Anular",
                icon: Ban,
                intent: "destructive",
                hidden: (items) => items.length === 0 || !canCancel || !items.every(isCancellable),
                disabled: (items) => items.some((s) => s.supplier_invoice),
                onClick: (items) => setBulk({ kind: "cancel", items }),
            },
        ],
        [canConfirm, canReopen, canCancel],
    )

    // Una a una: cada abono es su propio asiento y puede fallar solo (el hook avisa el error).
    const runBulk = async (kind: Kind, items: TerminalSettlementRecord[], reason: string) => {
        for (const s of items) {
            try {
                if (kind === "reopen") await reopenSettlement({ id: s.id, reason })
                else if (kind === "cancel") await cancelSettlement({ id: s.id, reason })
            } catch {
                // The hook toasts the error; the rest of the selection goes on.
            }
        }
    }

    const dialogs = (
        <>
            {single?.kind === "confirm" && (
                <ConfirmTerminalSettlementModal
                    settlement={single.settlement}
                    open
                    onOpenChange={(open) => { if (!open) setSingle(null) }}
                />
            )}
            {single?.kind === "reopen" && (
                <ActionConfirmModal
                    open
                    onOpenChange={(open) => { if (!open) setSingle(null) }}
                    title={`Reabrir abono ${single.settlement.display_id}`}
                    description="Se anula el ingreso al banco y se revierte el asiento. El abono vuelve a borrador, se recalcula con lo que informa TUU (pagos tardíos, ventas anuladas) y hay que confirmarlo de nuevo."
                    variant="warning"
                    confirmText="Reabrir abono"
                    requireReason
                    onConfirm={async (reason) => {
                        const { settlement } = single
                        setSingle(null)
                        await runBulk("reopen", [settlement], reason ?? "")
                    }}
                />
            )}
            {single?.kind === "cancel" && (
                <ActionConfirmModal
                    open
                    onOpenChange={(open) => { if (!open) setSingle(null) }}
                    title={`Anular abono ${single.settlement.display_id}`}
                    description={isConfirmed(single.settlement)
                        ? "Se anulará el ingreso al banco y se revertirá el asiento. Las ventas quedan libres: si es automático, se vuelve a armar con la próxima importación."
                        : "Se descartará el abono manual y sus ventas quedarán libres."}
                    variant="destructive"
                    confirmText="Anular abono"
                    requireReason={isConfirmed(single.settlement)}
                    onConfirm={async (reason) => {
                        const { settlement } = single
                        setSingle(null)
                        await runBulk("cancel", [settlement], reason ?? "")
                    }}
                />
            )}
            {bulk && <BulkDialog bulk={bulk} onClose={() => setBulk(null)} onRun={runBulk} />}
        </>
    )

    return { ctx, dialogs, bulkActions }
}

const BULK_COPY: Record<Kind, { title: string; confirmText: string; variant: "warning" | "destructive" | "default"; description: string }> = {
    confirm: {
        title: "Confirmar abonos",
        confirmText: "Confirmar abonos",
        variant: "default",
        description: "Se registra cada depósito en la cuenta de depósito por defecto del proveedor y su asiento.",
    },
    reopen: {
        title: "Reabrir abonos",
        confirmText: "Reabrir abonos",
        variant: "warning",
        description: "Se revierte el asiento y el ingreso de cada uno; vuelven a borrador y hay que confirmarlos de nuevo.",
    },
    cancel: {
        title: "Anular abonos",
        confirmText: "Anular abonos",
        variant: "destructive",
        description: "Se anula cada abono y sus ventas quedan libres.",
    },
}

function BulkDialog({
    bulk,
    onClose,
    onRun,
}: {
    bulk: { kind: Kind; items: TerminalSettlementRecord[] }
    onClose: () => void
    onRun: (kind: Kind, items: TerminalSettlementRecord[], reason: string) => Promise<void>
}) {
    const { confirmSettlement } = useTerminalSettlementMutations()
    const copy = BULK_COPY[bulk.kind]
    const total = bulk.items.reduce((sum, s) => sum + Number(s.net_amount), 0)
    const needsReason = bulk.kind === "reopen" || (bulk.kind === "cancel" && bulk.items.some(isConfirmed))
    return (
        <ActionConfirmModal
            open
            onOpenChange={(open) => { if (!open) onClose() }}
            title={`${copy.title} (${bulk.items.length})`}
            description={
                <>
                    {copy.description} Depósito total: <MoneyDisplay amount={total} />.
                </>
            }
            variant={copy.variant}
            confirmText={copy.confirmText}
            requireReason={needsReason}
            onConfirm={async (reason) => {
                onClose()
                if (bulk.kind === "confirm") {
                    for (const s of bulk.items) {
                        try {
                            await confirmSettlement({ id: s.id, paymentMethod: null })
                        } catch {
                            // The hook toasts the error; the rest of the selection goes on.
                        }
                    }
                    return
                }
                await onRun(bulk.kind, bulk.items, reason ?? "")
            }}
        />
    )
}
