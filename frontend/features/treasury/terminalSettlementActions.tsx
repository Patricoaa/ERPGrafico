import { createEntityActions, type StructuredAction } from "@/components/shared"
import type { TerminalSettlement } from "./types"

/** What the actions read from an abono: the list row and the detail both satisfy it. */
export type TerminalSettlementRecord = TerminalSettlement

export interface TerminalSettlementActionsCtx {
    onConfirm: (s: TerminalSettlementRecord) => void
    onReopen: (s: TerminalSettlementRecord) => void
    onCancel: (s: TerminalSettlementRecord) => void
    canConfirm: boolean
    canReopen: boolean
    canCancel: boolean
}

export const INVOICED_REASON = "El abono ya está en una factura de comisiones: anule esa factura antes"

export const isConfirmed = (s: Pick<TerminalSettlementRecord, "status">) => s.status === "CONFIRMED"

/** Un abono sin confirmar se anula solo si es manual: uno automático se recalcula con la próxima importación. */
export const isCancellable = (s: Pick<TerminalSettlementRecord, "status" | "source">) =>
    isConfirmed(s) || (s.status === "DRAFT" && s.source === "MANUAL")

/**
 * Acciones de un abono (ADR-0224, ADR-0171): la misma definición en la fila, la tarjeta, el drawer y,
 * por selección, en la barra masiva. Los permisos son los propios de cada acción, no «editar».
 */
export const terminalSettlementActions = createEntityActions<TerminalSettlementRecord, TerminalSettlementActionsCtx>(
    (s, ctx) => {
        const invoiced = Boolean(s.supplier_invoice)
        const actions: StructuredAction[] = []
        if (s.status === "DRAFT") {
            actions.push({
                action: "post",
                label: "Confirmar abono",
                onClick: () => ctx.onConfirm(s),
                disabled: !ctx.canConfirm || !s.is_complete,
                disabledReason: !ctx.canConfirm
                    ? "No tienes permiso para confirmar abonos"
                    : "Faltan comisiones de algunas ventas: espere la próxima importación",
            })
        }
        if (s.status === "CONFIRMED") {
            actions.push({
                action: "reopen",
                label: "Reabrir abono",
                onClick: () => ctx.onReopen(s),
                disabled: !ctx.canReopen || invoiced,
                disabledReason: !ctx.canReopen ? "No tienes permiso para reabrir abonos" : INVOICED_REASON,
            })
        }
        if (isCancellable(s)) {
            actions.push({
                action: "annul",
                label: "Anular abono",
                onClick: () => ctx.onCancel(s),
                disabled: !ctx.canCancel || invoiced,
                disabledReason: invoiced ? INVOICED_REASON : "No tienes permiso para anular abonos",
            })
        }
        return actions
    },
)
