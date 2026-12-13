import { deriveF29Phase, type TaxPeriod } from "@/features/tax"
import type { AccountingPeriod } from "../types"

export const MONTH_NAMES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"] as const

/** One month of `GET /tax/accounting-periods/overview/` (ADR-0216). */
export interface ClosingMonth {
    month: number
    tax: TaxPeriod | null
    acct: AccountingPeriod | null
    draft_entries_count: number
    draft_invoices_count: number
}

export interface CycleState {
    key: "none" | "prior" | "payment" | "close" | "waiting" | "tasks" | "ready" | "done"
    /** Full label, for the panels and the accessible name. */
    label: string
    /** Label that fits a month card. */
    short: string
    intent: "neutral" | "info" | "success" | "warning" | "destructive"
}

const NONE: CycleState = { key: "none", label: "Sin iniciar", short: "—", intent: "neutral" }
const DONE: CycleState = { key: "done", label: "Cerrado", short: "Cerrado", intent: "success" }

export function taxCycleState(m: ClosingMonth): CycleState {
    if (!m.tax && !m.acct) return NONE
    const phase = deriveF29Phase(m.tax)
    if (phase === "done") return DONE
    if (phase === "payment") return { key: "payment", label: "Por pagar", short: "Pagar", intent: "info" }
    if (phase === "close") {
        const paid = Number(m.tax?.declaration_summary?.vat_to_pay ?? 0) > 0
        const label = paid ? "Pagado" : "Declarado"
        return { key: "close", label, short: label, intent: "info" }
    }
    return { key: "prior", label: "Por declarar", short: "Declarar", intent: "warning" }
}

/** Mirrors `AccountingPeriodService.close_period`: F29 closed first, then no drafts. */
export function accountingCycleState(m: ClosingMonth): CycleState {
    if (!m.acct) return NONE
    if (m.acct.status === "CLOSED") return DONE
    if (m.tax?.status !== "CLOSED") return { key: "waiting", label: "Espera F29", short: "Espera", intent: "neutral" }
    const tasks = m.draft_entries_count + m.draft_invoices_count
    if (tasks > 0) {
        return { key: "tasks", label: "Tareas pendientes", short: `${tasks} ${tasks === 1 ? "tarea" : "tareas"}`, intent: "destructive" }
    }
    return { key: "ready", label: "Por cerrar", short: "Cerrar", intent: "warning" }
}

export function closedCounts(months: readonly ClosingMonth[]) {
    return {
        tax: months.filter((m) => m.tax?.status === "CLOSED").length,
        acct: months.filter((m) => m.acct?.status === "CLOSED").length,
    }
}

/** Every existing period closed, with at least one of each cycle (not necessarily 12). */
export function canCloseYear(months: readonly ClosingMonth[]): boolean {
    const tax = months.flatMap((m) => (m.tax ? [m.tax] : []))
    const acct = months.flatMap((m) => (m.acct ? [m.acct] : []))
    return tax.length > 0 && acct.length > 0 && [...tax, ...acct].every((p) => p.status === "CLOSED")
}

/** First month with a pending closing; otherwise the current month, or the last one with periods. */
export function defaultMonth(months: readonly ClosingMonth[], year: number, today: { year: number; month: number }): number {
    const pending = months.find((m) => (m.tax || m.acct) && (m.tax?.status !== "CLOSED" || m.acct?.status !== "CLOSED"))
    if (pending) return pending.month
    if (year === today.year) return today.month
    const last = [...months].reverse().find((m) => m.tax || m.acct)
    return last?.month ?? 1
}

export function nextStep(m: ClosingMonth): string {
    if (!m.tax && !m.acct) return "Período sin iniciar"
    if (m.acct?.status === "CLOSED" && m.tax?.status === "CLOSED") return "Tributario y contable cerrados"
    if (m.tax?.status !== "CLOSED") return "Siguiente paso: cerrar el ciclo tributario"
    return "Siguiente paso: cerrar la contabilidad"
}
