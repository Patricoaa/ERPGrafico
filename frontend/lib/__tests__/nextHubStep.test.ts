import { describe, expect, it } from "vitest"

import { nextHubStep } from "../workflow-status"

/** Fase 3b (#656): el hub nombra la etapa siguiente en palabras. */
describe("nextHubStep", () => {
    it("everything complete → Completo", () => {
        expect(nextHubStep({ origin: "success", billing: "success", treasury: "success", logistics: "success" })).toEqual({ label: "Completo", tone: "done" })
    })

    it("skips complete and not-applicable stages, naming the first incomplete one in canonical order", () => {
        expect(nextHubStep({ origin: "success", production: "not_applicable", billing: "success", treasury: "active", logistics: "neutral" }).label).toBe("Por cobrar")
        expect(nextHubStep({ origin: "success", billing: "neutral", treasury: "neutral", logistics: "neutral" }).label).toBe("Por facturar")
        expect(nextHubStep({ origin: "success", billing: "success", treasury: "success", logistics: "active" }).label).toBe("Por despachar")
    })

    it("a draft invoice without folio asks to issue it, not to invoice again (P1-6)", () => {
        const stages = { origin: "success", billing: "neutral", treasury: "neutral", logistics: "neutral" }
        expect(nextHubStep({ ...stages, billingFolioPending: true })).toEqual({ label: "Falta emitir factura", tone: "attention" })
        expect(nextHubStep({ ...stages, billingFolioPending: false }).label).toBe("Por facturar")
    })

    it("a draft origin asks to confirm", () => {
        expect(nextHubStep({ origin: "neutral", billing: "neutral" })).toEqual({ label: "Por confirmar", tone: "pending" })
    })

    it("production: a missing work order is an attention state, one in progress is not", () => {
        expect(nextHubStep({ origin: "success", production: "warning" })).toEqual({ label: "Falta crear OT", tone: "attention" })
        expect(nextHubStep({ origin: "success", production: "active" })).toEqual({ label: "En producción", tone: "pending" })
    })

    it("purchases say pay and receive; sales say collect and dispatch", () => {
        const stages = { origin: "success", billing: "success", treasury: "neutral", logistics: "neutral" }
        expect(nextHubStep(stages, "purchases").label).toBe("Por pagar")
        expect(nextHubStep({ ...stages, treasury: "success" }, "purchases").label).toBe("Por recibir")
        expect(nextHubStep(stages, "sales").label).toBe("Por cobrar")
    })

    it("a cancelled origin has no next step", () => {
        expect(nextHubStep({ origin: "destructive", billing: "neutral" })).toEqual({ label: "Anulado", tone: "cancelled" })
    })

    it("missing stage data is treated as nothing to do, not as pending", () => {
        expect(nextHubStep({}).label).toBe("Completo")
    })
})
