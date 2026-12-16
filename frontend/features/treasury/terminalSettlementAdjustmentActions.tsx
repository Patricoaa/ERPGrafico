import { createEntityActions, type StructuredAction } from "@/components/shared"
import type { TerminalSettlementAdjustment } from "./types"

export interface TerminalSettlementAdjustmentActionsCtx {
    onReopen: (a: TerminalSettlementAdjustment) => void
    onResolve: (a: TerminalSettlementAdjustment) => void
    onDismiss: (a: TerminalSettlementAdjustment) => void
    canReopen: boolean
    canResolve: boolean
}

/**
 * Acciones de un ajuste abierto (ADR-0224, fase 3). Pago tardío: reabrir su abono. Venta anulada:
 * registrar el descuento de TUU. Ambos se pueden descartar con motivo.
 */
export const terminalSettlementAdjustmentActions = createEntityActions<
    TerminalSettlementAdjustment,
    TerminalSettlementAdjustmentActionsCtx
>((a, ctx) => {
    if (a.status !== "OPEN") return []
    const actions: StructuredAction[] = []
    if (a.kind === "LATE_PAYOUT") {
        actions.push({
            action: "reopen",
            label: "Reabrir abono",
            onClick: () => ctx.onReopen(a),
            disabled: !ctx.canReopen || a.settlement_status !== "CONFIRMED",
            disabledReason: !ctx.canReopen ? "No tienes permiso para reabrir abonos" : "El abono ya no está confirmado",
        })
    } else {
        actions.push({
            action: "post",
            label: "Registrar descuento",
            onClick: () => ctx.onResolve(a),
            disabled: !ctx.canResolve,
            disabledReason: "No tienes permiso para resolver ajustes",
        })
    }
    actions.push({
        action: "annul",
        label: "Descartar ajuste",
        onClick: () => ctx.onDismiss(a),
        disabled: !ctx.canResolve,
        disabledReason: "No tienes permiso para resolver ajustes",
    })
    return actions
})
