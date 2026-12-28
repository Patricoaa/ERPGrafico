import { describe, expect, it } from "vitest"
import type { PaymentData } from "@/features/treasury"
import { purchasePaymentError, purchasePaymentFields } from "../purchasePayment"

const cash = { method: "CASH", amount: 190, paymentMethodId: 3, treasuryAccountId: "7" } as const
const check = { method: "CHECK", amount: 1000, paymentMethodId: 4, treasuryAccountId: "8", checkNumber: "77", checkBankId: 2 } as const
const several: PaymentData = { ...check, amount: 1190, payments: [cash, check] }

describe("pago de una OC", () => {
    it("envía cada medio con su monto", () => {
        const fields = purchasePaymentFields(several)
        expect(fields).toMatchObject({ payment_method: "CASH", amount: "1190" })
        expect(JSON.parse(fields.payments)).toEqual([
            { method: "CASH", amount: 190, payment_method_id: 3, treasury_account_id: "7", is_pending: false },
            { method: "CHECK", amount: 1000, payment_method_id: 4, treasury_account_id: "8", is_pending: false, check_number: "77", check_bank_id: 2 },
        ])
    })

    it("con un solo medio usa los campos de siempre", () => {
        expect(purchasePaymentFields({ ...check })).toEqual({
            payment_method: "CHECK", amount: "1000", payment_is_pending: "false", payment_type: "OUTBOUND",
            treasury_account_id: "8", payment_method_id: "4", check_number: "77", check_bank_id: "2",
        })
    })

    it("sin monto queda a crédito", () => {
        expect(purchasePaymentFields({ ...cash, amount: 0, payments: [] })).toEqual({ payment_method: "CREDIT", amount: "0" })
    })

    it("acepta cheque y señala el pago que está incompleto", () => {
        expect(purchasePaymentError({ ...check })).toBeNull()
        expect(purchasePaymentError(several)).toBeNull()
        expect(purchasePaymentError({ ...cash, method: null })).toBe("Debe seleccionar un método de pago.")
        expect(purchasePaymentError({ ...several, payments: [cash, { ...check, checkNumber: undefined }] }))
            .toBe("Pago #2: debe ingresar el N° de Cheque.")
    })
})
