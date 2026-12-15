import { defineEntity, type StatusValue } from "@/components/entity-view"
import type { BadgeIntent } from "@/lib/badge-resolvers"
import type {
    TerminalSettlementAdjustment, TerminalSettlementAdjustmentKind, TerminalSettlementAdjustmentStatus,
} from "../types"

export const TERMINAL_ADJUSTMENT_KIND_LABELS: Record<TerminalSettlementAdjustmentKind, string> = {
    LATE_PAYOUT: "Pago tardío",
    REVERSED_SALE: "Venta anulada tras abonar",
}

export const TERMINAL_ADJUSTMENT_STATUS_LABELS: Record<TerminalSettlementAdjustmentStatus, string> = {
    OPEN: "Abierto",
    RESOLVED: "Resuelto",
    DISMISSED: "Descartado",
}

const STATUS_INTENTS: Record<TerminalSettlementAdjustmentStatus, BadgeIntent> = {
    OPEN: "warning",
    RESOLVED: "success",
    DISMISSED: "neutral",
}

export function terminalAdjustmentStatus(status: TerminalSettlementAdjustmentStatus): StatusValue {
    return { status: status.toLowerCase(), label: TERMINAL_ADJUSTMENT_STATUS_LABELS[status], intent: STATUS_INTENTS[status] }
}

/** Mesa de ajustes de abonos (ADR-0224, fase 3): incidencias de abonos ya confirmados. */
export const terminalSettlementAdjustmentEntity = defineEntity<TerminalSettlementAdjustment>()((f) => ({
    label: "treasury.terminalsettlementadjustment",
    fields: {
        code: f.code("display_id", { label: "Ajuste" }),
        createdAt: f.date("created_at", { label: "Detectado" }),
        kind: f.text((a) => TERMINAL_ADJUSTMENT_KIND_LABELS[a.kind], { label: "Tipo" }),
        provider: f.text("provider_name", { label: "Proveedor" }),
        settlement: f.code("settlement_display_id", { label: "Abono" }),
        externalId: f.code("settlement_external_id", { label: "ID TUU" }),
        sale: f.code("sale_display_id", { label: "Venta" }),
        amount: f.money("amount", { label: "Monto" }),
        applied: f.code((a) => a.applied_settlement_display_id, { label: "Descontado en" }),
        status: f.status((a) => terminalAdjustmentStatus(a.status), { label: "Estado" }),
    },
    query: {
        search: false,
        filters: {
            provider: { field: "provider", control: "single", options: "remote" },
            kind: {
                field: "kind",
                control: "single",
                options: [
                    { value: "LATE_PAYOUT", label: "Pago tardío" },
                    { value: "REVERSED_SALE", label: "Venta anulada tras abonar" },
                ],
            },
            status: {
                field: "status",
                control: "single",
                options: [
                    { value: "OPEN", label: "Abierto" },
                    { value: "RESOLVED", label: "Resuelto" },
                    { value: "DISMISSED", label: "Descartado" },
                ],
            },
        },
        views: [
            { id: "open", label: "Abiertos", filters: { status: "OPEN" } },
            { id: "all", label: "Todos" },
        ],
    },
}))

export const terminalSettlementAdjustmentViews = terminalSettlementAdjustmentEntity.views({
    table: {
        columns: ["code", "createdAt", "kind", "provider", "settlement", "externalId", "sale", "amount", "applied", "status"],
        primary: "code",
    },
    card: {
        rail: { status: (r) => r.status },
        title: "code",
        subtitle: ["kind"],
        trailing: ["amount"],
        meta: ["settlement", "sale", "provider", "applied", "status"],
    },
})
