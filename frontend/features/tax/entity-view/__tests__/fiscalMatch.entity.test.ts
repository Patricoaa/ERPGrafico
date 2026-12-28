import { describe, expect, it } from "vitest"
import type { FiscalMatchListItem } from "../../types/fiscalMatch"
import { groupCode, matchReason, rcvPart, tuuPart } from "../fiscalMatch.entity"

const row = (over: Partial<FiscalMatchListItem> = {}): FiscalMatchListItem => ({
    id: 1,
    direction: "sale",
    status: "MATCHED",
    status_display: "Cuadrado",
    erp_state: "MATCHED",
    tuu_state: "MATCHED",
    rcv_state: "MATCHED",
    dte_type: 33,
    issue_date: "2026-11-10",
    erp_amount: "80000.00",
    tuu_amount: "80000.00",
    rcv_amount: "80000.00",
    invoice: { id: 7, display_id: "FACV-1532" },
    terminal_sales: [],
    rcv_documents: [{ id: 9, folio: "1532" }],
    notice: "",
    closed_period_alert: false,
    issue_error: "",
    ...over,
})

describe("groupCode", () => {
    it("usa el folio del ERP y, sin documento, los del SII", () => {
        expect(groupCode(row())).toBe("FACV-1532")
        expect(groupCode(row({ invoice: null }))).toBe("Folio 1532")
        expect(groupCode(row({ invoice: null, rcv_documents: ["1", "2", "3"].map((folio, id) => ({ id, folio })) }))).toBe("Folio 1, 2, …")
        expect(groupCode(row({ invoice: null, rcv_documents: [] }))).toBe("Sin documento")
    })
})

describe("matchReason", () => {
    it.each<[string | null, Partial<FiscalMatchListItem>]>([
        ["SII difiere en $1.000", { status: "DIFF", rcv_state: "DIFF", rcv_amount: "79000.00" }],
        ["RUT distinto en el SII", { status: "DIFF", rcv_state: "DIFF" }],
        ["Revisar pago TUU", { status: "DIFF", tuu_state: "DIFF", tuu_amount: "79000.00" }],
        ["Varios candidatos en SII", { status: "AMBIGUOUS", rcv_state: "AMBIGUOUS" }],
        ["Falta en TUU", { status: "MISSING_EXTERNAL", tuu_state: "MISSING" }],
        ["Falta en SII y TUU", { status: "MISSING_EXTERNAL", tuu_state: "MISSING", rcv_state: "MISSING" }],
        ["Esperando SII", { status: "PENDING", rcv_state: "PENDING" }],
        ["Documento en borrador", { status: "PENDING", erp_state: "PENDING", rcv_state: "PENDING" }],
        ["Esperando ERP", { status: "PENDING", erp_state: "PENDING", invoice: null }],
        [null, { status: "MATCHED" }],
        [null, { status: "MISSING_ERP", erp_state: "MISSING", invoice: null }],
        [null, { status: "EXCLUDED" }],
    ])("%s", (expected, over) => {
        expect(matchReason(row(over))).toBe(expected)
    })
})

describe("énfasis de los montos", () => {
    it("atenúa el que repite al ERP y destaca solo el que difiere", () => {
        expect(rcvPart(row()).emphasis).toBe("match")
        expect(rcvPart(row({ rcv_state: "DIFF", rcv_amount: "79000.00" })).emphasis).toBe("alert")
        // Mismo monto en advertencia: lo distinto es el RUT.
        expect(rcvPart(row({ rcv_state: "DIFF" })).emphasis).toBe("match")
        expect(tuuPart(row({ tuu_state: "DIFF" })).emphasis).toBe("alert")
        // Pago mixto: TUU cubre solo la parte con tarjeta.
        expect(tuuPart(row({ tuu_amount: "30000.00" })).emphasis).toBeUndefined()
        expect(rcvPart(row({ erp_amount: null })).emphasis).toBeUndefined()
    })
})
