import { describe, expect, it } from "vitest"
import type { PaymentData } from "@/features/treasury"
import type { CheckoutLine, DTEData, PurchaseOrderAPI, ReceiptData } from "../../types"
import { draftOfOrder, dteOfOrder, newPurchaseDraft, purchaseFormData, purchaseStepError, type PurchaseCheckout } from "../purchaseCheckout"

const line: CheckoutLine = { product: 5, product_name: "Papel", quantity: 2, unit_cost: 1000, uom: 1, uom_name: "resma", tax_rate: 19 }
const dte: DTEData = { type: "FACTURA", number: "8", date: "2026-12-29", attachment: null, isPending: true }
const cash: PaymentData = { method: "CASH", amount: 2380, treasuryAccountId: "3", paymentMethodId: null }
const receipt: ReceiptData = { type: "IMMEDIATE", deliveryReference: "G-1", notes: "", partialQuantities: [], warehouseId: "4" }
const complete: PurchaseCheckout = {
    order: null, draft: newPurchaseDraft([line], "42", "4"), dteData: dte, isFolioValid: true, isPeriodValid: true, payment: cash,
}
const order = (extra: object) => ({ id: 10, supplier: { id: 42 }, supplier_name: "Papelera", warehouse: 3, lines: [], ...extra }) as unknown as PurchaseOrderAPI
const withLines = (lines: CheckoutLine[]) => ({ draft: { ...complete.draft, lines } })

describe("purchaseStepError", () => {
    it.each([1, 2, 3, 4, 5])("deja pasar el paso %i completo", (step) => {
        expect(purchaseStepError(step, complete)).toBeNull()
    })

    it.each<[number, string, Partial<PurchaseCheckout>, RegExp]>([
        [1, "sin proveedor", { draft: { ...complete.draft, supplierId: null } }, /proveedor/],
        [2, "sin productos", withLines([]), /al menos un producto/],
        [2, "línea sin producto", withLines([{ ...line, product: "" }]), /producto seleccionado/],
        [2, "suscripción sin monto", { order: order({ subscription: 7 }), ...withLines([{ ...line, unit_cost: 0 }]) }, /monto de la suscripción/],
        [5, "sin medio de pago", { payment: { ...cash, method: null } }, /método de pago/i],
    ])("paso %i: %s", (step, _case, change, message) => {
        expect(purchaseStepError(step, { ...complete, ...change })).toMatch(message)
    })

    it("una compra a crédito no necesita medio de pago", () => {
        expect(purchaseStepError(5, { ...complete, payment: { ...cash, method: null, amount: 0 } })).toBeNull()
    })
})

it("un borrador guardado trae su proveedor, su bodega y sus líneas", () => {
    const draft = draftOfOrder(order({ lines: [{ id: 1, product: 5, product_name: "Papel", quantity: "2.00", unit_cost: "1000.00", uom: 1 }] }), 19)
    expect(draft).toMatchObject({ supplierId: "42", supplierName: "Papelera", warehouseId: "3", workOrderId: null })
    expect(draft.lines).toEqual([expect.objectContaining({ id: 1, quantity: 2, unit_cost: 1000, tax_rate: 19 })])
})

it("el documento parte del contrato o de la factura que ya exista", () => {
    expect(dteOfOrder(order({}))).toEqual({})
    expect(dteOfOrder(order({ subscription_invoice_type: "BOLETA" }))).toEqual({ type: "BOLETA" })
    expect(dteOfOrder(order({ invoice_details: { dte_type: "FACTURA", number: "77" } }))).toEqual({ type: "FACTURA", number: "77", isPending: false })
    expect(dteOfOrder(order({ invoice_details: { dte_type: "FACTURA", number: "Draft" } }))).toEqual({ type: "FACTURA", number: "", isPending: true })
})

describe("purchaseFormData", () => {
    const json = (form: FormData, field: string) => JSON.parse(String(form.get(field))) as Record<string, unknown>

    it("envía la compra con su bodega, documento y pago", () => {
        const form = purchaseFormData(complete, receipt, 19)
        expect(json(form, "order_data")).toMatchObject({ supplier: 42, warehouse: 4, work_order: null, lines: [{ product: 5, quantity: 2, unit_cost: 1000, tax_rate: 19 }] })
        expect(Object.fromEntries(form.entries())).toMatchObject({ dte_type: "FACTURA", document_number: "8", is_pending_registration: "true", payment_method: "CASH", amount: "2380", receipt_type: "IMMEDIATE" })
        expect(json(form, "receipt_data")).toEqual({ delivery_reference: "G-1", notes: "" })
    })

    it("un documento exento va sin IVA", () => {
        const form = purchaseFormData({ ...complete, dteData: { ...dte, type: "FACTURA_EXENTA" } }, receipt, 19)
        expect(json(form, "order_data")).toMatchObject({ lines: [{ tax_rate: 0 }] })
    })

    it("la recepción parcial lleva cantidades, y los contratos solo si tienen fecha", () => {
        const partial: ReceiptData = {
            ...receipt, type: "PARTIAL", partialQuantities: [{ productId: 5, receivedQty: 1, uom: 1 }], subscriptionDates: { 5: "2027-01-01", 6: "" },
        }
        expect(json(purchaseFormData(complete, partial, 19), "receipt_data")).toMatchObject({
            line_data: [{ product_id: 5, quantity: 1, uom: 1 }], subscriptionDates: { 5: "2027-01-01" },
        })
    })
})
