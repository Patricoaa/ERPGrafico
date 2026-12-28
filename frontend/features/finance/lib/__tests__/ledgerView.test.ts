import { describe, expect, it } from "vitest"

import { ledgerView, parseLedgerView } from "../ledgerView"

/** ADR-0259: el informe abre la cuenta en su libro mayor con el mismo período. */
describe("ledgerView", () => {
    it("lleva el período de ida y vuelta", () => {
        const range = { from: new Date(2026, 0, 1), to: new Date(2026, 11, 28) }
        expect(ledgerView(range)).toBe("ledger:2026-01-01:2026-12-28")
        expect(parseLedgerView(ledgerView(range))).toEqual({ range })
    })

    it("sin período completo abre el libro mayor sin rango", () => {
        expect(ledgerView({ from: new Date(2026, 0, 1) })).toBe("ledger")
        expect(parseLedgerView("ledger")).toEqual({})
    })

    it("ignora otras vistas y descarta rangos no válidos", () => {
        expect(parseLedgerView(undefined)).toBeNull()
        expect(parseLedgerView("execution")).toBeNull()
        expect(parseLedgerView("ledger:2026-13-01:2026-12-28")).toEqual({})
        expect(parseLedgerView("ledger:2026-12-28:2026-01-01")).toEqual({})
    })
})
