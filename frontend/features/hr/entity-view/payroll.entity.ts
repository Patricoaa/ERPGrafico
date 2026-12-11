import { defineEntity } from "@/components/entity-view"
import type { Payroll } from "@/types/hr"

/** Payroll list (ADR-0087 oleada B5). Replaces payrollFields.ts (0 computed, 9 ad-hoc get()). */
export const payrollEntity = defineEntity<Payroll>()((f) => ({
    label: "hr.payroll",
    fields: {
        folio: f.code("display_id", { label: "Folio" }),
        employeeName: f.text((p) => p.employee_name, { label: "Empleado" }),
        // The employee leads; the period qualifies.
        employee: f.stack((p) => ({ primary: p.employee_name ?? "", secondary: p.period_label }), { label: "Empleado", sortable: false }),
        period: f.text("period_label", { label: "Período", tone: "secondary" }),
        totalHaberes: f.money("total_haberes", { label: "Haberes" }),
        netSalary: f.money("net_salary", { label: "Líquido" }),
        legalDeductionsWorker: f.money((p) => p.legal_deductions_worker ?? "0", { label: "Desc. Legales" }),
        employerContribution: f.money((p) => p.employer_contribution ?? "0", { label: "Aporte Patr." }),
        otherDeductions: f.money((p) => p.other_deductions ?? "0", { label: "Otros Desc." }),
        advancesTotal: f.money((p) => p.advances_total ?? "0", { label: "Anticipos" }),
        status: f.status((p) => ({ status: p.status, label: p.status_display }), { label: "Estado", emphasis: "exception" }),
        remunerationPaidStatus: f.status((p) => ({ status: p.remuneration_paid_status ?? "PENDING" }), { label: "Pago" }),
        previredPaidStatus: f.status((p) => ({ status: p.previred_paid_status ?? "PENDING" }), { label: "Previred" }),
    },
    // ADR-0158 §3, client mode: the server filters, the browser sorts.
    query: {
        search: { placeholder: "Buscar por empleado o período…", scopes: [{ label: "Año", param: "period_year" }] },
        filters: {
            date: { label: "Fecha", control: "date", paramFrom: "date_from", paramTo: "date_to" },
            status: { field: "status", control: "single", options: [{ value: "DRAFT", label: "Borrador" }, { value: "POSTED", label: "Contabilizado" }] },
        },
        sort: { fields: ["folio", "employeeName", "period", "totalHaberes", "netSalary", "status"] },
        groupBy: { fields: ["status", "period", "employeeName"] },
        views: [
            { id: "all", label: "Todas" },
            { id: "drafts", label: "Borradores", filters: { status: "DRAFT" } },
        ],
    },
}))

export const payrollViews = payrollEntity.views({
    table: {
        columns: ["folio", "employee", "totalHaberes", "netSalary", "status", "remunerationPaidStatus", "previredPaidStatus"],
        primary: "folio",
    },
    card: {
        rail: { status: (r) => r.status },
        title: "employeeName",
        subtitle: ["folio", "period"],
        trailing: ["netSalary"],
        meta: ["status", "remunerationPaidStatus", "previredPaidStatus"],
    },
})
