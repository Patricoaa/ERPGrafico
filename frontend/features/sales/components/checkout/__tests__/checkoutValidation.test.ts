import { describe, expect, it } from "vitest"
import type { CheckoutPaymentData, SaleOrderLine } from "../../../types"
import { checkoutStepError, paidAmount, type CheckoutDraft, type CheckoutStepId } from "../checkoutValidation"

const line = (extra: Partial<SaleOrderLine> = {}) => ({ product: 7, product_type: "STORABLE", qty: 2, ...extra }) as SaleOrderLine
const workshop = line({ product_type: "MANUFACTURABLE" })
const cash: CheckoutPaymentData = { method: "CASH", amount: 1000, treasuryAccountId: 3, isPending: false }
const dte = { type: "BOLETA", number: "", date: "2026-12-29", attachment: null, isPending: false }
const part = { method: "CASH", amount: 500, treasuryAccountId: "3" }

const complete: CheckoutDraft = {
    lines: [line()], isSavedOrder: false, customerId: "9", isDefaultCustomer: false,
    dteData: dte, isFolioValid: true, isPeriodValid: true,
    deliveryData: { type: "IMMEDIATE", date: null }, paymentData: cash,
}
const split = (...payments: object[]) => ({ paymentData: { ...cash, payments: payments as CheckoutPaymentData["payments"] } })

describe("checkoutStepError", () => {
    it.each<CheckoutStepId>(["customer", "dte", "manufacturing", "delivery", "payment"])("deja pasar %s completo", (step) => {
        expect(checkoutStepError(step, complete)).toBeNull()
    })

    it.each<[CheckoutStepId, string, Partial<CheckoutDraft>, RegExp]>([
        ["customer", "sin cliente", { customerId: "" }, /seleccionar un cliente/],
        ["customer", "taller con cliente genérico", { lines: [workshop], isDefaultCustomer: true }, /cliente por defecto/],
        ["dte", "período cerrado", { isPeriodValid: false }, /periodo|período/i],
        ["dte", "folio usado", { isFolioValid: false }, /folio ya ha sido utilizado/],
        ["manufacturing", "sin configurar", { lines: [workshop] }, /1 productos sin configurar/],
        ["manufacturing", "taller agregado con cliente genérico", { lines: [{ ...workshop, manufacturing_data: { notes: "x" } }], isDefaultCustomer: true }, /vuelva al paso Cliente/],
        ["delivery", "solo servicios sin fecha", { lines: [line({ product_type: "SERVICE" })] }, /fecha de cumplimiento/],
        ["delivery", "programada sin fecha", { deliveryData: { type: "SCHEDULED", date: null } }, /fecha de entrega/],
        ["delivery", "parcial sin cantidades", { deliveryData: { type: "PARTIAL", date: "2027-01-10" } }, /al menos una cantidad/],
        ["payment", "sin medio", { paymentData: { ...cash, method: null } }, /método de pago/],
        ["payment", "sin cuenta", { paymentData: { ...cash, treasuryAccountId: null } }, /cuenta de destino/],
        ["payment", "cheque sin número", { paymentData: { ...cash, method: "CHECK" } }, /N° de Cheque/],
        ["payment", "cheque sin banco", { paymentData: { ...cash, method: "CHECK", checkNumber: "1" } }, /banco emisor/],
        ["payment", "dividido en uno", split(part), /al menos 2/],
        ["payment", "parte sin medio", split(part, { ...part, method: "" }), /Pago #2: método/],
        ["payment", "parte sin cuenta", split({ ...part, treasuryAccountId: null }, part), /Pago #1: debe seleccionar una cuenta/],
        ["payment", "parte en cheque sin banco", split(part, { ...part, method: "CHECK", checkNumber: "1" }), /Pago #2: debe seleccionar el banco/],
    ])("%s: %s", (step, _case, change, message) => {
        expect(checkoutStepError(step, { ...complete, ...change })).toMatch(message)
    })

    it("un pago a crédito no necesita cuenta", () => {
        expect(checkoutStepError("payment", { ...complete, paymentData: { ...cash, method: "CREDIT_BALANCE", treasuryAccountId: null } })).toBeNull()
    })
})

it("paidAmount suma los pagos divididos o usa el único", () => {
    expect(paidAmount(cash)).toBe(1000)
    expect(paidAmount(split(part, part).paymentData)).toBe(1000)
    expect(paidAmount({ ...cash, payments: [] })).toBe(1000)
})
