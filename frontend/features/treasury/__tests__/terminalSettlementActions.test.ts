import { describe, expect, it, vi } from "vitest"
import { terminalSettlementActions, isCancellable, type TerminalSettlementActionsCtx } from "../terminalSettlementActions"
import type { TerminalSettlement } from "../types"

const ctx: TerminalSettlementActionsCtx = {
    onConfirm: vi.fn(), onReopen: vi.fn(), onCancel: vi.fn(),
    canConfirm: true, canReopen: true, canCancel: true,
}
const row = (over: Partial<TerminalSettlement>) =>
    ({ id: 1, status: "DRAFT", source: "AUTO", is_complete: true, supplier_invoice: null, ...over }) as TerminalSettlement

const names = (s: TerminalSettlement, c = ctx) =>
    terminalSettlementActions.structured(s, c).map((a) => ("action" in a ? a.action : "sep"))

describe("terminalSettlementActions", () => {
    it("offers confirm on a draft; an automatic draft cannot be annulled", () => {
        expect(names(row({}))).toEqual(["post"])
        expect(names(row({ source: "MANUAL" }))).toEqual(["post", "annul"])
    })

    it("offers reopen and annul on a confirmed abono", () => {
        expect(names(row({ status: "CONFIRMED" }))).toEqual(["reopen", "annul"])
        expect(isCancellable(row({ status: "CANCELLED" }))).toBe(false)
    })

    it("blocks confirm on an incomplete draft and reopen/annul once invoiced", () => {
        const [confirm] = terminalSettlementActions.structured(row({ is_complete: false }), ctx)
        expect(confirm).toMatchObject({ disabled: true })
        const invoiced = terminalSettlementActions.structured(row({ status: "CONFIRMED", supplier_invoice: 9 }), ctx)
        expect(invoiced.every((a) => "disabled" in a && a.disabled)).toBe(true)
    })

    it("dims every action without its permission", () => {
        const denied = { ...ctx, canConfirm: false, canReopen: false, canCancel: false }
        expect(terminalSettlementActions.structured(row({}), denied)[0]).toMatchObject({ disabled: true })
        expect(terminalSettlementActions.structured(row({ status: "CONFIRMED" }), denied).every((a) => "disabled" in a && a.disabled)).toBe(true)
    })
})
