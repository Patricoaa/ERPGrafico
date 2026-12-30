import { siiRegistrationError, type DteClass } from "@/lib/dte"
import type { PaymentData } from "@/features/treasury"
import type { CheckoutLine, DTEData, PurchaseOrderAPI, ReceiptData } from "../types"
import { purchasePaymentError, purchasePaymentFields } from "./purchasePayment"

/** Lo que se elige de una compra antes de registrarla, aparte de su documento y su pago. */
export interface PurchaseDraft {
    supplierId: string | null
    supplierName: string
    workOrderId: string | null
    warehouseId: string
    lines: CheckoutLine[]
    receipt: Omit<ReceiptData, "warehouseId">
}

const NO_RECEIPT: PurchaseDraft["receipt"] = { type: "IMMEDIATE", deliveryReference: "", notes: "", partialQuantities: [] }

export const newPurchaseDraft = (lines: CheckoutLine[], supplierId: string | null, warehouseId: string): PurchaseDraft =>
    ({ supplierId, supplierName: "", workOrderId: null, warehouseId, lines, receipt: NO_RECEIPT })

const idOf = (ref: number | { id: number | string } | null | undefined): string =>
    ref ? String(typeof ref === "object" ? ref.id : ref) : ""

/** Un borrador guardado, listo para completar. */
export const draftOfOrder = (order: PurchaseOrderAPI, vatRate: number): PurchaseDraft => ({
    supplierId: idOf(order.supplier),
    supplierName: order.supplier_name ?? "",
    workOrderId: idOf(order.work_order) || null,
    warehouseId: idOf(order.warehouse),
    lines: (order.lines ?? []).map((l) => ({
        id: l.id,
        product: l.product,
        product_name: l.product_name,
        qty: Number(l.quantity),
        quantity: Number(l.quantity),
        unit_cost: Number(l.unit_cost),
        uom: l.uom,
        uom_name: l.uom_name,
        tax_rate: Number(l.tax_rate ?? vatRate),
        product_type: l.product_type,
    })) as CheckoutLine[],
    receipt: NO_RECEIPT,
})

/** Lo que el borrador ya dice de su documento: el tipo del contrato o la factura que tenga. */
export function dteOfOrder(order: PurchaseOrderAPI): Partial<DTEData> {
    const type = order.subscription_invoice_type
    const invoice = order.invoice_details
    if (!invoice) return type ? { type } : {}
    const isDraft = !invoice.number || invoice.number === "Draft"
    return {
        ...((invoice.dte_type ?? type) && { type: (invoice.dte_type ?? type) as string }),
        number: isDraft ? "" : (invoice.number ?? ""),
        isPending: isDraft,
    }
}

export const isExemptDte = (type: string) => type === "FACTURA_EXENTA" || type === "BOLETA_EXENTA"

export interface PurchaseCheckout {
    order: PurchaseOrderAPI | null
    draft: PurchaseDraft
    dteData: DTEData
    isFolioValid: boolean
    isPeriodValid: boolean
    payment: PaymentData
}

const linesError = ({ draft: { lines }, order }: PurchaseCheckout): string | null => {
    if (lines.length === 0) return "Debe seleccionar al menos un producto."
    if (lines.some((l) => !l.product && !l.id)) return "Todos las líneas deben tener un producto seleccionado."
    if (order?.subscription && lines.some((l) => !(Number(l.unit_cost) > 0))) return "Ingrese el monto de la suscripción para continuar."
    return null
}

const dteError = ({ dteData, isFolioValid, isPeriodValid }: PurchaseCheckout): string | null => {
    const { type, isPending, pickedFiscalMatchId, date, number } = dteData
    const siiError = siiRegistrationError({ dteClass: type as DteClass, isPending, pickedFiscalMatchId }, "purchase", isPeriodValid)
    if (siiError) return siiError
    if (pickedFiscalMatchId || isPending) return null
    if (date && !isPeriodValid) return "No se puede continuar. El periodo ya se encuentra cerrado."
    if (type === "BOLETA" && !number) return "Debe ingresar el número de folio de la boleta."
    if (!isFolioValid) return "El número de folio ya ha sido utilizado para este proveedor. Ingrese uno válido para continuar."
    return null
}

/** Por qué no se puede salir del paso (1: proveedor … 5: pago), o `null` si está completo. */
export function purchaseStepError(step: number, checkout: PurchaseCheckout): string | null {
    switch (step) {
        case 1: return checkout.draft.supplierId ? null : "Debe seleccionar un proveedor para continuar."
        case 2: return linesError(checkout)
        case 3: return dteError(checkout)
        case 5: return purchasePaymentError(checkout.payment)
        default: return null
    }
}

/** `receipt` va aparte: la de un contrato puede quedar diferida aunque se haya elegido otra. */
export function purchaseFormData({ order, draft, dteData, payment }: PurchaseCheckout, receipt: ReceiptData, vatRate: number): FormData {
    const form = new FormData()
    form.append("order_data", JSON.stringify({
        id: order?.id, // Solo al completar un borrador.
        supplier: draft.supplierId ? parseInt(draft.supplierId) : 0,
        warehouse: draft.warehouseId ? parseInt(draft.warehouseId) : null,
        work_order: draft.workOrderId ? parseInt(draft.workOrderId) : null,
        lines: draft.lines.map((l) => ({
            id: l.id, // El servidor reconoce por él las líneas existentes.
            product: l.product,
            quantity: l.qty || l.quantity,
            unit_cost: l.unit_cost || 0,
            uom: l.uom,
            tax_rate: isExemptDte(dteData.type) ? 0 : vatRate,
        })),
    }))

    form.append("dte_type", dteData.type)
    if (dteData.number) form.append("document_number", dteData.number)
    if (dteData.date) form.append("document_date", dteData.date)
    if (dteData.attachment) form.append("document_attachment", dteData.attachment)
    form.append("is_pending_registration", dteData.isPending.toString())
    if (dteData.pickedFiscalMatchId) form.append("fiscal_match_id", dteData.pickedFiscalMatchId.toString())

    for (const [key, value] of Object.entries(purchasePaymentFields(payment))) form.append(key, value)

    // Servicios que inician un contrato recurrente (ADR-0215): solo los que tienen fecha.
    const contractStarts = Object.entries(receipt.subscriptionDates ?? {}).filter(([, start]) => !!start)
    form.append("receipt_type", receipt.type)
    form.append("receipt_data", JSON.stringify({
        delivery_reference: receipt.deliveryReference,
        notes: receipt.notes,
        // Sin id de línea: guardar la orden las vuelve a crear.
        ...(receipt.type === "PARTIAL" && {
            line_data: receipt.partialQuantities.map((pq) => ({ product_id: pq.productId, quantity: pq.receivedQty, uom: pq.uom })),
        }),
        ...(contractStarts.length > 0 && { subscriptionDates: Object.fromEntries(contractStarts) }),
    }))
    return form
}
