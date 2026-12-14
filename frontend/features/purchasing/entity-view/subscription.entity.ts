import { CalendarClock } from "lucide-react"
import { defineEntity, formatDate } from "@/components/entity-view"
import type { Subscription } from "../hooks/useSubscriptions"

function paymentSchedule(sub: Subscription): string {
    if (sub.payment_day_type === "FIXED_DAY" && sub.payment_day) {
        return `${sub.recurrence_display}, día ${sub.payment_day}`
    }
    if (sub.payment_day_type === "INTERVAL" && sub.payment_interval_days) {
        return `Cada ${sub.payment_interval_days} días`
    }
    return sub.recurrence_display
}

/** Qué va a pasar con la próxima OC: cuándo se genera y cómo queda, o por qué no se genera. */
function nextOrderLine(sub: Subscription): string {
    if (sub.next_order_date) {
        const kind = sub.is_variable_amount ? "OC en borrador" : "OC automática"
        return `${kind} el ${formatDate(sub.next_order_date)}`
    }
    return sub.status === "PAUSED" ? "Pausada: no genera OC" : "No genera más OC"
}

/** Suscripción (ADR-0087 oleada A2; contrato propio desde ADR-0215). */
export const subscriptionEntity = defineEntity<Subscription>()((f) => ({
    label: "inventory.subscription",
    fields: {
        productName: f.text("product_name", { label: "Producto" }),
        status: f.status((s) => ({ status: s.status, label: s.status_display }), { label: "Estado" }),
        amount: f.money("amount", { label: "Monto neto" }),
        supplier: f.contact((s) => ({ id: s.supplier_id, name: s.supplier_name }), { label: "Proveedor" }),
        nextOrderDate: f.date("next_order_date", { label: "Próxima OC", orderBy: "next_order_date" }),
        nextPeriodDate: f.date("next_period_date", { label: "Próximo período", orderBy: "next_period_date" }),
        nextOrderLine: f.text(nextOrderLine, { label: "Generación de OC" }),
        frequency: f.text(paymentSchedule, { label: "Frecuencia", tone: "secondary" }),
        // Grouping dimension only (search "Período"); the column shows the full schedule.
        period: f.text("recurrence_display", { label: "Período" }),
    },
    // ADR-0158 §3, client mode: the server filters, the browser sorts the loaded rows.
    query: {
        search: { placeholder: "Buscar suscripciones…" },
        filters: {
            date: { label: "Fecha", control: "date", paramFrom: "date_from", paramTo: "date_to" },
            status: { field: "status", control: "single", options: [{ value: "ACTIVE", label: "Activo" }, { value: "PAUSED", label: "Pausado" }, { value: "CANCELLED", label: "Cancelado" }, { value: "EXPIRED", label: "Vencido" }] },
        },
        sort: { fields: ["nextPeriodDate", "nextOrderDate", "productName", "supplier", "amount", "period", "status"], default: "nextPeriodDate" },
        groupBy: { fields: ["status", "period", "supplier"] },
        views: [
            { id: "all", label: "Todas" },
            { id: "active", label: "Activas", filters: { status: "ACTIVE" } },
            { id: "paused", label: "Pausadas", filters: { status: "PAUSED" } },
        ],
    },
}))

export const subscriptionViews = subscriptionEntity.views({
    table: { columns: ["productName", "status", "amount", "supplier", "nextOrderDate", "nextPeriodDate", "frequency"] },
    card: {
        rail: { status: (r) => r.status },
        media: { iconFor: () => CalendarClock, tone: (r) => (r.status === "ACTIVE" ? "info" : r.status === "PAUSED" ? "warning" : "muted") },
        title: "productName",
        subtitle: ["supplier", "frequency"],
        highlights: ["nextOrderLine"],
        trailing: ["status"],
        footer: { value: "amount", align: "end" },
        muted: (r) => r.status === "CANCELLED" || r.status === "EXPIRED",
    },
})
