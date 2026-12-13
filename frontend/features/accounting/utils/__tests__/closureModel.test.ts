import { describe, expect, it } from "vitest"

import { accountingCycleState, canCloseYear, closedCounts, defaultMonth, taxCycleState, type ClosingMonth } from "../closureModel"
import type { AccountingPeriod } from "../../types"
import type { TaxPeriod } from "@/features/tax"

const acct = (status: AccountingPeriod["status"]) => ({ status }) as AccountingPeriod
const tax = (status: TaxPeriod["status"], summary?: Partial<NonNullable<TaxPeriod["declaration_summary"]>>) =>
    ({ status, declaration_summary: summary as TaxPeriod["declaration_summary"] }) as TaxPeriod
const month = (over: Partial<ClosingMonth> = {}): ClosingMonth => ({
    month: 1, tax: null, acct: null, draft_entries_count: 0, draft_invoices_count: 0, ...over,
})

describe("taxCycleState", () => {
    it("follows the F29 phase", () => {
        expect(taxCycleState(month()).key).toBe("none")
        expect(taxCycleState(month({ acct: acct("OPEN") })).key).toBe("prior")
        expect(taxCycleState(month({ tax: tax("OPEN", { vat_to_pay: 100, is_fully_paid: false }) })).key).toBe("payment")
        expect(taxCycleState(month({ tax: tax("OPEN", { vat_to_pay: 100, is_fully_paid: true }) })).label).toBe("Pagado")
        expect(taxCycleState(month({ tax: tax("OPEN", { vat_to_pay: 0, is_fully_paid: true }) })).label).toBe("Declarado")
        expect(taxCycleState(month({ tax: tax("CLOSED") })).key).toBe("done")
    })
})

describe("accountingCycleState", () => {
    it("waits for the F29 before reporting pending tasks", () => {
        const open = { acct: acct("OPEN"), draft_entries_count: 2 }
        expect(accountingCycleState(month({ ...open, tax: tax("OPEN") })).key).toBe("waiting")
        expect(accountingCycleState(month({ ...open, tax: tax("CLOSED") })).label).toBe("Tareas pendientes")
        expect(accountingCycleState(month({ ...open, tax: tax("CLOSED") })).short).toBe("2 tareas")
        expect(accountingCycleState(month({ acct: acct("OPEN"), tax: tax("CLOSED"), draft_invoices_count: 1 })).key).toBe("tasks")
        expect(accountingCycleState(month({ acct: acct("OPEN"), tax: tax("CLOSED") })).key).toBe("ready")
        expect(accountingCycleState(month({ acct: acct("CLOSED") })).key).toBe("done")
        expect(accountingCycleState(month()).key).toBe("none")
    })
})

describe("year helpers", () => {
    const closed = month({ month: 1, tax: tax("CLOSED"), acct: acct("CLOSED") })
    const open = month({ month: 2, tax: tax("OPEN"), acct: acct("OPEN") })

    it("allows closing the year when every existing period is closed", () => {
        expect(canCloseYear([closed, month({ month: 3 })])).toBe(true)
        expect(canCloseYear([closed, open])).toBe(false)
        expect(canCloseYear([month()])).toBe(false)
        expect(closedCounts([closed, open])).toEqual({ tax: 1, acct: 1 })
    })

    it("selects the first pending month", () => {
        const today = { year: 2026, month: 12 }
        expect(defaultMonth([closed, open], 2026, today)).toBe(2)
        expect(defaultMonth([closed], 2026, today)).toBe(12)
        expect(defaultMonth([closed], 2025, today)).toBe(1)
    })
})
