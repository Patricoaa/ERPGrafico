import { defineEntity } from "@/components/entity-view"
import type { Subscription } from "../hooks/useSubscriptions"

function paymentSchedule(sub: Subscription): string {
    if (sub.payment_day_type === "FIXED_DAY" && sub.payment_day) {
        return `Día ${sub.payment_day} de cada ${sub.recurrence_display.toLowerCase()}`
    }
    if (sub.payment_day_type === "INTERVAL" && sub.payment_interval_days) {
        return `Cada ${sub.payment_interval_days} días`
    }
    return sub.recurrence_display
}

/** Contrato recurrente (ADR-0087 oleada A2; contrato propio desde ADR-0215). */
export const subscriptionEntity = defineEntity<Subscription>()((f) => ({
    label: "inventory.subscription",
    fields: {
        productName: f.text("product_name", { label: "Producto" }),
        status: f.status((s) => ({ status: s.status, label: s.status_display }), { label: "Estado" }),
        amount: f.money("amount", { label: "Monto neto" }),
        supplier: f.contact((s) => ({ id: s.supplier_id, name: s.supplier_name }), { label: "Proveedor" }),
        nextPeriodDate: f.value("dueDate", (s) => ({ date: s.next_period_date, open: s.status === "ACTIVE" }), { label: "Próxima OC", orderBy: "next_period_date" }),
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
        sort: { fields: ["nextPeriodDate", "productName", "supplier", "amount", "period", "status"], default: "nextPeriodDate" },
        groupBy: { fields: ["status", "period", "supplier"] },
        views: [
            { id: "all", label: "Todas" },
            { id: "active", label: "Activas", filters: { status: "ACTIVE" } },
            { id: "paused", label: "Pausadas", filters: { status: "PAUSED" } },
        ],
    },
}))

export const subscriptionViews = subscriptionEntity.views({
    table: { columns: ["productName", "status", "amount", "supplier", "nextPeriodDate", "frequency"] },
    card: { rail: { status: (r) => r.status }, title: "productName", subtitle: ["supplier", "frequency"], meta: ["nextPeriodDate"], trailing: ["status", "amount"] },
})
