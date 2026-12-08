import { describe, it, expect } from "vitest"
import { resolveRegistryActions } from "@/features/documents"
import { saleOrderActions } from "../actions"

const PERMS = ["billing.add_invoice"]
const noteState = (invoices: Record<string, unknown>[], status = "CONFIRMED") => {
    const r = resolveRegistryActions(saleOrderActions, { status, invoices } as never, PERMS)
        .find((x) => x.action.id === "create-credit-note")
    return r ? { visible: true, disabled: r.disabled } : { visible: false, disabled: false }
}

describe("sale order credit/debit note availability", () => {
    it("is hidden without a correctable DTE", () => {
        expect(noteState([]).visible).toBe(false)
        expect(noteState([{ dte_type: "NOTA_CREDITO", status: "POSTED" }]).visible).toBe(false)
    })

    it("is hidden for cancelled orders", () => {
        expect(noteState([{ dte_type: "FACTURA", status: "POSTED" }], "CANCELLED").visible).toBe(false)
    })

    it("is disabled while the document is a draft", () => {
        expect(noteState([{ dte_type: "FACTURA", status: "DRAFT" }])).toEqual({ visible: true, disabled: true })
    })

    it("is enabled for a posted COMPROBANTE_PAGO (48) without folio", () => {
        expect(noteState([{ dte_type: "COMPROBANTE_PAGO", status: "POSTED", number: "" }])).toEqual({ visible: true, disabled: false })
    })

    it("a posted note alone does not enable it", () => {
        expect(noteState([{ dte_type: "FACTURA", status: "DRAFT" }, { dte_type: "NOTA_CREDITO", status: "POSTED", number: "9" }]).disabled).toBe(true)
    })
})

describe("register-merchandise-return availability on credit notes", () => {
    const RETURN_PERMS = ["inventory.add_stockmove"]
    const hasReturnAction = (doc: Record<string, unknown>) =>
        resolveRegistryActions(saleOrderActions, doc as never, RETURN_PERMS)
            .some((r) => r.action.id === "register-merchandise-return")

    it("hides return action when credit note only has non-stockable manufacturables", () => {
        expect(hasReturnAction({
            dte_type: "NOTA_CREDITO",
            status: "POSTED",
            lines: [{ product_type: "MANUFACTURABLE", track_inventory: false, quantity: 3, quantity_delivered: 0 }],
        })).toBe(false)
    })

    it("hides return action in mixed note when only non-stockable lines remain pending", () => {
        expect(hasReturnAction({
            dte_type: "NOTA_CREDITO",
            status: "POSTED",
            lines: [
                { product_type: "STORABLE", track_inventory: true, quantity: 2, quantity_delivered: 2 },
                { product_type: "MANUFACTURABLE", track_inventory: false, quantity: 1, quantity_delivered: 0 },
            ],
        })).toBe(false)
    })

    it("enables return action when a stocked manufacturable has pending quantity", () => {
        expect(hasReturnAction({
            dte_type: "NOTA_CREDITO",
            status: "POSTED",
            lines: [{ product_type: "MANUFACTURABLE", track_inventory: true, quantity: 3, quantity_delivered: 1 }],
        })).toBe(true)
    })
})
