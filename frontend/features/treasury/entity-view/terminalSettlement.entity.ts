import { defineEntity, toNumber, type StatusValue } from "@/components/entity-view"
import type { BadgeIntent } from "@/lib/badge-resolvers"
import type { TerminalSalePayout, TerminalSettlement, TerminalSettlementSource, TerminalSettlementStatus } from "../types"
import { terminalSalePaymentType } from "./terminalSale.entity"

export const TERMINAL_SETTLEMENT_STATUS_LABELS: Record<TerminalSettlementStatus, string> = {
    DRAFT: "Borrador",
    CONFIRMED: "Confirmado",
    CANCELLED: "Anulado",
}

const STATUS_INTENTS: Record<TerminalSettlementStatus, BadgeIntent> = {
    DRAFT: "info",
    CONFIRMED: "success",
    CANCELLED: "destructive",
}

export const TERMINAL_SETTLEMENT_SOURCE_LABELS: Record<TerminalSettlementSource, string> = {
    AUTO: "Automático",
    MANUAL: "Manual",
}

export function terminalSettlementStatus(status: TerminalSettlementStatus): StatusValue {
    return { status: status.toLowerCase(), label: TERMINAL_SETTLEMENT_STATUS_LABELS[status], intent: STATUS_INTENTS[status] }
}

/** Completeness of a draft: a missing commission blocks confirmation. Confirmed and cancelled ones are settled. */
export function terminalSettlementCompleteness(s: Pick<TerminalSettlement, "status" | "is_complete">): StatusValue {
    if (s.status !== "DRAFT") return { status: "settled", label: "—", intent: "neutral" }
    return s.is_complete
        ? { status: "complete", label: "Lista", intent: "success" }
        : { status: "incomplete", label: "Falta comisión", intent: "warning" }
}

/** Commission shown as a deduction. */
const negative = (amount: string | null): number | null =>
    amount === null ? null : -Math.abs(toNumber(amount) ?? 0)

/** Terminal settlements ("abonos", ADR-0224): built from TUU payouts or registered by hand. */
export const terminalSettlementEntity = defineEntity<TerminalSettlement>()((f) => ({
    label: "treasury.terminalsettlement",
    fields: {
        code: f.code("display_id", { label: "Abono", orderBy: "external_id" }),
        externalId: f.code("external_id", { label: "ID TUU", orderBy: "external_id" }),
        settlementDate: f.date("settlement_date", { label: "Fecha", orderBy: "settlement_date" }),
        provider: f.text("provider_name", { label: "Proveedor", orderBy: "provider__name" }),
        source: f.text((s) => TERMINAL_SETTLEMENT_SOURCE_LABELS[s.source], { label: "Origen", orderBy: "source" }),
        salesCount: f.number("sales_count", { label: "Ventas", orderBy: "sales_count" }),
        grossAmount: f.money("gross_amount", { label: "Bruto", orderBy: "gross_amount" }),
        commissionAmount: f.money((s) => negative(s.commission_amount), { label: "Comisión", orderBy: "commission_amount" }),
        netAmount: f.money("net_amount", { label: "Depósito", orderBy: "net_amount" }),
        completeness: f.status((s) => terminalSettlementCompleteness(s), { label: "Datos" }),
        openAdjustments: f.status(
            (s): StatusValue => (s.open_adjustments > 0
                ? { status: "adjustments", label: `${s.open_adjustments} ajuste${s.open_adjustments === 1 ? "" : "s"}`, intent: "warning" }
                : { status: "clean", label: "—", intent: "neutral" }),
            { label: "Ajustes", orderBy: "open_adjustments" },
        ),
        invoice: f.code((s) => s.supplier_invoice_number ?? "", { label: "Factura", sortable: false }),
        status: f.status((s) => terminalSettlementStatus(s.status), { label: "Estado", orderBy: "status" }),
    },
    query: {
        search: false,
        filters: {
            date: { field: "settlementDate", control: "date", paramFrom: "date_from", paramTo: "date_to", presets: ["today", "last_7_days", "this_week", "this_month", "this_quarter", "this_year"] },
            provider: { field: "provider", control: "single", options: "remote" },
            source: { field: "source", control: "single", options: [{ value: "AUTO", label: "Automático" }, { value: "MANUAL", label: "Manual" }] },
            status: {
                field: "status",
                control: "single",
                options: [
                    { value: "DRAFT", label: "Borrador" },
                    { value: "CONFIRMED", label: "Confirmado" },
                    { value: "CANCELLED", label: "Anulado" },
                ],
            },
        },
        sort: { fields: ["settlementDate", "provider", "source", "salesCount", "grossAmount", "commissionAmount", "netAmount", "openAdjustments", "status"] },
        views: [
            { id: "all", label: "Todos" },
            { id: "draft", label: "Por confirmar", filters: { status: "DRAFT" } },
            { id: "confirmed", label: "Confirmados", filters: { status: "CONFIRMED" } },
        ],
    },
}))

export const terminalSettlementViews = terminalSettlementEntity.views({
    table: {
        columns: [
            "code", "settlementDate", "externalId", "provider", "source", "salesCount",
            "grossAmount", "commissionAmount", "netAmount", "completeness", "openAdjustments", "invoice", "status",
        ],
        primary: "code",
    },
    card: {
        rail: { status: (r) => r.status },
        title: "code",
        subtitle: ["settlementDate"],
        trailing: ["netAmount"],
        meta: ["provider", "salesCount", "grossAmount", "commissionAmount", "completeness", "status"],
    },
})

// ─── Payouts of a settlement (embedded in TerminalSettlementDrawer) ──────────

const fixed = { sortable: false } as const

// No `label`: the row id is the payout's, not the sale's. The sales open from the Relations tab.
export const terminalSalePayoutEntity = defineEntity<TerminalSalePayout>()((f) => ({
    title: "Pagos del abono",
    fields: {
        sale: f.code("sale_display_id", { ...fixed, label: "Venta" }),
        transactionAt: f.date("transaction_at", { ...fixed, label: "Fecha venta", time: true }),
        paymentType: f.status((p) => terminalSalePaymentType(p.payment_type), { ...fixed, label: "Tipo" }),
        installment: f.number("installment_number", { ...fixed, label: "Cuota" }),
        amount: f.money("amount", { ...fixed, label: "Bruto" }),
        commission: f.money((p) => negative(p.commission), { ...fixed, label: "Comisión" }),
    },
}))

export const terminalSalePayoutViews = terminalSalePayoutEntity.views({
    table: { columns: ["sale", "transactionAt", "paymentType", "installment", "amount", "commission"], primary: "sale" },
})
