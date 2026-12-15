import { describe, expect, it } from "vitest"
import type { PartnerTransaction } from "@/features/contacts"
import { destinationSummary, type DistributionPartnerRow } from "../distributionPartner.entity"
import { partnerMovementDocument } from "../partnerMovement.entity"

const row = (over: Partial<DistributionPartnerRow>): DistributionPartnerRow => ({
    id: 1, partnerId: 1, partnerName: "Ana", gross: 0, offset: 0, net: 0,
    dividend: 0, reinvest: 0, retained: 0, loss: 0, ...over,
})
const tx = (over: Partial<PartnerTransaction>): PartnerTransaction => ({
    id: 1, partner: 1, partner_name: "Ana", transaction_type: "CAPITAL_CASH", transaction_type_display: "Aporte",
    amount: "1", date: "2026-01-01", description: "", journal_entry_id: 9, journal_entry_display: "AS-9",
    created_by: 1, created_by_name: "x", created_at: "2026-01-01T10:00:00Z", ...over,
})

describe("destinationSummary", () => {
    it("pone primero el destino mayor y abrevia el resto", () => {
        const s = destinationSummary(row({ net: 600, dividend: 100, reinvest: 300, retained: 200 }))
        expect(s?.primary).toMatch(/^Reinversión /)
        expect(s?.secondary).toMatch(/^Ret\. /)
        expect(s?.meta).toMatch(/^Div\. /)
    })
    it("en una pérdida muestra lo absorbido y sin reparto no hay nada", () => {
        expect(destinationSummary(row({ net: -500 }))?.primary).toBe("Pérdida absorbida")
        expect(destinationSummary(row({ net: 0 }))).toBeNull()
    })
})

describe("partnerMovementDocument", () => {
    it("prioriza el documento operativo sobre el asiento", () => {
        expect(partnerMovementDocument(tx({ treasury_movement: 4 }))).toEqual({ label: "treasury.treasurymovement", id: 4, display: "AS-9" })
        expect(partnerMovementDocument(tx({}))?.label).toBe("accounting.journalentry")
    })
    it("prioriza bienes > tesorería > resolución > asiento, y sin respaldo no hay enlace", () => {
        expect(partnerMovementDocument(tx({ stock_move: 5, treasury_movement: 6, distribution_resolution: 7 }))?.label).toBe("inventory.stockmove")
        expect(partnerMovementDocument(tx({ treasury_movement: 6, distribution_resolution: 7 }))?.label).toBe("treasury.treasurymovement")
        expect(partnerMovementDocument(tx({ distribution_resolution: 7 }))?.label).toBe("contacts.profitdistributionresolution")
        expect(partnerMovementDocument(tx({ journal_entry_id: 0 }))).toBeNull()
    })
    it("sin folio sigue siendo un enlace legible", () => {
        expect(partnerMovementDocument(tx({ journal_entry_display: "" }))?.display).toBe("Ver documento")
    })
})
