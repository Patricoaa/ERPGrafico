import { describe, expect, it } from "vitest"
import { paymentPartError, paymentPartsPayload } from "../paymentParts"

const part = (over = {}) => ({ method: "CASH", amount: 500, paymentMethodId: 3, treasuryAccountId: "7", ...over })

describe("paymentPartsPayload", () => {
    it("usa los nombres que lee el servidor", () => {
        expect(paymentPartsPayload([part(), part({ method: "TRANSFER", paymentMethodId: 4, isPending: true })])).toEqual([
            { method: "CASH", amount: 500, payment_method_id: 3, treasury_account_id: "7", is_pending: false },
            { method: "TRANSFER", amount: 500, payment_method_id: 4, treasury_account_id: "7", is_pending: true },
        ])
    })

    it("lleva el cheque y las cuotas solo con su medio, y omite las partes sin monto", () => {
        const extras = { checkNumber: "77", checkBankId: 2, checkDueDate: "2027-01-30", installments: 3 }
        const base = { amount: 500, payment_method_id: 3, treasury_account_id: "7", is_pending: false }
        expect(paymentPartsPayload([
            part({ ...extras, method: "CHECK" }), part({ ...extras, method: "CREDIT_CARD" }), part({ ...extras }), part({ amount: 0 }),
        ])).toEqual([
            { ...base, method: "CHECK", check_number: "77", check_bank_id: 2, check_due_date: "2027-01-30" },
            { ...base, method: "CREDIT_CARD", installments: 3 },
            { ...base, method: "CASH" },
        ])
    })
})

describe("paymentPartError", () => {
    it.each([
        [part(), null],
        [part({ method: "" }), "debe seleccionar un método de pago."],
        [part({ treasuryAccountId: null }), "debe seleccionar una cuenta."],
        [part({ method: "CREDIT_BALANCE", treasuryAccountId: null }), null],
        [part({ method: "CHECK" }), "debe ingresar el N° de Cheque."],
        [part({ method: "CHECK", checkNumber: "77" }), "debe seleccionar el banco del cheque."],
        [part({ method: "CHECK", checkNumber: "77", checkBankId: 2 }), null],
    ])("%o", (value, expected) => {
        expect(paymentPartError(value)).toBe(expected)
    })
})
